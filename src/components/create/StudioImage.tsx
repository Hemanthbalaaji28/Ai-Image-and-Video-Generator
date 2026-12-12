"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type {
  Generation,
  ProvidersResponse,
  RefinementMode,
  UsageResponse,
} from "@/lib/client/api";
import { api, newId, randomSeed } from "@/lib/client/api";
import { cn } from "@/lib/client/cn";
import { toggleFavorite } from "@/lib/client/favorites";
import { formatNumber } from "@/lib/client/format";
import { readDefaults } from "@/lib/client/preferences";
import { useFavoriteIds } from "@/hooks/useFavorites";
import { Button } from "@/components/ui/Button";
import { Field, Select, Textarea } from "@/components/ui/Field";
import { Alert, EmptyState, Spinner } from "@/components/ui/Feedback";
import { Icon } from "@/components/ui/Icon";
import { GenerationCard } from "@/components/gallery/GenerationCard";
import { GenerationPreview } from "@/components/gallery/GenerationPreview";

const MODES: Array<{ value: RefinementMode; label: string; hint: string }> = [
  { value: "quick", label: "Quick", hint: "Light polish" },
  { value: "standard", label: "Standard", hint: "Scene + light" },
  { value: "professional", label: "Professional", hint: "Full cinematic" },
];

const STYLES = [
  { value: "none", label: "No style hint" },
  { value: "cinematic", label: "Cinematic" },
  { value: "realistic", label: "Realistic" },
  { value: "concept art", label: "Concept art" },
  { value: "anime", label: "Anime" },
  { value: "3d render", label: "3D render" },
  { value: "editorial photography", label: "Editorial photo" },
];

const SUGGESTIONS = [
  "Brutalist alpine observatory",
  "Frosted glass botanical",
  "Neon metropolis at dusk",
];

export function StudioImage() {
  const favorites = useFavoriteIds();
  const [providers, setProviders] = useState<ProvidersResponse | null>(null);
  const [usage, setUsage] = useState<UsageResponse | null>(null);
  const [usageWarning, setUsageWarning] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [originalPrompt, setOriginalPrompt] = useState("");
  const [refinedPrompt, setRefinedPrompt] = useState("");
  const [negativePrompt, setNegativePrompt] = useState("");
  const [mode, setMode] = useState<RefinementMode>("standard");
  const [style, setStyle] = useState("none");
  const [providerId, setProviderId] = useState("");
  const [modelId, setModelId] = useState("");
  const [aspectRatio, setAspectRatio] = useState("16:9");
  const [count, setCount] = useState(2);

  const [refining, setRefining] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [engine, setEngine] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [results, setResults] = useState<Generation[]>([]);
  const [preview, setPreview] = useState<Generation | null>(null);

  useEffect(() => {
    const query = new URLSearchParams(window.location.search).get("prompt");
    if (query) setOriginalPrompt(query.slice(0, 600));
    setMode(readDefaults().mode);
  }, []);

  useEffect(() => {
    let active = true;

    api
      .providers()
      .then((providersRes) => {
        if (!active) return;
        setProviders(providersRes);

        const entry =
          providersRes.image.find((provider) => provider.configured) ?? providersRes.image[0];
        if (entry) {
          setProviderId(entry.id);
          const model = entry.models[0];
          if (model) {
            setModelId(model.id);
            const preferred = readDefaults().aspect;
            setAspectRatio(
              model.aspectRatios.includes(preferred)
                ? preferred
                : model.aspectRatios.includes("16:9")
                  ? "16:9"
                  : (model.aspectRatios[0] ?? "1:1"),
            );
          }
        }
      })
      .catch((err) => {
        if (active) setLoadError(err instanceof Error ? err.message : "Could not load providers.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    api
      .usage()
      .then((usageRes) => {
        if (active) setUsage(usageRes);
      })
      .catch(() => {
        if (active) setUsageWarning(true);
      });

    return () => {
      active = false;
    };
  }, []);

  const providerEntry = useMemo(
    () => providers?.image.find((provider) => provider.id === providerId) ?? null,
    [providers, providerId],
  );

  const capability = useMemo(
    () => providerEntry?.models.find((model) => model.id === modelId) ?? null,
    [providerEntry, modelId],
  );

  const imageRemaining = usage?.remaining.image ?? null;

  function changeProvider(nextId: string) {
    setProviderId(nextId);
    const entry = providers?.image.find((provider) => provider.id === nextId);
    const model = entry?.models[0];
    if (model) {
      setModelId(model.id);
      if (!model.aspectRatios.includes(aspectRatio)) {
        setAspectRatio(model.aspectRatios[0] ?? "1:1");
      }
    }
  }

  function changeModel(nextId: string) {
    setModelId(nextId);
    const model = providerEntry?.models.find((item) => item.id === nextId);
    if (model && !model.aspectRatios.includes(aspectRatio)) {
      setAspectRatio(model.aspectRatios[0] ?? "1:1");
    }
  }

  function promptWithStyle(prompt: string): string {
    if (style === "none" || !prompt.trim()) return prompt.trim();
    return `${prompt.trim()}. Style: ${style}.`;
  }

  function ensurePromptLength(prompt: string): string {
    const trimmed = prompt.trim();
    if (trimmed.length >= 10) return trimmed;
    return `${trimmed}, detailed composition, cinematic lighting`.replace(/^,\s*/, "");
  }

  async function handleRefine() {
    setError(null);
    setNotice(null);
    if (originalPrompt.trim().length < 3) {
      setError("Describe your idea with at least a few words first.");
      return;
    }
    if (!providerId || !modelId) {
      setError("Choose an image provider and model in the settings panel.");
      return;
    }
    setRefining(true);
    try {
      const res = await api.refine({
        original_prompt: originalPrompt.trim(),
        generation_type: "image",
        provider: providerId,
        model: modelId,
        refinement_mode: mode,
        aspect_ratio: aspectRatio,
      });
      setRefinedPrompt(res.refinement.refined_prompt);
      setNegativePrompt(res.refinement.negative_prompt ?? "");
      setEngine(res.engine);
      setNotice("Prompt refined. Review or edit it before generating.");
      if (usage) {
        setUsage({
          ...usage,
          today: { ...usage.today, refine: usage.today.refine + 1 },
          remaining: { ...usage.remaining, refine: Math.max(0, usage.remaining.refine - 1) },
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Prompt refinement failed.");
    } finally {
      setRefining(false);
    }
  }

  async function handleGenerate() {
    setError(null);
    setNotice(null);
    if (!providerId || !modelId) {
      setError("Choose an image provider and model in the settings panel.");
      return;
    }
    if (originalPrompt.trim().length < 3) {
      setError("Add an original prompt before generating.");
      return;
    }
    if (imageRemaining !== null && count > imageRemaining) {
      setError(
        `Only ${imageRemaining} image generation${imageRemaining === 1 ? "" : "s"} left today. Reduce the batch size or try again after midnight UTC.`,
      );
      return;
    }

    const finalPrompt = promptWithStyle(
      ensurePromptLength(refinedPrompt.trim().length >= 10 ? refinedPrompt : originalPrompt),
    ).slice(0, 2000);
    const finalOriginal = ensurePromptLength(originalPrompt).slice(0, 600);

    setGenerating(true);
    const settled = await Promise.allSettled(
      Array.from({ length: count }, () =>
        api.generateImage({
          client_request_id: newId(),
          original_prompt: finalOriginal,
          refined_prompt: finalPrompt,
          negative_prompt: capability?.negativePrompt ? negativePrompt || null : null,
          refinement_mode: refinedPrompt.trim() ? mode : "raw",
          provider: providerId,
          model: modelId,
          aspect_ratio: aspectRatio,
          seed: randomSeed(),
        }),
      ),
    );

    const created = settled
      .filter((item): item is PromiseFulfilledResult<Awaited<ReturnType<typeof api.generateImage>>> =>
        item.status === "fulfilled",
      )
      .map((item) => item.value.generation);
    const failures = settled
      .filter((item): item is PromiseRejectedResult => item.status === "rejected")
      .map((item) => (item.reason instanceof Error ? item.reason.message : "Generation failed."));

    if (created.length > 0) {
      setResults((items) => [...created, ...items].slice(0, 12));
      setNotice(`${created.length} image${created.length === 1 ? "" : "s"} generated.`);
    }
    if (failures.length > 0) {
      setError(failures[0]);
    }
    setGenerating(false);

    try {
      const fresh = await api.usage();
      setUsage(fresh);
    } catch {
      /* usage refresh is best-effort */
    }
  }

  async function copyRefined() {
    if (!refinedPrompt.trim()) return;
    try {
      await navigator.clipboard.writeText(refinedPrompt);
      setNotice("Refined prompt copied to clipboard.");
    } catch {
      setError("Clipboard access was blocked by the browser.");
    }
  }

  const connected = Boolean(
    providers?.refinement.configured || providerEntry?.configured,
  );

  return (
    <main className="mx-auto w-full max-w-6xl px-6 py-6">
      <div className="flex flex-col gap-6">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4">
            <h1 className="text-headline-lg text-on-surface">Create Studio</h1>
            <div
              role="tablist"
              aria-label="Creation mode"
              className="inline-flex items-center gap-1 rounded-md border border-outline-variant bg-surface-container p-1"
            >
              <Link
                role="tab"
                aria-selected="true"
                href="/create/image"
                className="inline-flex items-center gap-2 rounded bg-primary px-4 py-1 text-on-primary"
              >
                <Icon name="image" className="text-[18px]" />
                <span className="text-label-lg">Image</span>
              </Link>
              <Link
                role="tab"
                aria-selected="false"
                href="/create/video"
                className="inline-flex items-center gap-2 rounded px-4 py-1 text-on-surface-variant transition-colors hover:text-on-surface"
              >
                <Icon name="videocam" className="text-[18px]" />
                <span className="text-label-lg">Video</span>
              </Link>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-2 rounded-full border border-outline-variant bg-surface-container px-2 py-1 font-mono text-mono-sm text-on-surface-variant">
              <span
                className={cn("h-2 w-2 rounded-full", connected ? "bg-success" : "bg-warning")}
                aria-hidden="true"
              />
              {providers
                ? `${providers.refinement.provider} · ${providers.refinement.model.split("/").pop()}`
                : "Checking providers"}
            </span>
          </div>
        </header>

        {loadError ? <Alert tone="error">{loadError}</Alert> : null}
        {providers && !providers.refinement.configured ? (
          <Alert tone="warning">
            Prompt refinement is not configured on the server (missing LLM key). You can still
            generate by writing a refined prompt manually.
          </Alert>
        ) : null}
        {providers && providers.image.every((provider) => !provider.configured) ? (
          <Alert tone="warning">
            No image provider key is configured on the server. Add a Pollinations or Stability key
            before generating.
          </Alert>
        ) : null}

        <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
          <div className="flex flex-col gap-6 xl:col-span-8">
            <div className="grid grid-cols-1 items-stretch gap-4 md:grid-cols-2">
              <section className="flex h-full flex-col justify-between gap-4 rounded-lg border border-outline-variant bg-surface-container p-4">
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-title-md text-on-surface">Original prompt</h2>
                    <button
                      type="button"
                      onClick={() => setOriginalPrompt("")}
                      className="inline-flex items-center gap-1 rounded px-2 py-1 text-label-md text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface"
                    >
                      <Icon name="close" className="text-[16px]" />
                      Clear
                    </button>
                  </div>

                  <Textarea
                    rows={5}
                    aria-label="Original natural language prompt"
                    placeholder="Describe what you want to see in plain language..."
                    maxLength={600}
                    value={originalPrompt}
                    onChange={(event) => setOriginalPrompt(event.target.value)}
                  />

                  <div className="flex flex-wrap items-center gap-1">
                    <span className="mr-1 text-label-md text-on-surface-variant">Try:</span>
                    {SUGGESTIONS.map((suggestion) => (
                      <button
                        key={suggestion}
                        type="button"
                        onClick={() => setOriginalPrompt(suggestion)}
                        className="rounded-full bg-surface-container-high px-2 py-1 text-label-md text-on-surface-variant transition-colors hover:bg-surface-container-highest hover:text-on-surface"
                      >
                        {suggestion}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-outline-variant pt-3">
                  <span className="font-mono text-mono-sm tabular-nums text-on-surface-variant">
                    {originalPrompt.length} / 600
                  </span>
                  <Button
                    variant="secondarySoft"
                    onClick={handleRefine}
                    disabled={refining || !providers?.refinement.configured}
                  >
                    {refining ? <Spinner /> : <Icon name="auto_awesome" className="text-[18px]" />}
                    Enhance with AI
                  </Button>
                </div>
              </section>

              <section className="flex h-full flex-col justify-between gap-4 rounded-lg border border-secondary/40 bg-surface-container p-4">
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1">
                      <Icon name="auto_awesome" className="text-[18px] text-secondary" />
                      <h2 className="text-title-md text-on-surface">AI-refined prompt</h2>
                    </div>
                    <span className="rounded-full bg-secondary-container px-2 py-1 text-label-md text-on-secondary-container">
                      {engine ? engine.split(":").pop() : capability?.promptFormat ?? "editable"}
                    </span>
                  </div>

                  <Textarea
                    rows={5}
                    aria-label="AI-refined editable prompt"
                    className="field-secondary"
                    placeholder="Run Enhance with AI, or write the final prompt yourself."
                    maxLength={2000}
                    value={refinedPrompt}
                    onChange={(event) => setRefinedPrompt(event.target.value)}
                  />

                  <div className="flex flex-wrap items-center gap-1">
                    <button
                      type="button"
                      onClick={copyRefined}
                      disabled={!refinedPrompt}
                      className="inline-flex items-center gap-1 rounded bg-surface-container-high px-2 py-1 text-label-md text-on-surface-variant transition-colors hover:bg-surface-container-highest hover:text-on-surface disabled:opacity-50"
                    >
                      <Icon name="content_copy" className="text-[16px]" />
                      Copy
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRefinedPrompt("");
                        setNegativePrompt("");
                        setEngine(null);
                      }}
                      className="inline-flex items-center gap-1 rounded bg-surface-container-high px-2 py-1 text-label-md text-on-surface-variant transition-colors hover:bg-surface-container-highest hover:text-on-surface"
                    >
                      <Icon name="refresh" className="text-[16px]" />
                      Reset
                    </button>
                    <button
                      type="button"
                      onClick={() => setRefinedPrompt(originalPrompt)}
                      className="inline-flex items-center gap-1 rounded bg-surface-container-high px-2 py-1 text-label-md text-on-surface-variant transition-colors hover:bg-surface-container-highest hover:text-on-surface"
                    >
                      <Icon name="history" className="text-[16px]" />
                      Restore original
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-outline-variant pt-3">
                  <span className="text-body-sm text-on-surface-variant">
                    Original preserved in history
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-md border border-secondary/50 bg-surface-container-high px-3 py-1.5 text-label-lg text-on-surface">
                    <Icon name="check_circle" filled className="text-[16px] text-secondary" />
                    {refinedPrompt.trim().length >= 10 ? "Used at generation" : "Original will be used"}
                  </span>
                </div>
              </section>
            </div>

            <section className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  <h2 className="text-headline-md text-on-surface">Generated results</h2>
                  <span className="rounded-full border border-outline-variant bg-surface-container px-2 py-1 font-mono text-mono-sm tabular-nums text-on-surface-variant">
                    {results.length} image{results.length === 1 ? "" : "s"} · this session
                  </span>
                </div>
                <span className="text-body-sm text-on-surface-variant">
                  Click any image for full preview
                </span>
              </div>

              {error ? <Alert tone="error">{error}</Alert> : null}
              {notice ? <Alert tone="info">{notice}</Alert> : null}

              {generating ? (
                <div className="flex items-center gap-3 rounded-lg border border-outline-variant bg-surface-container px-4 py-3">
                  <Spinner className="text-secondary" />
                  <span className="text-body-md text-on-surface">
                    Generating {count} image{count === 1 ? "" : "s"} — provider render and storage
                    save happen server-side.
                  </span>
                </div>
              ) : null}

              {results.length === 0 && !generating ? (
                <EmptyState
                  icon="photo_size_select_actual"
                  title="No images yet"
                  description="Refine your prompt, choose a model and aspect ratio, then generate. Results are saved to your Supabase storage and appear in My Creations."
                />
              ) : (
                <div className="grid grid-cols-1 items-stretch gap-4 md:grid-cols-2">
                  {results.map((generation) => (
                    <GenerationCard
                      key={generation.id}
                      generation={generation}
                      favorited={favorites.includes(generation.id)}
                      onToggleFavorite={toggleFavorite}
                      onOpen={setPreview}
                      onRemoved={(id) =>
                        setResults((items) => items.filter((item) => item.id !== id))
                      }
                    />
                  ))}
                </div>
              )}
            </section>
          </div>

          <aside className="sticky top-4 flex flex-col gap-6 rounded-lg border border-outline-variant bg-surface-container p-6 xl:col-span-4">
            <div className="flex items-center justify-between border-b border-outline-variant pb-2">
              <h2 className="text-headline-md text-on-surface">Image settings</h2>
              <span className="font-mono text-mono-sm text-on-surface-variant">
                {imageRemaining !== null ? `${formatNumber(imageRemaining)} left today` : "—"}
              </span>
            </div>
            {usageWarning && !usage ? (
              <p className="text-body-sm text-warning">
                Quota could not be loaded. Generation is still server-enforced.
              </p>
            ) : null}

            {loading ? (
              <div className="flex flex-col gap-4">
                <Spinner className="text-primary" />
                <span className="text-body-sm text-on-surface-variant">Loading model catalog…</span>
              </div>
            ) : (
              <>
                <Field label="Provider" htmlFor="image-provider">
                  <Select
                    id="image-provider"
                    value={providerId}
                    onChange={(event) => changeProvider(event.target.value)}
                  >
                    {providers?.image.map((provider) => (
                      <option key={provider.id} value={provider.id}>
                        {provider.id}
                        {provider.configured ? "" : " (no key)"}
                      </option>
                    ))}
                  </Select>
                </Field>

                <Field label="Model" htmlFor="image-model">
                  <Select
                    id="image-model"
                    value={modelId}
                    onChange={(event) => changeModel(event.target.value)}
                  >
                    {providerEntry?.models.map((model) => (
                      <option key={model.id} value={model.id}>
                        {model.label}
                      </option>
                    ))}
                  </Select>
                </Field>

                <div className="flex flex-col gap-1">
                  <span className="text-label-md text-on-surface">Aspect ratio</span>
                  <div className="grid grid-cols-4 gap-1">
                    {(capability?.aspectRatios ?? []).map((ratio) => (
                      <button
                        key={ratio}
                        type="button"
                        onClick={() => setAspectRatio(ratio)}
                        className={cn(
                          "rounded py-2 font-mono text-mono-sm transition-colors",
                          aspectRatio === ratio
                            ? "border border-primary bg-primary-container text-on-primary-container"
                            : "border border-outline-variant bg-surface-container-low text-on-surface-variant hover:text-on-surface",
                        )}
                      >
                        {ratio}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <span className="text-label-md text-on-surface">Number of images</span>
                  <div className="grid grid-cols-4 gap-1">
                    {[1, 2, 3, 4].map((value) => (
                      <button
                        key={value}
                        type="button"
                        onClick={() => setCount(value)}
                        className={cn(
                          "rounded py-2 font-mono text-mono-sm transition-colors",
                          count === value
                            ? "border border-primary bg-primary-container text-on-primary-container"
                            : "border border-outline-variant bg-surface-container-low text-on-surface-variant hover:text-on-surface",
                        )}
                      >
                        {value}
                      </button>
                    ))}
                  </div>
                  <span className="text-body-sm text-on-surface-variant">
                    Each image is one request and one credit.
                  </span>
                </div>

                <Field label="Refinement depth" htmlFor="image-mode">
                  <Select
                    id="image-mode"
                    value={mode}
                    onChange={(event) => setMode(event.target.value as RefinementMode)}
                  >
                    {MODES.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label} — {option.hint}
                      </option>
                    ))}
                  </Select>
                </Field>

                <Field
                  label="Style hint"
                  htmlFor="image-style"
                  hint="Applied to the prompt before refinement and generation."
                >
                  <Select
                    id="image-style"
                    value={style}
                    onChange={(event) => setStyle(event.target.value)}
                  >
                    {STYLES.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </Select>
                </Field>

                {capability?.negativePrompt ? (
                  <Field label="Negative prompt" htmlFor="image-negative">
                    <Textarea
                      id="image-negative"
                      rows={2}
                      maxLength={600}
                      placeholder="What to avoid (optional)"
                      value={negativePrompt}
                      onChange={(event) => setNegativePrompt(event.target.value)}
                    />
                  </Field>
                ) : null}

                <div className="flex items-center justify-between text-label-md text-on-surface-variant">
                  <span>Seed</span>
                  <span className="font-mono text-mono-sm">random per image</span>
                </div>

                <Button
                  size="lg"
                  className="w-full"
                  onClick={handleGenerate}
                  disabled={generating || refining || !capability}
                >
                  {generating ? <Spinner /> : <Icon name="auto_fix_high" className="text-[20px]" />}
                  Generate {count} image{count === 1 ? "" : "s"}
                </Button>

                <p className="text-body-sm text-on-surface-variant">
                  Media is validated, stored privately, and served through signed URLs. Retention: 7
                  days.
                </p>
              </>
            )}
          </aside>
        </div>
      </div>

      <GenerationPreview
        generation={preview}
        onClose={() => setPreview(null)}
        favorited={preview ? favorites.includes(preview.id) : false}
        onToggleFavorite={toggleFavorite}
        onRemoved={(id) => setResults((items) => items.filter((item) => item.id !== id))}
      />
    </main>
  );
}

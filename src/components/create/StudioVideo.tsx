"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import type {
  Generation,
  ProvidersResponse,
  RefinementMode,
  UsageResponse,
} from "@/lib/client/api";
import { api, newId } from "@/lib/client/api";
import { cn } from "@/lib/client/cn";
import { formatNumber } from "@/lib/client/format";
import { readDefaults } from "@/lib/client/preferences";
import { Button } from "@/components/ui/Button";
import { Field, Select, Textarea } from "@/components/ui/Field";
import { Alert, Spinner } from "@/components/ui/Feedback";
import { Icon } from "@/components/ui/Icon";

const CAMERA_OPTIONS = [
  { value: "tracking", label: "Tracking" },
  { value: "pan", label: "Pan" },
  { value: "tilt", label: "Tilt" },
  { value: "dolly-in", label: "Dolly in" },
  { value: "static", label: "Static" },
];

const MOTION_OPTIONS = [
  { value: "low", label: "Subtle", number: 0.25 },
  { value: "medium", label: "Medium", number: 0.6 },
  { value: "high", label: "Dynamic", number: 0.9 },
];

const STEPS = ["Submitting", "Queued", "Processing", "Saving", "Completed"] as const;

function stepIndex(status: string | undefined): number {
  switch (status) {
    case "pending":
      return 1;
    case "processing":
      return 2;
    case "persisting":
      return 3;
    case "completed":
      return 4;
    default:
      return 0;
  }
}

export function StudioVideo() {
  const [providers, setProviders] = useState<ProvidersResponse | null>(null);
  const [usage, setUsage] = useState<UsageResponse | null>(null);
  const [usageWarning, setUsageWarning] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [originalPrompt, setOriginalPrompt] = useState("");
  const [refinedPrompt, setRefinedPrompt] = useState("");
  const [mode, setMode] = useState<RefinementMode>("standard");
  const [providerId, setProviderId] = useState("");
  const [modelId, setModelId] = useState("");
  const [duration, setDuration] = useState(5);
  const [cameraMovement, setCameraMovement] = useState("tracking");
  const [motionIntensity, setMotionIntensity] = useState("medium");

  const [refining, setRefining] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [engine, setEngine] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [current, setCurrent] = useState<Generation | null>(null);
  const cancelRef = useRef(false);

  useEffect(() => {
    const query = new URLSearchParams(window.location.search).get("prompt");
    if (query) setOriginalPrompt(query.slice(0, 600));
    setMode(readDefaults().mode);
  }, []);

  useEffect(() => {
    cancelRef.current = false;
    return () => {
      cancelRef.current = true;
    };
  }, []);

  useEffect(() => {
    let active = true;

    api
      .providers()
      .then((providersRes) => {
        if (!active) return;
        setProviders(providersRes);
        const entry =
          providersRes.video.find((provider) => provider.configured) ?? providersRes.video[0];
        if (entry) {
          setProviderId(entry.id);
          setModelId(entry.models[0]?.id ?? "");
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

  const videoEnabled = Boolean(providers?.flags.video);
  const providerEntry = useMemo(
    () => providers?.video.find((provider) => provider.id === providerId) ?? null,
    [providers, providerId],
  );
  const capability = useMemo(
    () => providerEntry?.models.find((model) => model.id === modelId) ?? null,
    [providerEntry, modelId],
  );

  const videoRemaining = usage?.remaining.video ?? null;
  const activeStep = stepIndex(current?.status);
  const jobInFlight = Boolean(
    current &&
      (current.status === "pending" ||
        current.status === "processing" ||
        current.status === "persisting"),
  );

  function changeProvider(nextId: string) {
    setProviderId(nextId);
    const entry = providers?.video.find((provider) => provider.id === nextId);
    const model = entry?.models[0];
    setModelId(model?.id ?? "");
    setDuration((value) => Math.min(value, model?.maxDurationSeconds ?? 12));
  }

  function changeModel(nextId: string) {
    setModelId(nextId);
    const model = providerEntry?.models.find((item) => item.id === nextId);
    setDuration((value) => Math.min(value, model?.maxDurationSeconds ?? 12));
  }

  async function handleRefine() {
    setError(null);
    setNotice(null);
    if (!videoEnabled) return;
    if (originalPrompt.trim().length < 3) {
      setError("Describe the scene first.");
      return;
    }
    setRefining(true);
    try {
      const res = await api.refine({
        original_prompt: originalPrompt.trim(),
        generation_type: "video",
        provider: providerId,
        model: modelId,
        refinement_mode: mode,
        aspect_ratio: "16:9",
        duration_seconds: duration,
      });
      setRefinedPrompt(res.refinement.refined_prompt);
      setEngine(res.engine);
      if (res.refinement.camera_movement) setCameraMovement(res.refinement.camera_movement);
      if (res.refinement.motion_intensity) setMotionIntensity(res.refinement.motion_intensity);
      setNotice("Motion-aware prompt refined. Review it before generating.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Prompt refinement failed.");
    } finally {
      setRefining(false);
    }
  }

  async function pollJob(generationId: string) {
    for (let attempt = 0; attempt < 120; attempt++) {
      if (cancelRef.current) return;
      await new Promise((resolve) => setTimeout(resolve, 3000));
      if (cancelRef.current) return;
      try {
        const res = await api.job(generationId);
        setCurrent(res.generation);
        if (res.generation.status === "completed" || res.generation.status === "failed") {
          if (res.generation.status === "failed") {
            setError(res.generation.error_message ?? "Video generation failed at the provider.");
          } else {
            setNotice("Video ready — saved to your library with a signed URL.");
          }
          break;
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Lost track of the video job.");
        break;
      }
    }
  }

  async function handleGenerate() {
    setError(null);
    setNotice(null);
    if (!videoEnabled) return;
    if (originalPrompt.trim().length < 3) {
      setError("Add an original prompt before generating.");
      return;
    }
    if (videoRemaining !== null && videoRemaining <= 0) {
      setError("Daily video limit reached. Try again after midnight UTC.");
      return;
    }

    const motion = MOTION_OPTIONS.find((option) => option.value === motionIntensity)?.number ?? 0.6;
    const baseRefined = refinedPrompt.trim().length >= 10 ? refinedPrompt.trim() : originalPrompt.trim();
    const refinedForApi =
      baseRefined.length >= 10
        ? baseRefined
        : `${baseRefined}, continuous motion, cinematic camera movement`;
    const refinedPromptFinal = refinedForApi.slice(0, 2000);
    setGenerating(true);
    try {
      const res = await api.generateVideo({
        client_request_id: newId(),
        original_prompt: originalPrompt.trim(),
        refined_prompt: refinedPromptFinal,
        refinement_mode: refinedPrompt.trim() ? mode : "raw",
        provider: providerId,
        model: modelId,
        duration_seconds: duration,
        camera_movement: cameraMovement,
        motion_intensity: motion,
      });
      setCurrent(res.generation);
      setNotice(`Video job queued (${res.job_id.slice(0, 8)}). Polling for completion…`);
      setGenerating(false);
      await pollJob(res.generation.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Video submission failed.");
      setGenerating(false);
    }
  }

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
                aria-selected="false"
                href="/create/image"
                className="inline-flex items-center gap-2 rounded px-4 py-1 text-on-surface-variant transition-colors hover:text-on-surface"
              >
                <Icon name="image" className="text-[18px]" />
                <span className="text-label-lg">Image</span>
              </Link>
              <Link
                role="tab"
                aria-selected="true"
                href="/create/video"
                className="inline-flex items-center gap-2 rounded bg-primary px-4 py-1 text-on-primary"
              >
                <Icon name="videocam" className="text-[18px]" />
                <span className="text-label-lg">Video</span>
              </Link>
            </div>
          </div>

          <span
            className={cn(
              "inline-flex items-center gap-2 rounded-full px-3 py-1 text-label-md",
              videoEnabled
                ? "bg-secondary-container text-on-secondary-container"
                : "bg-surface-container-high text-on-surface-variant",
            )}
          >
            <Icon name={providers ? (videoEnabled ? "movie" : "videocam_off") : "hourglass_top"} className="text-[16px]" />
            {providers
              ? videoEnabled
                ? "Video backend active"
                : "Video backend disabled"
              : "Checking video providers"}
          </span>
        </header>

        {loadError ? <Alert tone="error">{loadError}</Alert> : null}

        {providers && !providers.flags.video ? (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-secondary/40 bg-surface-container px-6 py-4"
          >
            <div className="flex items-center gap-4">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-secondary-container text-on-secondary-container">
                <Icon name="movie_edit" className="text-[20px]" />
              </span>
              <div className="flex flex-col gap-1">
                <p className="text-title-md text-on-surface">
                  Video generation is in preview — submission is disabled
                </p>
                <p className="text-body-sm text-on-surface-variant">
                  Set <span className="font-mono">FEATURE_VIDEO=true</span> on the server, add a
                  Replicate token or Pollinations key, then reload to enable rendering. Drafting
                  prompts works now.
                </p>
              </div>
            </div>
            <Link
              href="/create/image"
              className="rounded-md border border-outline-variant bg-surface-container-high px-3 py-2 text-label-md text-on-surface transition-colors hover:border-outline"
            >
              Switch to Image
            </Link>
          </div>
        ) : null}

        <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
          <div className="flex flex-col gap-6 xl:col-span-8">
            <div className="grid grid-cols-1 items-stretch gap-4 md:grid-cols-2">
              <section className="flex h-full flex-col justify-between gap-4 rounded-lg border border-outline-variant bg-surface-container p-4">
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-title-md text-on-surface">Original video prompt</h2>
                    <button
                      type="button"
                      onClick={() => setOriginalPrompt("")}
                      className="inline-flex items-center gap-1 rounded px-2 py-1 text-label-md text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
                    >
                      <Icon name="close" className="text-[16px]" />
                      Clear
                    </button>
                  </div>
                  <Textarea
                    rows={6}
                    maxLength={600}
                    aria-label="Original video prompt"
                    placeholder="A sports car driving through a futuristic city at night..."
                    value={originalPrompt}
                    onChange={(event) => setOriginalPrompt(event.target.value)}
                  />
                </div>
                <div className="flex items-center justify-between gap-2 border-t border-outline-variant pt-3">
                  <span className="font-mono text-mono-sm tabular-nums text-on-surface-variant">
                    {originalPrompt.length} / 600
                  </span>
                  <Button
                    variant="secondarySoft"
                    onClick={handleRefine}
                    disabled={refining || !videoEnabled}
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
                      <h2 className="text-title-md text-on-surface">AI-refined video prompt</h2>
                    </div>
                    <span className="rounded-full bg-secondary-container px-2 py-1 text-label-md text-on-secondary-container">
                      {engine ? engine.split(":").pop() : "Motion-aware"}
                    </span>
                  </div>
                  <Textarea
                    rows={6}
                    maxLength={2000}
                    aria-label="AI-refined video prompt"
                    className="field-secondary"
                    placeholder="Refined motion prompt with camera and progression cues."
                    value={refinedPrompt}
                    onChange={(event) => setRefinedPrompt(event.target.value)}
                  />
                  <div className="flex flex-wrap items-center gap-1">
                    {["Subject motion", "Camera tracking", "Temporal continuity"].map((tag) => (
                      <span
                        key={tag}
                        className="rounded bg-surface-container-high px-2 py-1 text-label-md text-on-surface-variant"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 border-t border-outline-variant pt-3">
                  <button
                    type="button"
                    onClick={() => setRefinedPrompt(originalPrompt)}
                    className="inline-flex items-center gap-1 rounded bg-surface-container-high px-2 py-1 text-label-md text-on-surface-variant hover:text-on-surface"
                  >
                    <Icon name="history" className="text-[16px]" />
                    Restore original
                  </button>
                  <span className="inline-flex items-center gap-1 rounded-md border border-secondary/50 bg-surface-container-high px-3 py-1.5 text-label-lg text-on-surface">
                    <Icon name="check_circle" className="text-[16px] text-secondary" />
                    {refinedPrompt.trim().length >= 10 ? "Used at generation" : "Original will be used"}
                  </span>
                </div>
              </section>
            </div>

            <section className="flex flex-col gap-4 rounded-lg border border-outline-variant bg-surface-container p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-headline-md text-on-surface">Video job pipeline</h2>
                <span className="font-mono text-mono-sm text-on-surface-variant">
                  {current ? `Generation ${current.id.slice(0, 8)}` : "No job submitted"}
                </span>
              </div>

              <ol className="grid grid-cols-2 gap-1 sm:grid-cols-3 md:grid-cols-5">
                {STEPS.map((step, index) => {
                  const done = current?.status === "completed" ? true : index < activeStep;
                  const active = index === activeStep && current?.status !== "completed";
                  return (
                    <li
                      key={step}
                      className={cn(
                        "rounded border px-2 py-1 text-center text-label-md",
                        done
                          ? "border-success/40 bg-success/10 text-success"
                          : active
                            ? "border-secondary/50 bg-secondary-container text-on-secondary-container"
                            : "border-outline-variant bg-surface-container-high text-on-surface-variant",
                      )}
                    >
                      {index + 1}. {step}
                    </li>
                  );
                })}
              </ol>

              {error ? <Alert tone="error">{error}</Alert> : null}
              {notice ? <Alert tone="info">{notice}</Alert> : null}

              <div className="relative aspect-video overflow-hidden rounded-md border border-outline-variant bg-surface-container-low">
                {current?.status === "completed" && current.url ? (
                  <video
                    src={current.url}
                    controls
                    playsInline
                    className="h-full w-full bg-black object-contain"
                  />
                ) : (
                  <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center">
                    <span className="flex h-12 w-12 items-center justify-center rounded-full border border-outline-variant bg-surface-container-high text-on-surface-variant">
                      <Icon
                        name={
                          current?.status === "failed"
                            ? "error"
                            : generating || (current && ["pending", "processing", "persisting"].includes(current.status))
                              ? "hourglass_top"
                              : "play_disabled"
                        }
                        className="text-[24px]"
                      />
                    </span>
                    <p className="text-title-md text-on-surface">
                      {!videoEnabled
                        ? "Video rendering is disabled"
                        : current?.status === "failed"
                          ? "Generation failed"
                          : generating || current
                            ? "Rendering your scene…"
                            : "Your clip will appear here"}
                    </p>
                    {current?.error_message ? (
                      <p className="max-w-md text-body-sm text-error">{current.error_message}</p>
                    ) : null}
                  </div>
                )}
              </div>

              {current?.status === "completed" ? (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-outline-variant pt-3">
                  <span className="text-body-sm text-on-surface-variant">
                    Saved to your library with a signed URL.
                  </span>
                  <Link href="/creations" className="text-label-md text-primary hover:underline">
                    View in My Creations
                  </Link>
                </div>
              ) : null}
            </section>
          </div>

          <aside className="sticky top-4 flex flex-col gap-6 rounded-lg border border-outline-variant bg-surface-container p-6 xl:col-span-4">
            <div className="flex items-center justify-between border-b border-outline-variant pb-2">
              <h2 className="text-headline-md text-on-surface">Video settings</h2>
              <span className="font-mono text-mono-sm text-on-surface-variant">
                {loading
                  ? "—"
                  : videoRemaining !== null
                    ? `${formatNumber(videoRemaining)} left today`
                    : "—"}
              </span>
            </div>
            {usageWarning && !usage ? (
              <p className="text-body-sm text-warning">
                Quota could not be loaded. Generation is still server-enforced.
              </p>
            ) : null}

            {loading ? (
              <div className="flex items-center gap-2">
                <Spinner className="text-primary" />
                <span className="text-body-sm text-on-surface-variant">Loading video models…</span>
              </div>
            ) : (
              <>
                <Field label="Provider" htmlFor="video-provider">
                  <Select
                    id="video-provider"
                    value={providerId}
                    onChange={(event) => changeProvider(event.target.value)}
                    disabled={!videoEnabled}
                  >
                    {providers?.video.length ? (
                      providers.video.map((provider) => (
                        <option key={provider.id} value={provider.id}>
                          {provider.id}
                          {provider.configured ? "" : " (no key)"}
                        </option>
                      ))
                    ) : (
                      <option value="">No video providers</option>
                    )}
                  </Select>
                </Field>

                <Field label="Video model" htmlFor="video-model">
                  <Select
                    id="video-model"
                    value={modelId}
                    onChange={(event) => changeModel(event.target.value)}
                    disabled={!videoEnabled}
                  >
                    {providerEntry?.models.map((model) => (
                      <option key={model.id} value={model.id}>
                        {model.label}
                      </option>
                    ))}
                  </Select>
                </Field>

                <div className="flex flex-col gap-1">
                  <span className="text-label-md text-on-surface">Duration</span>
                  <div className="grid grid-cols-3 gap-1">
                    {[5, 8, 10]
                      .filter((value) => value <= (capability?.maxDurationSeconds ?? 12))
                      .map((value) => (
                      <button
                        key={value}
                        type="button"
                        onClick={() => setDuration(value)}
                        disabled={!videoEnabled}
                        className={cn(
                          "rounded py-2 font-mono text-mono-sm transition-colors disabled:opacity-50",
                          duration === value
                            ? "border border-primary bg-primary-container text-on-primary-container"
                            : "border border-outline-variant bg-surface-container-low text-on-surface-variant hover:text-on-surface",
                        )}
                      >
                        {value}s
                      </button>
                    ))}
                  </div>
                </div>

                <Field label="Camera movement" htmlFor="video-camera">
                  <Select
                    id="video-camera"
                    value={cameraMovement}
                    onChange={(event) => setCameraMovement(event.target.value)}
                    disabled={!videoEnabled}
                  >
                    {CAMERA_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </Select>
                </Field>

                <Field label="Motion intensity" htmlFor="video-motion">
                  <Select
                    id="video-motion"
                    value={motionIntensity}
                    onChange={(event) => setMotionIntensity(event.target.value)}
                    disabled={!videoEnabled}
                  >
                    {MOTION_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </Select>
                </Field>

                <div className="flex items-center justify-between text-label-md text-on-surface-variant">
                  <span>Aspect ratio</span>
                  <span className="font-mono text-mono-sm">
                    {capability?.aspectRatios.join(" / ") ?? "16:9"}
                  </span>
                </div>

                <Button
                  size="lg"
                  className="w-full"
                  onClick={handleGenerate}
                  disabled={!videoEnabled || generating || refining || jobInFlight || !capability}
                >
                  {generating || jobInFlight ? (
                    <Spinner />
                  ) : (
                    <Icon name={videoEnabled ? "videocam" : "videocam_off"} className="text-[20px]" />
                  )}
                  {jobInFlight || generating ? "Rendering…" : "Generate video"}
                </Button>

                <p className="text-body-sm text-on-surface-variant">
                  Jobs are asynchronous: the server submits to the provider, then polls status and
                  persists the clip to private storage when ready.
                </p>
                <p className="text-body-sm text-on-surface-variant">
                  If the provider reports “queue full”, add video credits to that provider or choose
                  a funded provider above. Image generation and prompting are unaffected.
                </p>
                {providerId === "huggingface" ? (
                  <p className="text-body-sm text-on-surface-variant">
                    LTX runs on a free HF ZeroGPU demo with a small daily quota. If it is exhausted,
                    set <span className="font-mono">HF_TOKEN</span> in .env.local and restart for a
                    larger allowance.
                  </p>
                ) : null}
              </>
            )}
          </aside>
        </div>
      </div>
    </main>
  );
}

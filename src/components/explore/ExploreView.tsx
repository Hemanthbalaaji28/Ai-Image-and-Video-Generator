"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { EXPLORE_CATEGORIES, EXPLORE_PRESETS } from "@/lib/client/presets";
import { cn } from "@/lib/client/cn";
import { Icon } from "@/components/ui/Icon";

export function ExploreView() {
  const [category, setCategory] = useState<string>("All");
  const [search, setSearch] = useState("");
  const [copied, setCopied] = useState<string | null>(null);

  const visible = useMemo(() => {
    const query = search.trim().toLowerCase();
    return EXPLORE_PRESETS.filter((preset) => {
      if (category !== "All" && preset.category !== category) return false;
      if (
        query &&
        !preset.title.toLowerCase().includes(query) &&
        !preset.prompt.toLowerCase().includes(query) &&
        !preset.category.toLowerCase().includes(query)
      ) {
        return false;
      }
      return true;
    });
  }, [category, search]);

  async function copyPrompt(id: string, prompt: string) {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(id);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      /* clipboard may be blocked */
    }
  }

  const images = visible.filter((preset) => preset.type === "image");
  const videos = visible.filter((preset) => preset.type === "video");

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-6 py-8">
      <header className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="text-headline-lg text-on-surface">Explore</h1>
            <p className="text-body-md text-on-surface-variant">
              Curated image and video prompts — open any piece to reuse its prompt in Create Studio.
            </p>
          </div>

          <label className="w-full sm:w-80">
            <span className="sr-only">Search prompts</span>
            <div className="relative flex items-center">
              <Icon
                name="search"
                className="pointer-events-none absolute left-3 text-[20px] text-on-surface-variant"
              />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search prompts, styles, or categories..."
                className="field pl-10"
              />
            </div>
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Category filters">
          {EXPLORE_CATEGORIES.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setCategory(item)}
              className={cn(
                "rounded-full px-4 py-1 text-label-md transition-colors",
                category === item
                  ? "bg-primary text-on-primary"
                  : "border border-outline-variant bg-surface-container text-on-surface-variant hover:text-on-surface",
              )}
            >
              {item}
            </button>
          ))}
        </div>
      </header>

      {visible.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-outline-variant bg-surface-container/40 px-6 py-16 text-center">
          <Icon name="search_off" className="text-[28px] text-on-surface-variant" />
          <p className="text-title-md text-on-surface">No prompts match that search</p>
          <p className="text-body-sm text-on-surface-variant">
            Try a broader term or clear the category filter.
          </p>
        </div>
      ) : null}

      {images.length > 0 ? (
        <section className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-headline-md text-on-surface">Featured image prompts</h2>
            <span className="font-mono text-mono-sm text-on-surface-variant">
              {images.length} curated
            </span>
          </div>
          <div className="grid grid-cols-1 items-stretch gap-6 md:grid-cols-2 lg:grid-cols-3">
            {images.map((preset) => (
              <article
                key={preset.id}
                className="flex h-full flex-col overflow-hidden rounded-lg border border-outline-variant bg-surface-container"
              >
                <div
                  className={cn(
                    "relative flex aspect-video items-center justify-center bg-gradient-to-br",
                    preset.gradient,
                  )}
                >
                  <Icon name={preset.icon} className="text-[40px] text-on-surface/40" />
                  <span className="absolute left-3 top-3 rounded bg-surface/80 px-2 py-1 text-label-md text-on-surface-variant">
                    {preset.category}
                  </span>
                </div>
                <div className="flex flex-1 flex-col justify-between gap-4 p-4">
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-title-md text-on-surface">{preset.title}</h3>
                      <span className="font-mono text-mono-sm text-on-surface-variant">
                        {preset.hint}
                      </span>
                    </div>
                    <p className="line-clamp-2 text-body-md text-on-surface-variant">
                      {preset.prompt}
                    </p>
                  </div>
                  <footer className="flex items-center justify-between gap-2 border-t border-outline-variant pt-3">
                    <Link
                      href={`/create/image?prompt=${encodeURIComponent(preset.prompt)}`}
                      className="inline-flex items-center gap-1 rounded-md bg-primary px-3 py-1.5 text-label-md text-on-primary transition-opacity hover:opacity-90"
                    >
                      <Icon name="auto_fix_high" className="text-[16px]" />
                      Reuse prompt
                    </Link>
                    <button
                      type="button"
                      onClick={() => copyPrompt(preset.id, preset.prompt)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] bg-surface-container-high text-on-surface-variant transition-colors hover:text-on-surface"
                      aria-label="Copy prompt"
                      title="Copy prompt"
                    >
                      <Icon
                        name={copied === preset.id ? "check" : "content_copy"}
                        className="text-[16px]"
                      />
                    </button>
                  </footer>
                </div>
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {videos.length > 0 ? (
        <section className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-headline-md text-on-surface">Featured video prompts</h2>
            <span className="rounded-full bg-secondary-container px-2 py-1 text-label-md text-on-secondary-container">
              Motion templates
            </span>
          </div>
          <div className="grid grid-cols-1 items-stretch gap-6 md:grid-cols-2">
            {videos.map((preset) => (
              <article
                key={preset.id}
                className="flex h-full flex-col overflow-hidden rounded-lg border border-outline-variant bg-surface-container"
              >
                <div
                  className={cn(
                    "relative flex aspect-video items-center justify-center bg-gradient-to-br",
                    preset.gradient,
                  )}
                >
                  <Icon name={preset.icon} className="text-[40px] text-on-surface/40" />
                  <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded bg-surface/80 px-2 py-1 font-mono text-mono-sm text-on-surface">
                    <Icon name="videocam" className="text-[16px] text-secondary" />
                    {preset.hint}
                  </span>
                </div>
                <div className="flex flex-1 flex-col justify-between gap-4 p-4">
                  <div className="flex flex-col gap-1">
                    <span className="text-label-md text-secondary">
                      {preset.category} · {preset.title}
                    </span>
                    <p className="text-body-md text-on-surface">{preset.prompt}</p>
                  </div>
                  <footer className="flex items-center justify-between gap-2 border-t border-outline-variant pt-3">
                    <Link
                      href={`/create/video?prompt=${encodeURIComponent(preset.prompt)}`}
                      className="inline-flex items-center gap-1 rounded-md border border-secondary/30 bg-secondary-container px-3 py-1.5 text-label-md text-on-secondary-container transition-colors hover:bg-secondary hover:text-on-secondary"
                    >
                      <Icon name="movie_edit" className="text-[16px]" />
                      Reuse prompt
                    </Link>
                    <span className="font-mono text-mono-sm text-on-surface-variant">16:9</span>
                  </footer>
                </div>
              </article>
            ))}
          </div>
        </section>
      ) : null}
    </main>
  );
}

/* eslint-disable @next/next/no-img-element */
"use client";

import { useState } from "react";
import type { Generation } from "@/lib/client/api";
import { api } from "@/lib/client/api";
import { cn } from "@/lib/client/cn";
import { downloadMedia, filenameFor } from "@/lib/client/media";
import { isProcessingStatus, relativeTime, statusLabel, statusTone, truncate } from "@/lib/client/format";
import { Icon } from "@/components/ui/Icon";

export function GenerationCard({
  generation,
  favorited,
  onToggleFavorite,
  onOpen,
  onRemoved,
  showDelete = true,
}: {
  generation: Generation;
  favorited: boolean;
  onToggleFavorite: (id: string) => void;
  onOpen: (generation: Generation) => void;
  onRemoved?: (id: string) => void;
  showDelete?: boolean;
}) {
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const processing = isProcessingStatus(generation.status);
  const failed = generation.status === "failed";
  const meta = [
    generation.model.split("/").pop() ?? generation.model,
    typeof generation.params?.aspect_ratio === "string"
      ? String(generation.params.aspect_ratio)
      : null,
    relativeTime(generation.created_at),
  ]
    .filter(Boolean)
    .join(" · ");

  async function handleDelete() {
    if (!window.confirm("Delete this creation and its stored media?")) return;
    setDeleting(true);
    setError(null);
    try {
      await api.deleteGeneration(generation.id);
      onRemoved?.(generation.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete this creation.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <article className="flex h-full flex-col overflow-hidden rounded-lg border border-outline-variant bg-surface-container">
      <div className="relative aspect-video overflow-hidden bg-surface-container-high">
        {failed ? (
          <button
            type="button"
            onClick={() => onOpen(generation)}
            className="flex h-full w-full flex-col items-center justify-center gap-2 bg-error-container/20 px-4 text-center"
          >
            <Icon name="error" className="text-[28px] text-error" />
            <span className="rounded-full bg-error-container px-2 py-1 text-label-md text-on-error-container">
              {generation.error_code ?? "generation_failed"}
            </span>
            <span className="line-clamp-2 text-body-sm text-on-surface-variant">
              {truncate(generation.error_message ?? "Generation failed.", 120)}
            </span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onOpen(generation)}
            className="group relative block h-full w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {generation.type === "video" && generation.url ? (
              <video
                src={generation.url}
                muted
                playsInline
                preload="metadata"
                className="h-full w-full object-cover"
              />
            ) : generation.url ? (
              <img
                src={generation.url}
                alt={truncate(generation.original_prompt, 80)}
                loading="lazy"
                className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
              />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-on-surface-variant">
                <Icon
                  name={processing ? "hourglass_top" : "image"}
                  className={cn("text-[28px]", processing && "animate-pulse")}
                />
                <span className="text-label-md">
                  {processing ? statusLabel(generation.status) : "No preview"}
                </span>
              </div>
            )}
            {processing ? (
              <span className="absolute inset-x-0 bottom-0 h-0.5 overflow-hidden bg-surface-container-highest">
                <span className="block h-full w-1/3 animate-pulse bg-secondary" />
              </span>
            ) : null}
            {generation.type === "video" && generation.url ? (
              <span className="absolute inset-0 flex items-center justify-center">
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-surface/80 text-on-surface">
                  <Icon name="play_arrow" filled />
                </span>
              </span>
            ) : null}
          </button>
        )}

        <span
          className={cn(
            "pointer-events-none absolute right-2 top-2 rounded-full bg-surface/90 px-2 py-1 text-label-md",
            statusTone(generation.status),
          )}
        >
          {statusLabel(generation.status)}
        </span>
      </div>

      <div className="flex flex-1 flex-col justify-between gap-3 p-4">
        <div className="flex flex-col gap-1">
          <h3 className="line-clamp-1 text-title-md text-on-surface">
            {truncate(generation.original_prompt, 70)}
          </h3>
          <p className="font-mono text-mono-sm tabular-nums text-on-surface-variant">{meta}</p>
          {error ? <p className="text-body-sm text-error">{error}</p> : null}
        </div>

        <footer className="flex items-center justify-between gap-2 border-t border-outline-variant pt-2">
          <button
            type="button"
            onClick={() => onOpen(generation)}
            className="inline-flex items-center gap-1 rounded-[8px] bg-surface-container-high px-2 py-1.5 text-label-md text-on-surface transition-colors hover:bg-surface-container-highest"
          >
            <Icon name="open_in_full" className="text-[16px]" />
            Preview
          </button>
          <div className="flex items-center gap-1">
            {generation.url ? (
              <button
                type="button"
                aria-label="Download"
                title="Download"
                onClick={() =>
                  downloadMedia(
                    generation.url as string,
                    filenameFor(generation.id, generation.type, generation.mime_type),
                  )
                }
                className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] bg-surface-container-high text-on-surface-variant transition-colors hover:text-on-surface"
              >
                <Icon name="download" className="text-[17px]" />
              </button>
            ) : null}
            <button
              type="button"
              aria-label={favorited ? "Remove from favorites" : "Add to favorites"}
              title={favorited ? "Remove from favorites" : "Add to favorites"}
              onClick={() => onToggleFavorite(generation.id)}
              className={cn(
                "inline-flex h-8 w-8 items-center justify-center rounded-[8px] bg-surface-container-high transition-colors",
                favorited
                  ? "text-primary"
                  : "text-on-surface-variant hover:text-primary",
              )}
            >
              <Icon name="favorite" filled={favorited} className="text-[17px]" />
            </button>
            {showDelete ? (
              <button
                type="button"
                aria-label="Delete"
                title={processing ? "Wait for the render to finish" : "Delete"}
                disabled={processing || deleting}
                onClick={handleDelete}
                className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] bg-surface-container-high text-on-surface-variant transition-colors hover:text-error disabled:opacity-40"
              >
                <Icon name={deleting ? "hourglass_top" : "delete"} className="text-[17px]" />
              </button>
            ) : null}
          </div>
        </footer>
      </div>
    </article>
  );
}

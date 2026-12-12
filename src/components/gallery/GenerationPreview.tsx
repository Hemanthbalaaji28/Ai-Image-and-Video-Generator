/* eslint-disable @next/next/no-img-element */
"use client";

import Link from "next/link";
import { useState } from "react";
import type { Generation } from "@/lib/client/api";
import { api } from "@/lib/client/api";
import { cn } from "@/lib/client/cn";
import { downloadMedia, filenameFor } from "@/lib/client/media";
import {
  formatBytes,
  formatDateTime,
  isProcessingStatus,
  statusLabel,
  statusTone,
} from "@/lib/client/format";
import { Icon } from "@/components/ui/Icon";
import { Modal } from "@/components/ui/Modal";

export function GenerationPreview({
  generation,
  onClose,
  favorited,
  onToggleFavorite,
  onRemoved,
}: {
  generation: Generation | null;
  onClose: () => void;
  favorited: boolean;
  onToggleFavorite: (id: string) => void;
  onRemoved?: (id: string) => void;
}) {
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!generation) return null;

  const processing = isProcessingStatus(generation.status);
  const duration =
    typeof generation.params?.duration_seconds === "number"
      ? `${generation.params.duration_seconds}s`
      : null;
  const aspect =
    typeof generation.params?.aspect_ratio === "string"
      ? String(generation.params.aspect_ratio)
      : null;
  const seed = typeof generation.params?.seed === "number" ? String(generation.params.seed) : null;

  async function handleDelete() {
    if (!generation) return;
    if (!window.confirm("Delete this creation and its stored media?")) return;
    setDeleting(true);
    setError(null);
    try {
      await api.deleteGeneration(generation.id);
      onRemoved?.(generation.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete this creation.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <Modal open onClose={onClose} className="max-w-5xl" labelledBy="generation-preview-title">
      <div className="grid grid-cols-1 md:grid-cols-12">
        <div className="flex items-center justify-center bg-surface p-4 md:col-span-7">
          {generation.url ? (
            generation.type === "video" ? (
              <video
                src={generation.url}
                controls
                playsInline
                className="max-h-[70vh] w-full rounded-md bg-black object-contain"
              />
            ) : (
              <img
                src={generation.url}
                alt={generation.original_prompt}
                className="max-h-[70vh] w-full rounded-md object-contain"
              />
            )
          ) : (
            <div className="flex h-64 w-full flex-col items-center justify-center gap-2 rounded-md border border-dashed border-outline-variant text-on-surface-variant">
              <Icon name="broken_image" className="text-[32px]" />
              <span className="text-label-md">Media not available</span>
            </div>
          )}
        </div>

        <div className="flex flex-col justify-between gap-4 border-t border-outline-variant p-6 md:col-span-5 md:border-l md:border-t-0">
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2 pr-8">
              <h3 id="generation-preview-title" className="text-headline-md text-on-surface">
                Creation details
              </h3>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span
                className={cn(
                  "rounded-full bg-surface-container-high px-2 py-1 text-label-md",
                  statusTone(generation.status),
                )}
              >
                {statusLabel(generation.status)}
              </span>
              <span className="rounded-full bg-surface-container-high px-2 py-1 text-label-md text-on-surface-variant">
                {generation.type === "video" ? "Video" : "Image"}
              </span>
              {generation.error_code ? (
                <span className="rounded-full bg-error-container px-2 py-1 text-label-md text-on-error-container">
                  {generation.error_code}
                </span>
              ) : null}
            </div>

            {generation.error_message ? (
              <p className="rounded-md border border-error/40 bg-error-container/30 p-2 text-body-sm text-on-error-container">
                {generation.error_message}
              </p>
            ) : null}

            <div className="flex flex-col gap-1">
              <span className="text-label-md text-on-surface-variant">Original prompt</span>
              <p className="text-body-sm text-on-surface">{generation.original_prompt}</p>
            </div>

            <div className="flex flex-col gap-1">
              <span className="text-label-md text-secondary">Refined prompt</span>
              <p className="text-body-sm text-on-surface">{generation.refined_prompt}</p>
            </div>

            {generation.negative_prompt ? (
              <div className="flex flex-col gap-1">
                <span className="text-label-md text-on-surface-variant">Negative prompt</span>
                <p className="text-body-sm text-on-surface">{generation.negative_prompt}</p>
              </div>
            ) : null}

            <dl className="grid grid-cols-2 gap-x-3 gap-y-2 border-t border-outline-variant pt-3 font-mono text-mono-sm tabular-nums text-on-surface-variant">
              <div className="flex flex-col">
                <dt className="text-label-md text-on-surface-variant">Model</dt>
                <dd className="text-on-surface">{generation.model}</dd>
              </div>
              <div className="flex flex-col">
                <dt className="text-label-md text-on-surface-variant">Provider</dt>
                <dd className="text-on-surface">{generation.provider}</dd>
              </div>
              {aspect ? (
                <div className="flex flex-col">
                  <dt className="text-label-md text-on-surface-variant">Aspect</dt>
                  <dd className="text-on-surface">{aspect}</dd>
                </div>
              ) : null}
              {duration ? (
                <div className="flex flex-col">
                  <dt className="text-label-md text-on-surface-variant">Duration</dt>
                  <dd className="text-on-surface">{duration}</dd>
                </div>
              ) : null}
              {seed ? (
                <div className="flex flex-col">
                  <dt className="text-label-md text-on-surface-variant">Seed</dt>
                  <dd className="text-on-surface">{seed}</dd>
                </div>
              ) : null}
              <div className="flex flex-col">
                <dt className="text-label-md text-on-surface-variant">Size</dt>
                <dd className="text-on-surface">{formatBytes(generation.bytes)}</dd>
              </div>
              <div className="col-span-2 flex flex-col">
                <dt className="text-label-md text-on-surface-variant">Created</dt>
                <dd className="text-on-surface">{formatDateTime(generation.created_at)}</dd>
              </div>
              {generation.expires_at ? (
                <div className="col-span-2 flex flex-col">
                  <dt className="text-label-md text-on-surface-variant">Retention ends</dt>
                  <dd className="text-on-surface">{formatDateTime(generation.expires_at)}</dd>
                </div>
              ) : null}
            </dl>

            {error ? <p className="text-body-sm text-error">{error}</p> : null}
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-outline-variant pt-4">
            {generation.url ? (
              <button
                type="button"
                onClick={() =>
                  downloadMedia(
                    generation.url as string,
                    filenameFor(generation.id, generation.type, generation.mime_type),
                  )
                }
                className="inline-flex items-center gap-1 rounded-[8px] bg-surface-container-high px-3 py-1.5 text-label-md text-on-surface"
              >
                <Icon name="download" className="text-[16px]" />
                Download
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => onToggleFavorite(generation.id)}
              className={cn(
                "inline-flex items-center gap-1 rounded-[8px] bg-surface-container-high px-3 py-1.5 text-label-md",
                favorited ? "text-primary" : "text-on-surface",
              )}
            >
              <Icon name="favorite" filled={favorited} className="text-[16px]" />
              {favorited ? "Favorited" : "Favorite"}
            </button>
            <Link
              href={`/create/${generation.type}?prompt=${encodeURIComponent(generation.original_prompt)}`}
              className="inline-flex items-center gap-1 rounded-[8px] bg-primary px-3 py-1.5 text-label-md text-on-primary"
            >
              <Icon name="refresh" className="text-[16px]" />
              Regenerate
            </Link>
            <button
              type="button"
              onClick={handleDelete}
              disabled={processing || deleting}
              className="inline-flex items-center gap-1 rounded-[8px] bg-error-container px-3 py-1.5 text-label-md text-on-error-container disabled:opacity-40"
              title={processing ? "Wait for the render to finish" : "Delete"}
            >
              <Icon name="delete" className="text-[16px]" />
              Delete
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}

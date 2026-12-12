"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { Generation } from "@/lib/client/api";
import { api } from "@/lib/client/api";
import { toggleFavorite } from "@/lib/client/favorites";
import { isProcessingStatus } from "@/lib/client/format";
import { useFavoriteIds } from "@/hooks/useFavorites";
import { Icon } from "@/components/ui/Icon";
import { Alert, EmptyState, Skeleton } from "@/components/ui/Feedback";
import { GenerationCard } from "@/components/gallery/GenerationCard";
import { GenerationPreview } from "@/components/gallery/GenerationPreview";

type Filter = "all" | "image" | "video" | "processing" | "completed" | "failed";
type Sort = "newest" | "oldest";
type Range = "any" | "7d" | "30d";

const FILTERS: Array<{ value: Filter; label: string }> = [
  { value: "all", label: "All" },
  { value: "image", label: "Images" },
  { value: "video", label: "Videos" },
  { value: "processing", label: "Processing" },
  { value: "completed", label: "Completed" },
  { value: "failed", label: "Failed" },
];

export function CreationsView({ favoritesOnly = false }: { favoritesOnly?: boolean }) {
  const favorites = useFavoriteIds();
  const [items, setItems] = useState<Generation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [range, setRange] = useState<Range>("any");
  const [sort, setSort] = useState<Sort>("newest");
  const [preview, setPreview] = useState<Generation | null>(null);

  useEffect(() => {
    let active = true;
    api
      .generations({ limit: 100 })
      .then((res) => {
        if (active) setItems(res.generations);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Could not load your creations.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const visible = useMemo(() => {
    const now = Date.now();
    const windowMs = range === "7d" ? 7 * 86400_000 : range === "30d" ? 30 * 86400_000 : null;
    const query = search.trim().toLowerCase();

    const filtered = items.filter((item) => {
      if (favoritesOnly && !favorites.includes(item.id)) return false;
      if (filter === "image" && item.type !== "image") return false;
      if (filter === "video" && item.type !== "video") return false;
      if (filter === "processing" && !isProcessingStatus(item.status)) return false;
      if (filter === "completed" && item.status !== "completed") return false;
      if (filter === "failed" && item.status !== "failed") return false;
      if (windowMs && now - new Date(item.created_at).getTime() > windowMs) return false;
      if (
        query &&
        !item.original_prompt.toLowerCase().includes(query) &&
        !item.refined_prompt.toLowerCase().includes(query) &&
        !item.model.toLowerCase().includes(query)
      ) {
        return false;
      }
      return true;
    });

    return filtered.sort((a, b) => {
      const left = new Date(a.created_at).getTime();
      const right = new Date(b.created_at).getTime();
      return sort === "newest" ? right - left : left - right;
    });
  }, [items, favorites, favoritesOnly, filter, search, range, sort]);

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-6 py-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-headline-lg text-on-surface">
            {favoritesOnly ? "Favorites" : "My Creations"}
          </h1>
          <p className="text-body-md text-on-surface-variant">
            {favoritesOnly
              ? "Media you marked as favorite, stored locally on this device."
              : "Your personal creative library — filter by media type or generation status."}
          </p>
        </div>
        <Link
          href="/create/image"
          className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-label-lg text-on-primary transition-opacity hover:opacity-90"
        >
          <Icon name="add" className="text-[18px]" />
          New creation
        </Link>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-outline-variant bg-surface-container p-4">
        <div className="flex flex-wrap items-center gap-1" role="tablist" aria-label="Creation filters">
          {FILTERS.map((option) => (
            <button
              key={option.value}
              type="button"
              role="tab"
              aria-selected={filter === option.value}
              onClick={() => setFilter(option.value)}
              className={`rounded px-3 py-1 text-label-md transition-colors ${
                filter === option.value
                  ? "bg-surface-container-highest text-on-surface"
                  : "text-on-surface-variant hover:text-on-surface"
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex items-center">
            <Icon
              name="search"
              className="pointer-events-none absolute left-3 text-[18px] text-on-surface-variant"
            />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search history..."
              aria-label="Search history"
              className="field w-48 py-1 pl-9 text-body-sm"
            />
          </div>
          <select
            aria-label="Date filter"
            value={range}
            onChange={(event) => setRange(event.target.value as Range)}
            className="field w-auto cursor-pointer py-1 text-body-sm"
          >
            <option value="any">Any date</option>
            <option value="7d">Last 7 days</option>
            <option value="30d">Last 30 days</option>
          </select>
          <select
            aria-label="Sort order"
            value={sort}
            onChange={(event) => setSort(event.target.value as Sort)}
            className="field w-auto cursor-pointer py-1 text-body-sm"
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
          </select>
        </div>
      </div>

      {error ? <Alert tone="error">{error}</Alert> : null}

      {loading ? (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((key) => (
            <div
              key={key}
              className="flex flex-col gap-3 rounded-lg border border-outline-variant bg-surface-container p-4"
            >
              <Skeleton className="aspect-video w-full" />
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-3 w-1/2" />
            </div>
          ))}
        </div>
      ) : visible.length === 0 ? (
        <EmptyState
          icon={favoritesOnly ? "favorite_border" : "photo_library"}
          title={favoritesOnly ? "No favorites yet" : "Nothing here yet"}
          description={
            favoritesOnly
              ? "Tap the heart on any generation to keep it handy. Favorites are stored in this browser."
              : "Generated images and videos appear here automatically after they are saved to storage."
          }
          action={
            <Link
              href="/create/image"
              className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-label-lg text-on-primary"
            >
              <Icon name="add" className="text-[18px]" />
              Open Create Studio
            </Link>
          }
        />
      ) : (
        <div className="grid grid-cols-1 items-stretch gap-6 md:grid-cols-2 lg:grid-cols-3">
          {visible.map((generation) => (
            <GenerationCard
              key={generation.id}
              generation={generation}
              favorited={favorites.includes(generation.id)}
              onToggleFavorite={toggleFavorite}
              onOpen={setPreview}
              onRemoved={(id) => setItems((current) => current.filter((item) => item.id !== id))}
            />
          ))}
        </div>
      )}

      <p className="text-body-sm text-on-surface-variant">
        Showing {visible.length} of {items.length} loaded creations · media expires after 7 days.
      </p>

      <GenerationPreview
        generation={preview}
        onClose={() => setPreview(null)}
        favorited={preview ? favorites.includes(preview.id) : false}
        onToggleFavorite={toggleFavorite}
        onRemoved={(id) => setItems((current) => current.filter((item) => item.id !== id))}
      />
    </main>
  );
}

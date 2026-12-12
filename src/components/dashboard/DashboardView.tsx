"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import type { Generation, Profile, ProvidersResponse, UsageResponse } from "@/lib/client/api";
import { api } from "@/lib/client/api";
import { toggleFavorite } from "@/lib/client/favorites";
import { formatNumber, truncate } from "@/lib/client/format";
import { useFavoriteIds } from "@/hooks/useFavorites";
import { Icon } from "@/components/ui/Icon";
import { EmptyState, Skeleton } from "@/components/ui/Feedback";
import { GenerationCard } from "@/components/gallery/GenerationCard";
import { GenerationPreview } from "@/components/gallery/GenerationPreview";

function greetingForHour(hour: number): string {
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

export function DashboardView() {
  const router = useRouter();
  const favorites = useFavoriteIds();
  const [greetingText, setGreetingText] = useState("Welcome back");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [usage, setUsage] = useState<UsageResponse | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [providers, setProviders] = useState<ProvidersResponse | null>(null);
  const [recent, setRecent] = useState<Generation[]>([]);
  const [preview, setPreview] = useState<Generation | null>(null);

  useEffect(() => {
    setGreetingText(greetingForHour(new Date().getHours()));
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([api.usage(), api.profile(), api.providers(), api.generations({ limit: 100 })])
      .then(([usageRes, profileRes, providersRes, generationsRes]) => {
        if (!active) return;
        setUsage(usageRes);
        setProfile(profileRes.profile);
        setProviders(providersRes);
        setRecent(generationsRes.generations);
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof Error && "status" in err && (err as { status?: number }).status === 401) {
          router.replace("/login");
          return;
        }
        setError(err instanceof Error ? err.message : "Could not load your workspace.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [router]);

  const displayName = profile?.display_name?.trim() || profile?.email?.split("@")[0] || "there";
  const imageModels = useMemo(
    () =>
      providers?.image.flatMap((provider) =>
        provider.models.map((model) => model.label),
      ) ?? [],
    [providers],
  );
  const videoModels = useMemo(
    () =>
      providers?.video.flatMap((provider) =>
        provider.models.map((model) => model.label),
      ) ?? [],
    [providers],
  );

  const remainingTotal = usage
    ? usage.remaining.refine + usage.remaining.image + (providers?.flags.video ? usage.remaining.video : 0)
    : 0;
  const limitTotal = usage
    ? usage.limits.refine + usage.limits.image + (providers?.flags.video ? usage.limits.video : 0)
    : 0;
  const creationsCount = recent.length;
  const connected = Boolean(
    providers?.refinement.configured || providers?.image.some((provider) => provider.configured),
  );

  const statusPill = providers
    ? `${providers.refinement.provider} + ${
        providers.image.find((provider) => provider.configured)?.id ?? "image provider"
      }`
    : "Checking connection";

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-10 px-6 py-8">
      <section className="flex flex-col gap-6">
        <div className="flex flex-col gap-1">
          <h1 className="text-display-lg-mobile text-on-surface text-balance lg:text-[36px] lg:leading-[44px] lg:tracking-[-0.75px] lg:font-semibold">
            {greetingText}, {displayName}. What would you like to create?
          </h1>
          <p className="text-body-lg text-on-surface-variant">
            Start with natural language — ArtFlow refines your prompt before generating.
          </p>
        </div>

        <div className="grid grid-cols-1 items-stretch gap-6 md:grid-cols-2">
          <Link
            href="/create/image"
            className="group flex h-full flex-col justify-between gap-6 rounded-lg border border-outline-variant bg-surface-container p-6 transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <header className="flex items-start justify-between gap-4">
              <span className="flex h-12 w-12 items-center justify-center rounded-md bg-primary-container text-on-primary-container">
                <Icon name="image" className="text-[24px]" />
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-surface-container-high px-2 py-1 text-label-md text-on-surface-variant">
                {truncate(imageModels.join(" · ") || "Image models", 46)}
              </span>
            </header>
            <div className="flex items-end justify-between gap-4">
              <div className="flex flex-col gap-1">
                <h2 className="text-headline-lg text-on-surface">Create image</h2>
                <p className="text-body-md text-on-surface-variant">
                  Turn text into beautiful images.
                </p>
              </div>
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-primary text-on-primary transition-opacity group-hover:opacity-90">
                <Icon name="arrow_forward" className="text-[20px]" />
              </span>
            </div>
          </Link>

          <Link
            href="/create/video"
            className="group flex h-full flex-col justify-between gap-6 rounded-lg border border-outline-variant bg-surface-container p-6 transition-colors hover:border-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
          >
            <header className="flex items-start justify-between gap-4">
              <span className="flex h-12 w-12 items-center justify-center rounded-md bg-secondary-container text-on-secondary-container">
                <Icon name="videocam" className="text-[24px]" />
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-surface-container-high px-2 py-1 text-label-md text-secondary">
                {providers?.flags.video
                  ? truncate(videoModels.join(" · ") || "Video models", 40)
                  : "Preview · disabled"}
              </span>
            </header>
            <div className="flex items-end justify-between gap-4">
              <div className="flex flex-col gap-1">
                <h2 className="text-headline-lg text-on-surface">Create video</h2>
                <p className="text-body-md text-on-surface-variant">
                  Transform your ideas into moving scenes.
                </p>
              </div>
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-surface-container-high text-on-surface transition-colors group-hover:bg-secondary group-hover:text-on-secondary">
                <Icon name="arrow_forward" className="text-[20px]" />
              </span>
            </div>
          </Link>
        </div>
      </section>

      <section aria-label="Workspace summary" className="grid grid-cols-1 items-stretch gap-4 sm:grid-cols-3">
        <article className="flex h-full items-center justify-between gap-4 rounded-md border border-outline-variant bg-surface-container p-4">
          <div className="flex flex-col gap-1">
            <span className="text-label-md text-on-surface-variant">Total creations</span>
            <span className="text-headline-md tabular-nums text-on-surface">
              {loading ? "—" : `${formatNumber(creationsCount)}${creationsCount >= 100 ? "+" : ""}`}
            </span>
          </div>
          <Icon name="photo_library" className="text-[24px] text-on-surface-variant" />
        </article>

        <article className="flex h-full items-center justify-between gap-4 rounded-md border border-outline-variant bg-surface-container p-4">
          <div className="flex flex-col gap-1">
            <span className="text-label-md text-on-surface-variant">Usage remaining</span>
            <span className="text-headline-md tabular-nums text-on-surface">
              {loading ? "—" : `${formatNumber(remainingTotal)} / ${formatNumber(limitTotal)}`}
            </span>
          </div>
          <Icon name="bolt" className="text-[24px] text-secondary" />
        </article>

        <article className="flex h-full items-center justify-between gap-4 rounded-md border border-outline-variant bg-surface-container p-4">
          <div className="flex flex-col gap-1">
            <span className="text-label-md text-on-surface-variant">Favorite creations</span>
            <span className="text-headline-md tabular-nums text-on-surface">
              {favorites.length}
            </span>
          </div>
          <Icon name="favorite" filled className="text-[24px] text-primary" />
        </article>
      </section>

      <section className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-headline-md text-on-surface">Recent generations</h2>
          <Link
            href="/creations"
            className="inline-flex items-center gap-1 text-label-lg text-primary hover:underline"
          >
            View all
            <Icon name="chevron_right" className="text-[16px]" />
          </Link>
        </div>

        {error ? <p className="text-body-sm text-error">{error}</p> : null}

        {loading ? (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((key) => (
              <div key={key} className="flex flex-col gap-3 rounded-lg border border-outline-variant bg-surface-container p-4">
                <Skeleton className="aspect-video w-full" />
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-3 w-1/2" />
              </div>
            ))}
          </div>
        ) : recent.length === 0 ? (
          <EmptyState
            icon="auto_awesome"
            title="Your studio is ready"
            description="Generate your first image to see it here. Prompt refinement and storage are already wired up."
            action={
              <Link
                href="/create/image"
                className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-label-lg text-on-primary"
              >
                <Icon name="add" className="text-[18px]" />
                Create your first image
              </Link>
            }
          />
        ) : (
          <div className="grid grid-cols-1 items-stretch gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {recent.slice(0, 6).map((generation) => (
              <GenerationCard
                key={generation.id}
                generation={generation}
                favorited={favorites.includes(generation.id)}
                onToggleFavorite={toggleFavorite}
                onOpen={setPreview}
                onRemoved={(id) => setRecent((items) => items.filter((item) => item.id !== id))}
              />
            ))}
          </div>
        )}
      </section>

      <section className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-outline-variant bg-surface-container px-4 py-3">
        <div className="flex items-center gap-2 text-label-md text-on-surface-variant">
          <span
            className={`h-2 w-2 rounded-full ${connected ? "bg-success" : "bg-warning"}`}
            aria-hidden="true"
          />
          {statusPill}
        </div>
        <div className="flex items-center gap-4 text-label-md text-on-surface-variant">
          <span className="font-mono tabular-nums">
            Refine {usage ? usage.today.refine : 0}/{usage ? usage.limits.refine : "—"}
          </span>
          <span className="font-mono tabular-nums">
            Image {usage ? usage.today.image : 0}/{usage ? usage.limits.image : "—"}
          </span>
          <Link href="/usage" className="text-primary hover:underline">
            Usage details
          </Link>
        </div>
      </section>

      <GenerationPreview
        generation={preview}
        onClose={() => setPreview(null)}
        favorited={preview ? favorites.includes(preview.id) : false}
        onToggleFavorite={toggleFavorite}
        onRemoved={(id) => setRecent((items) => items.filter((item) => item.id !== id))}
      />
    </main>
  );
}

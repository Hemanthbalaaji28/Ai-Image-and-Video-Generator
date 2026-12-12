"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { ProvidersResponse, UsageResponse } from "@/lib/client/api";
import { api } from "@/lib/client/api";
import {
  dayKey,
  formatBytes,
  formatDateTime,
  formatNumber,
} from "@/lib/client/format";
import { cn } from "@/lib/client/cn";
import { Icon } from "@/components/ui/Icon";
import { Alert, Skeleton } from "@/components/ui/Feedback";

const OP_LABEL: Record<string, string> = {
  refine: "Prompt refinement",
  image: "Image generation",
  video: "Video generation",
};

function Bar({ value, limit, tone }: { value: number; limit: number; tone: string }) {
  const percent = limit > 0 ? Math.min(100, Math.round((value / limit) * 100)) : 0;
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-surface-container-highest">
      <div className={cn("h-full rounded-full", tone)} style={{ width: `${percent}%` }} />
    </div>
  );
}

export function UsageView() {
  const [usage, setUsage] = useState<UsageResponse | null>(null);
  const [providers, setProviders] = useState<ProvidersResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([api.usage(), api.providers()])
      .then(([usageRes, providersRes]) => {
        if (!active) return;
        setUsage(usageRes);
        setProviders(providersRes);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Could not load usage.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const chart = useMemo(() => {
    if (!usage) return [];
    const days = Array.from({ length: 7 }, (_, index) => {
      const date = new Date();
      date.setHours(0, 0, 0, 0);
      date.setDate(date.getDate() - (6 - index));
      return { key: dayKey(date.toISOString()), label: date.toLocaleDateString("en-US", { weekday: "short" }), count: 0 };
    });
    const byKey = new Map(days.map((day) => [day.key, day]));
    for (const event of usage.events_7d) {
      if (event.status !== "ok") continue;
      const bucket = byKey.get(dayKey(event.created_at));
      if (bucket) bucket.count += 1;
    }
    const max = Math.max(1, ...days.map((day) => day.count));
    return days.map((day) => ({ ...day, percent: Math.round((day.count / max) * 100) }));
  }, [usage]);

  const remainingTotal = usage
    ? usage.remaining.refine + usage.remaining.image + (providers?.flags.video ? usage.remaining.video : 0)
    : 0;

  const recentEvents = usage ? [...usage.events_7d].reverse().slice(0, 12) : [];

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-10 px-6 py-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-headline-lg text-on-surface">Usage &amp; Quotas</h1>
          <p className="text-body-md text-on-surface-variant">
            Daily consumption across prompt refinement, image/video providers, and storage.
          </p>
        </div>
        <Link
          href="/create/image"
          className="inline-flex items-center gap-1 rounded-md bg-primary px-4 py-2 text-label-md text-on-primary transition-opacity hover:opacity-90"
        >
          <Icon name="add_circle" className="text-[18px]" />
          Open Create Studio
        </Link>
      </header>

      {error ? <Alert tone="error">{error}</Alert> : null}

      {loading || !usage ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((key) => (
            <Skeleton key={key} className="h-28 w-full rounded-lg" />
          ))}
        </div>
      ) : (
        <>
          <section className="grid grid-cols-1 items-stretch gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <article className="flex flex-col justify-between gap-2 rounded-lg border border-outline-variant bg-surface-container p-4">
              <span className="text-label-md text-on-surface-variant">Refinement usage</span>
              <div className="flex flex-col gap-1">
                <span className="text-headline-md tabular-nums text-on-surface">
                  {formatNumber(usage.today.refine)} / {formatNumber(usage.limits.refine)}
                </span>
                <Bar value={usage.today.refine} limit={usage.limits.refine} tone="bg-secondary" />
              </div>
            </article>

            <article className="flex flex-col justify-between gap-2 rounded-lg border border-outline-variant bg-surface-container p-4">
              <span className="text-label-md text-on-surface-variant">Image generation</span>
              <div className="flex flex-col gap-1">
                <span className="text-headline-md tabular-nums text-on-surface">
                  {formatNumber(usage.today.image)} / {formatNumber(usage.limits.image)}
                </span>
                <Bar value={usage.today.image} limit={usage.limits.image} tone="bg-primary" />
              </div>
            </article>

            <article className="flex flex-col justify-between gap-2 rounded-lg border border-outline-variant bg-surface-container p-4">
              <span className="text-label-md text-on-surface-variant">Storage used</span>
              <div className="flex flex-col gap-1">
                <span className="text-headline-md tabular-nums text-on-surface">
                  {formatBytes(usage.storage.used_bytes)} / {formatBytes(usage.storage.cap_bytes)}
                </span>
                <Bar
                  value={usage.storage.used_bytes}
                  limit={usage.storage.cap_bytes}
                  tone="bg-primary"
                />
              </div>
            </article>

            <article className="flex flex-col justify-between gap-2 rounded-lg border border-outline-variant bg-surface-container p-4">
              <span className="text-label-md text-on-surface-variant">Remaining quota</span>
              <div className="flex flex-col gap-1">
                <span className="text-headline-md tabular-nums text-secondary">
                  {formatNumber(remainingTotal)} credits
                </span>
                <span className="text-body-sm tabular-nums text-on-surface-variant">
                  Daily quotas reset at midnight UTC
                </span>
              </div>
            </article>
          </section>

          <section className="flex flex-col gap-4 rounded-lg border border-outline-variant bg-surface-container p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-headline-md text-on-surface">Last 7 days</h2>
              <span className="font-mono text-mono-sm text-on-surface-variant">
                successful operations
              </span>
            </div>
            <div className="flex items-end justify-between gap-2 sm:gap-4">
              {chart.map((day) => (
                <div key={day.key} className="flex flex-1 flex-col items-center gap-2">
                  <span className="font-mono text-mono-sm tabular-nums text-on-surface-variant">
                    {day.count}
                  </span>
                  <div className="flex h-28 w-full max-w-14 items-end overflow-hidden rounded bg-surface-container-low">
                    <div
                      className="w-full rounded-t bg-primary/80"
                      style={{ height: `${Math.max(day.percent, day.count > 0 ? 8 : 0)}%` }}
                    />
                  </div>
                  <span className="text-label-md text-on-surface-variant">{day.label}</span>
                </div>
              ))}
            </div>
          </section>

          <section className="overflow-hidden rounded-lg border border-outline-variant bg-surface-container">
            <div className="flex items-center justify-between gap-2 border-b border-outline-variant px-6 py-4">
              <h2 className="text-headline-md text-on-surface">Recent API activity</h2>
              <span className="font-mono text-mono-sm text-on-surface-variant">
                Last {recentEvents.length} events
              </span>
            </div>

            {recentEvents.length === 0 ? (
              <p className="px-6 py-8 text-body-sm text-on-surface-variant">
                No API activity in the last 7 days.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-outline-variant bg-surface-container-low">
                      <th className="px-6 py-2 text-label-md text-on-surface-variant">Timestamp</th>
                      <th className="px-6 py-2 text-label-md text-on-surface-variant">Operation</th>
                      <th className="px-6 py-2 text-label-md text-on-surface-variant">Provider</th>
                      <th className="px-6 py-2 text-label-md text-on-surface-variant">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant">
                    {recentEvents.map((event, index) => (
                      <tr key={`${event.created_at}-${index}`}>
                        <td className="px-6 py-3 font-mono text-mono-sm tabular-nums text-on-surface-variant">
                          {formatDateTime(event.created_at)}
                        </td>
                        <td className="px-6 py-3 text-body-md text-on-surface">
                          {OP_LABEL[event.op] ?? event.op}
                        </td>
                        <td className="px-6 py-3 font-mono text-mono-sm text-on-surface-variant">
                          {event.provider}
                        </td>
                        <td
                          className={cn(
                            "px-6 py-3 text-label-md",
                            event.status === "ok"
                              ? "text-success"
                              : event.status === "blocked"
                                ? "text-warning"
                                : "text-error",
                          )}
                        >
                          {event.status === "ok"
                            ? "Completed"
                            : event.status === "blocked"
                              ? "Quota blocked"
                              : "Failed (refunded)"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </main>
  );
}

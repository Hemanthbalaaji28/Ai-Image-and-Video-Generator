"use client";

import Link from "next/link";

export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="flex min-h-[70vh] flex-col items-center justify-center gap-3 px-6 text-center">
      <span className="material-symbols-outlined text-[36px] text-error">error</span>
      <h1 className="text-headline-lg text-on-surface">Something went wrong</h1>
      <p className="max-w-md text-body-md text-on-surface-variant">
        The studio hit an unexpected error. Retry the action, or head back to your dashboard.
      </p>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={reset}
          className="rounded-md bg-primary px-4 py-2 text-label-lg text-on-primary"
        >
          Try again
        </button>
        <Link
          href="/dashboard"
          className="rounded-md border border-outline-variant bg-surface-container-high px-4 py-2 text-label-lg text-on-surface"
        >
          Dashboard
        </Link>
      </div>
    </main>
  );
}

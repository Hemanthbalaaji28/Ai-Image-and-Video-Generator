import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-3 bg-surface px-6 text-center">
      <span className="material-symbols-outlined text-[36px] text-on-surface-variant">
        travel_explore
      </span>
      <h1 className="text-headline-lg text-on-surface">Page not found</h1>
      <p className="max-w-md text-body-md text-on-surface-variant">
        That route does not exist in ArtFlow Studio.
      </p>
      <Link
        href="/dashboard"
        className="rounded-md bg-primary px-4 py-2 text-label-lg text-on-primary"
      >
        Back to dashboard
      </Link>
    </main>
  );
}

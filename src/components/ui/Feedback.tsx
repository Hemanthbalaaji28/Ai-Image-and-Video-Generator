import { cn } from "@/lib/client/cn";

export function Spinner({ className }: { className?: string }) {
  return (
    <span
      role="status"
      aria-label="Loading"
      className={cn(
        "inline-block w-4 h-4 rounded-full border-2 border-current border-t-transparent animate-spin",
        className,
      )}
    />
  );
}

export function Alert({
  tone = "error",
  children,
  className,
}: {
  tone?: "error" | "warning" | "info" | "success";
  children: React.ReactNode;
  className?: string;
}) {
  const tones = {
    error: "bg-error-container/40 border-error/40 text-on-error-container",
    warning: "bg-warning/10 border-warning/40 text-warning",
    info: "bg-surface-container-high border-outline-variant text-on-surface-variant",
    success: "bg-success/10 border-success/40 text-success",
  } as const;

  return (
    <div
      role="status"
      className={cn(
        "rounded-md border px-4 py-3 text-body-sm leading-relaxed",
        tones[tone],
        className,
      )}
    >
      {children}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: string;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-outline-variant bg-surface-container/40 px-6 py-16 text-center">
      <span className="material-symbols-outlined text-[32px] text-on-surface-variant">{icon}</span>
      <h3 className="text-title-md text-on-surface">{title}</h3>
      <p className="max-w-md text-body-sm text-on-surface-variant">{description}</p>
      {action}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn("animate-pulse rounded-md bg-surface-container-high", className)}
    />
  );
}

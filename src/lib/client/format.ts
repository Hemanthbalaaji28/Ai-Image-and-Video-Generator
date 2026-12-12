import type { GenerationStatus } from "./api";

export function formatBytes(bytes: number | null | undefined): string {
  const value = Number(bytes ?? 0);
  if (!Number.isFinite(value) || value <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const exponent = Math.min(Math.floor(Math.log(value) / Math.log(1024)), units.length - 1);
  const size = value / Math.pow(1024, exponent);
  const digits = size >= 100 || exponent === 0 ? 0 : 1;
  return `${size.toFixed(digits)} ${units[exponent]}`;
}

export function formatNumber(value: number | null | undefined): string {
  return new Intl.NumberFormat("en-US").format(Number(value ?? 0));
}

export function relativeTime(iso: string): string {
  const date = new Date(iso);
  const diff = date.getTime() - Date.now();
  const abs = Math.abs(diff);
  const formatter = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

  if (abs < 60_000) return "just now";
  if (abs < 3_600_000) return formatter.format(Math.round(diff / 60_000), "minute");
  if (abs < 86_400_000) return formatter.format(Math.round(diff / 3_600_000), "hour");
  if (abs < 604_800_000) return formatter.format(Math.round(diff / 86_400_000), "day");
  return formatDate(iso);
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function dayKey(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate(),
  ).padStart(2, "0")}`;
}

export function statusLabel(status: GenerationStatus | string): string {
  switch (status) {
    case "pending":
      return "Queued";
    case "processing":
      return "Processing";
    case "persisting":
      return "Saving";
    case "completed":
      return "Completed";
    case "failed":
      return "Failed";
    default:
      return status;
  }
}

export function statusTone(status: GenerationStatus | string): string {
  switch (status) {
    case "completed":
      return "text-success";
    case "failed":
      return "text-error";
    case "pending":
    case "processing":
    case "persisting":
      return "text-secondary";
    default:
      return "text-on-surface-variant";
  }
}

export function statusDot(status: GenerationStatus | string): string {
  switch (status) {
    case "completed":
      return "bg-success";
    case "failed":
      return "bg-error";
    case "pending":
    case "processing":
    case "persisting":
      return "bg-secondary";
    default:
      return "bg-on-surface-variant";
  }
}

export function titleCase(value: string): string {
  return value
    .replace(/[-_/]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

export function truncate(value: string, max = 90): string {
  if (value.length <= max) return value;
  return `${value.slice(0, max - 1).trimEnd()}…`;
}

export function aspectFromParams(params: Record<string, unknown> | null | undefined): string {
  const ratio = params?.aspect_ratio;
  return typeof ratio === "string" ? ratio : "—";
}

export function monthResetLabel(): string {
  const now = new Date();
  return `Resets ${now.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`;
}

export function isProcessingStatus(status: GenerationStatus): boolean {
  return status === "pending" || status === "processing" || status === "persisting";
}

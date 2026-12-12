import type { RefinementMode } from "./api";

export interface StudioDefaults {
  mode: RefinementMode;
  aspect: string;
}

const DEFAULTS_KEY = "artflow:defaults";

export function readDefaults(): StudioDefaults {
  const fallback: StudioDefaults = { mode: "standard", aspect: "16:9" };
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(DEFAULTS_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as { mode?: string; aspect?: string };
    const mode = parsed.mode;
    return {
      mode:
        mode === "quick" || mode === "standard" || mode === "professional" ? mode : fallback.mode,
      aspect: typeof parsed.aspect === "string" && /^\d{1,2}:\d{1,2}$/.test(parsed.aspect)
        ? parsed.aspect
        : fallback.aspect,
    };
  } catch {
    return fallback;
  }
}

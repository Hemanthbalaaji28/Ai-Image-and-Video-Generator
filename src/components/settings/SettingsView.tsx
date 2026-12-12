"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { Profile, UsageResponse } from "@/lib/client/api";
import { api } from "@/lib/client/api";
import { formatBytes, formatDate, formatNumber } from "@/lib/client/format";
import { supabaseBrowser } from "@/lib/supabase/client";
import { Button } from "@/components/ui/Button";
import { Field, Input, Select } from "@/components/ui/Field";
import { Alert, Skeleton, Spinner } from "@/components/ui/Feedback";
import { Icon } from "@/components/ui/Icon";

const DEFAULTS_KEY = "artflow:defaults";
const NOTIFY_KEY = "artflow:notifications";

export function SettingsView() {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [usage, setUsage] = useState<UsageResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [displayName, setDisplayName] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  const [limits, setLimits] = useState({ refine: "", image: "", video: "" });
  const [savingLimits, setSavingLimits] = useState(false);
  const [limitsError, setLimitsError] = useState<string | null>(null);

  const [defaultMode, setDefaultMode] = useState("image");
  const [defaultAspect, setDefaultAspect] = useState("16:9");
  const [notifyBatch, setNotifyBatch] = useState(true);
  const [notifyQuota, setNotifyQuota] = useState(true);

  const [sendingReset, setSendingReset] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([api.profile(), api.usage()])
      .then(([profileRes, usageRes]) => {
        if (!active) return;
        setProfile(profileRes.profile);
        setUsage(usageRes);
        setDisplayName(profileRes.profile.display_name);
        setLimits({
          refine: String(usageRes.limits.refine),
          image: String(usageRes.limits.image),
          video: String(usageRes.limits.video),
        });
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Could not load settings.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    try {
      const rawDefaults = window.localStorage.getItem(DEFAULTS_KEY);
      if (rawDefaults) {
        const parsed = JSON.parse(rawDefaults) as { mode?: string; aspect?: string };
        if (parsed.mode) setDefaultMode(parsed.mode);
        if (parsed.aspect) setDefaultAspect(parsed.aspect);
      }
      const rawNotify = window.localStorage.getItem(NOTIFY_KEY);
      if (rawNotify) {
        const parsed = JSON.parse(rawNotify) as { batch?: boolean; quota?: boolean };
        setNotifyBatch(parsed.batch !== false);
        setNotifyQuota(parsed.quota !== false);
      }
    } catch {
      /* ignore */
    }
  }, []);

  async function saveProfile() {
    setError(null);
    setNotice(null);
    if (!displayName.trim()) {
      setError("Display name cannot be empty.");
      return;
    }
    setSavingProfile(true);
    try {
      const res = await api.updateProfile({ display_name: displayName.trim() });
      setProfile(res.profile);
      setNotice("Profile saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save your profile.");
    } finally {
      setSavingProfile(false);
    }
  }

  async function saveLimits() {
    setLimitsError(null);
    setNotice(null);
    const parsed = {
      refine: Number(limits.refine),
      image: Number(limits.image),
      video: Number(limits.video),
    };
    if (
      !Number.isInteger(parsed.refine) ||
      !Number.isInteger(parsed.image) ||
      !Number.isInteger(parsed.video) ||
      parsed.refine < 1 ||
      parsed.image < 1 ||
      parsed.video < 1
    ) {
      setLimitsError("Limits must be whole numbers of at least 1.");
      return;
    }
    setSavingLimits(true);
    try {
      const res = await api.updateProfile({ daily_limits: parsed });
      setProfile(res.profile);
      setNotice("Daily limits updated.");
      const fresh = await api.usage();
      setUsage(fresh);
      setLimits({
        refine: String(fresh.limits.refine),
        image: String(fresh.limits.image),
        video: String(fresh.limits.video),
      });
    } catch (err) {
      setLimitsError(
        err instanceof Error
          ? `${err.message} Limits above your server maximum are rejected.`
          : "Could not save limits.",
      );
    } finally {
      setSavingLimits(false);
    }
  }

  function savePreferences() {
    try {
      window.localStorage.setItem(DEFAULTS_KEY, JSON.stringify({ mode: defaultMode, aspect: defaultAspect }));
      window.localStorage.setItem(
        NOTIFY_KEY,
        JSON.stringify({ batch: notifyBatch, quota: notifyQuota }),
      );
      setNotice("Preferences saved on this device.");
    } catch {
      setError("Could not save preferences in this browser.");
    }
  }

  async function sendPasswordReset() {
    if (!profile?.email) return;
    setError(null);
    setNotice(null);
    setSendingReset(true);
    const { error: resetError } = await supabaseBrowser().auth.resetPasswordForEmail(
      profile.email,
      { redirectTo: `${window.location.origin}/auth/callback?next=/reset-password` },
    );
    setSendingReset(false);
    if (resetError) {
      setError(resetError.message);
      return;
    }
    setNotice(`Password reset link sent to ${profile.email}.`);
  }

  async function signOut() {
    setSigningOut(true);
    try {
      await supabaseBrowser().auth.signOut();
    } finally {
      router.replace("/login");
      router.refresh();
    }
  }

  const initials =
    (displayName || profile?.email || "AF")
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "AF";

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-10 px-6 py-8">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-outline-variant pb-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-headline-lg text-on-surface">Settings</h1>
          <p className="text-body-md text-on-surface-variant">
            Manage your account, usage quotas, and studio preferences.
          </p>
        </div>
        <nav aria-label="Settings sections" className="flex flex-wrap items-center gap-1">
          {[
            { href: "#account-section", label: "Account" },
            { href: "#usage-section", label: "Usage" },
            { href: "#preferences-section", label: "Preferences" },
          ].map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="rounded border border-outline-variant bg-surface-container px-2 py-1 text-label-md text-on-surface-variant hover:text-on-surface"
            >
              {link.label}
            </a>
          ))}
        </nav>
      </header>

      {error ? <Alert tone="error">{error}</Alert> : null}
      {notice ? <Alert tone="success">{notice}</Alert> : null}

      {loading ? (
        <div className="flex flex-col gap-4">
          <Skeleton className="h-40 w-full rounded-lg" />
          <Skeleton className="h-40 w-full rounded-lg" />
        </div>
      ) : (
        <>
          <section
            id="account-section"
            className="flex scroll-mt-8 flex-col gap-6 rounded-lg border border-outline-variant bg-surface-container p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <span className="flex h-14 w-14 items-center justify-center rounded-full border border-outline-variant bg-surface-container-high text-title-md text-on-surface">
                  {initials}
                </span>
                <div className="flex flex-col gap-1">
                  <h2 className="text-headline-md text-on-surface">Account</h2>
                  <p className="text-body-sm text-on-surface-variant">
                    {profile?.email} · Studio workspace
                  </p>
                </div>
              </div>
              <Button variant="secondary" onClick={saveProfile} disabled={savingProfile}>
                {savingProfile ? <Spinner /> : null}
                Save profile
              </Button>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Field label="Full name" htmlFor="settings-name">
                <Input
                  id="settings-name"
                  value={displayName}
                  onChange={(event) => setDisplayName(event.target.value)}
                  maxLength={60}
                />
              </Field>
              <Field label="Email address" htmlFor="settings-email">
                <Input id="settings-email" value={profile?.email ?? ""} readOnly disabled />
              </Field>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-outline-variant pt-4">
              <div className="flex flex-col gap-1">
                <span className="text-title-md text-on-surface">Password</span>
                <span className="text-body-sm text-on-surface-variant">
                  Member since {profile ? formatDate(profile.created_at) : "—"}
                </span>
              </div>
              <Button variant="secondary" onClick={sendPasswordReset} disabled={sendingReset}>
                {sendingReset ? <Spinner /> : null}
                Send password reset link
              </Button>
            </div>
          </section>

          <section
            id="usage-section"
            className="flex scroll-mt-8 flex-col gap-6 rounded-lg border border-outline-variant bg-surface-container p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-headline-md text-on-surface">Usage &amp; daily limits</h2>
              <span className="font-mono text-mono-sm text-on-surface-variant">
                Resets at midnight UTC
              </span>
            </div>

            {usage ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-2 rounded-md border border-outline-variant bg-surface-container-low p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-label-md text-on-surface-variant">Refinement</span>
                    <span className="font-mono text-mono-sm tabular-nums text-on-surface">
                      {formatNumber(usage.today.refine)} / {formatNumber(usage.limits.refine)}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-surface-container-highest">
                    <div
                      className="h-full bg-secondary"
                      style={{
                        width: `${Math.min(100, Math.round((usage.today.refine / usage.limits.refine) * 100))}%`,
                      }}
                    />
                  </div>
                </div>
                <div className="flex flex-col gap-2 rounded-md border border-outline-variant bg-surface-container-low p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-label-md text-on-surface-variant">Image generation</span>
                    <span className="font-mono text-mono-sm tabular-nums text-on-surface">
                      {formatNumber(usage.today.image)} / {formatNumber(usage.limits.image)}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-surface-container-highest">
                    <div
                      className="h-full bg-primary"
                      style={{
                        width: `${Math.min(100, Math.round((usage.today.image / usage.limits.image) * 100))}%`,
                      }}
                    />
                  </div>
                </div>
                <div className="flex flex-col gap-1 rounded-md border border-outline-variant bg-surface-container-low p-4">
                  <span className="text-label-md text-on-surface-variant">Storage consumption</span>
                  <span className="text-headline-md tabular-nums text-on-surface">
                    {formatBytes(usage.storage.used_bytes)} / {formatBytes(usage.storage.cap_bytes)}
                  </span>
                </div>
                <div className="flex flex-col gap-1 rounded-md border border-outline-variant bg-surface-container-low p-4">
                  <span className="text-label-md text-on-surface-variant">Storage remaining</span>
                  <span className="text-headline-md tabular-nums text-secondary">
                    {formatBytes(Math.max(0, usage.storage.cap_bytes - usage.storage.used_bytes))}
                  </span>
                </div>
              </div>
            ) : null}

            <div className="flex flex-col gap-3 border-t border-outline-variant pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-title-md text-on-surface">Per-user daily limits</span>
                <span className="text-body-sm text-on-surface-variant">
                  You can lower limits; the server maximum cannot be exceeded.
                </span>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <Field label="Refinements" htmlFor="limit-refine">
                  <Input
                    id="limit-refine"
                    type="number"
                    min={1}
                    value={limits.refine}
                    onChange={(event) => setLimits((l) => ({ ...l, refine: event.target.value }))}
                  />
                </Field>
                <Field label="Images" htmlFor="limit-image">
                  <Input
                    id="limit-image"
                    type="number"
                    min={1}
                    value={limits.image}
                    onChange={(event) => setLimits((l) => ({ ...l, image: event.target.value }))}
                  />
                </Field>
                <Field label="Videos" htmlFor="limit-video">
                  <Input
                    id="limit-video"
                    type="number"
                    min={1}
                    value={limits.video}
                    onChange={(event) => setLimits((l) => ({ ...l, video: event.target.value }))}
                  />
                </Field>
              </div>
              {limitsError ? <p className="text-body-sm text-error">{limitsError}</p> : null}
              <div>
                <Button variant="secondary" onClick={saveLimits} disabled={savingLimits}>
                  {savingLimits ? <Spinner /> : <Icon name="tune" className="text-[18px]" />}
                  Save limits
                </Button>
              </div>
            </div>
          </section>

          <section
            id="preferences-section"
            className="flex scroll-mt-8 flex-col gap-6 rounded-lg border border-outline-variant bg-surface-container p-6"
          >
            <h2 className="text-headline-md text-on-surface">Preferences</h2>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <Field label="Default generation mode" htmlFor="pref-mode">
                <Select
                  id="pref-mode"
                  value={defaultMode}
                  onChange={(event) => setDefaultMode(event.target.value)}
                >
                  <option value="image">Image</option>
                  <option value="video">Video</option>
                </Select>
              </Field>
              <Field label="Default aspect ratio" htmlFor="pref-aspect">
                <Select
                  id="pref-aspect"
                  value={defaultAspect}
                  onChange={(event) => setDefaultAspect(event.target.value)}
                >
                  <option value="16:9">16:9</option>
                  <option value="1:1">1:1</option>
                  <option value="9:16">9:16</option>
                  <option value="4:3">4:3</option>
                </Select>
              </Field>
              <Field label="Theme" htmlFor="pref-theme">
                <Select id="pref-theme" defaultValue="dark" disabled>
                  <option value="dark">Premium Dark</option>
                </Select>
              </Field>
            </div>

            <div className="flex flex-col gap-2 border-t border-outline-variant pt-4">
              <span className="text-title-md text-on-surface">Notifications</span>
              <label className="flex cursor-pointer items-center justify-between gap-4 py-1">
                <span className="text-body-md text-on-surface-variant">
                  Notify when batch generation completes
                </span>
                <input
                  type="checkbox"
                  checked={notifyBatch}
                  onChange={(event) => setNotifyBatch(event.target.checked)}
                  className="h-5 w-5 rounded border-outline-variant bg-surface-container-low text-primary focus:ring-primary"
                />
              </label>
              <label className="flex cursor-pointer items-center justify-between gap-4 py-1">
                <span className="text-body-md text-on-surface-variant">
                  Alert when remaining quota drops below 10%
                </span>
                <input
                  type="checkbox"
                  checked={notifyQuota}
                  onChange={(event) => setNotifyQuota(event.target.checked)}
                  className="h-5 w-5 rounded border-outline-variant bg-surface-container-low text-primary focus:ring-primary"
                />
              </label>
              <span className="text-body-sm text-on-surface-variant">
                Preferences are stored in this browser.
              </span>
            </div>

            <div>
              <Button variant="secondary" onClick={savePreferences}>
                <Icon name="save" className="text-[18px]" />
                Save preferences
              </Button>
            </div>
          </section>

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-outline-variant pt-4">
            <span className="text-body-sm text-on-surface-variant">
              Signed in as {displayName || profile?.email}
            </span>
            <Button variant="danger" onClick={signOut} disabled={signingOut}>
              {signingOut ? <Spinner /> : <Icon name="logout" className="text-[18px]" />}
              Sign out
            </Button>
          </div>
        </>
      )}
    </main>
  );
}

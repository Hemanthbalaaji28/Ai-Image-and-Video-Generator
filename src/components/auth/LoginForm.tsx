"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Field";
import { Alert, Spinner } from "@/components/ui/Feedback";
import { Icon } from "@/components/ui/Icon";
import { AuthFrame } from "./AuthFrame";

function safeNext(): string {
  if (typeof window === "undefined") return "/dashboard";
  const next = new URLSearchParams(window.location.search).get("next");
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";
}

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [mode, setMode] = useState<"password" | "magic">("password");
  const [loading, setLoading] = useState(false);
  const [oauthLoading, setOauthLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get("error")) {
      setError("Sign-in link could not be verified. Request a new one and try again.");
    }
  }, []);

  async function handlePassword(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);
    const { error: signInError } = await supabaseBrowser().auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    setLoading(false);
    if (signInError) {
      setError(signInError.message);
      return;
    }
    router.replace(safeNext());
    router.refresh();
  }

  async function handleMagicLink() {
    if (!email.trim()) {
      setError("Enter your email to receive a sign-in link.");
      return;
    }
    setError(null);
    setNotice(null);
    setLoading(true);
    const { error: otpError } = await supabaseBrowser().auth.signInWithOtp({
      email: email.trim(),
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback?next=/dashboard`,
      },
    });
    setLoading(false);
    if (otpError) {
      setError(otpError.message);
      return;
    }
    setNotice("Check your inbox — the sign-in link is valid for 60 minutes.");
  }

  async function handleOAuth(provider: "google" | "github") {
    setError(null);
    setOauthLoading(provider);
    const { error: oauthError } = await supabaseBrowser().auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: `${window.location.origin}/auth/callback?next=/dashboard`,
      },
    });
    if (oauthError) {
      setOauthLoading(null);
      setError(
        `${oauthError.message} Make sure ${provider === "google" ? "Google" : "GitHub"} OAuth is enabled in Supabase Auth.`,
      );
    }
  }

  return (
    <AuthFrame
      title="Sign in to ArtFlow"
      subtitle="One workspace for refined image and video creation."
      footer={
        <p className="text-body-sm text-on-surface-variant">
          New to ArtFlow?{" "}
          <Link href="/signup" className="text-label-md text-primary hover:underline">
            Create an account
          </Link>
        </p>
      }
    >
      <div className="grid grid-cols-2 gap-1 rounded-md border border-outline-variant bg-surface-container-low p-1">
        <button
          type="button"
          onClick={() => setMode("password")}
          className={`rounded-[8px] px-3 py-1.5 text-label-md transition-colors ${
            mode === "password"
              ? "bg-surface-container-highest text-on-surface"
              : "text-on-surface-variant hover:text-on-surface"
          }`}
        >
          Password
        </button>
        <button
          type="button"
          onClick={() => setMode("magic")}
          className={`rounded-[8px] px-3 py-1.5 text-label-md transition-colors ${
            mode === "magic"
              ? "bg-surface-container-highest text-on-surface"
              : "text-on-surface-variant hover:text-on-surface"
          }`}
        >
          Email link
        </button>
      </div>

      <form
        className="flex flex-col gap-4"
        onSubmit={mode === "password" ? handlePassword : (e) => e.preventDefault()}
      >
        <Field label="Email" htmlFor="login-email">
          <Input
            id="login-email"
            type="email"
            required
            autoComplete="email"
            placeholder="you@studio.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </Field>

        {mode === "password" ? (
          <Field label="Password" htmlFor="login-password">
            <div className="relative flex items-center">
              <Input
                id="login-password"
                type={showPassword ? "text" : "password"}
                required
                autoComplete="current-password"
                placeholder="Enter your password"
                className="pr-10"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
              <button
                type="button"
                onClick={() => setShowPassword((value) => !value)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute right-2 inline-flex h-8 w-8 items-center justify-center rounded text-on-surface-variant hover:text-on-surface"
              >
                <Icon name={showPassword ? "visibility_off" : "visibility"} className="text-[18px]" />
              </button>
            </div>
          </Field>
        ) : null}

        {mode === "password" ? (
          <div className="-mt-2 text-right">
            <Link href="/forgot-password" className="text-label-md text-primary hover:underline">
              Forgot password?
            </Link>
          </div>
        ) : null}

        {error ? <Alert tone="error">{error}</Alert> : null}
        {notice ? <Alert tone="success">{notice}</Alert> : null}

        {mode === "password" ? (
          <Button type="submit" size="lg" disabled={loading} className="w-full">
            {loading ? <Spinner /> : null}
            Sign in
          </Button>
        ) : (
          <Button
            type="button"
            size="lg"
            onClick={handleMagicLink}
            disabled={loading}
            className="w-full"
          >
            {loading ? <Spinner /> : <Icon name="mail" className="text-[18px]" />}
            Email me a sign-in link
          </Button>
        )}
      </form>

      <div className="flex items-center gap-2">
        <div className="h-px flex-1 bg-outline-variant" />
        <span className="text-label-md text-on-surface-variant">or continue with</span>
        <div className="h-px flex-1 bg-outline-variant" />
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Button
          variant="secondary"
          onClick={() => handleOAuth("google")}
          disabled={oauthLoading !== null}
        >
          {oauthLoading === "google" ? <Spinner /> : null}
          Google
        </Button>
        <Button
          variant="secondary"
          onClick={() => handleOAuth("github")}
          disabled={oauthLoading !== null}
        >
          {oauthLoading === "github" ? <Spinner /> : null}
          GitHub
        </Button>
      </div>
    </AuthFrame>
  );
}

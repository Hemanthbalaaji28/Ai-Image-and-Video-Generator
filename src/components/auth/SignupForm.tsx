"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Field";
import { Alert, Spinner } from "@/components/ui/Feedback";
import { Icon } from "@/components/ui/Icon";
import { AuthFrame } from "./AuthFrame";

export function SignupForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [oauthLoading, setOauthLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setNotice(null);

    if (password.length < 8) {
      setError("Use at least 8 characters for your password.");
      return;
    }

    setLoading(true);
    const { data, error: signUpError } = await supabaseBrowser().auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: { display_name: name.trim() },
        emailRedirectTo: `${window.location.origin}/auth/callback?next=/dashboard`,
      },
    });
    setLoading(false);

    if (signUpError) {
      setError(signUpError.message);
      return;
    }

    if (data.session) {
      router.replace("/dashboard");
      router.refresh();
      return;
    }

    setNotice(
      "Account created. Check your inbox to confirm your email, then sign in with your password.",
    );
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
      title="Create your account"
      subtitle="Start generating with intelligent prompt refinement."
      footer={
        <p className="text-body-sm text-on-surface-variant">
          Already have an account?{" "}
          <Link href="/login" className="text-label-md text-primary hover:underline">
            Sign in
          </Link>
        </p>
      }
    >
      <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
        <Field label="Full name" htmlFor="signup-name">
          <Input
            id="signup-name"
            type="text"
            required
            autoComplete="name"
            placeholder="Elena Rostova"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </Field>

        <Field label="Email" htmlFor="signup-email">
          <Input
            id="signup-email"
            type="email"
            required
            autoComplete="email"
            placeholder="you@studio.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </Field>

        <Field label="Password" htmlFor="signup-password">
          <div className="relative flex items-center">
            <Input
              id="signup-password"
              type={showPassword ? "text" : "password"}
              required
              autoComplete="new-password"
              placeholder="At least 8 characters"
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

        {error ? <Alert tone="error">{error}</Alert> : null}
        {notice ? <Alert tone="success">{notice}</Alert> : null}

        <Button type="submit" size="lg" disabled={loading} className="w-full">
          {loading ? <Spinner /> : null}
          Create account
        </Button>
      </form>

      <div className="flex items-center gap-2">
        <div className="h-px flex-1 bg-outline-variant" />
        <span className="text-label-md text-on-surface-variant">or sign up with</span>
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

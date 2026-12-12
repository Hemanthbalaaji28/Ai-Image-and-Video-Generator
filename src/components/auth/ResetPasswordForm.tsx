"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Field";
import { Alert, Spinner } from "@/components/ui/Feedback";
import { AuthFrame } from "./AuthFrame";

type State = "checking" | "ready" | "missing-session" | "done";

export function ResetPasswordForm() {
  const router = useRouter();
  const [state, setState] = useState<State>("checking");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    supabaseBrowser()
      .auth.getSession()
      .then(({ data }) => setState(data.session ? "ready" : "missing-session"))
      .catch(() => setState("missing-session"));
  }, []);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError("Use at least 8 characters for your new password.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    setLoading(true);
    const { error: updateError } = await supabaseBrowser().auth.updateUser({ password });
    setLoading(false);
    if (updateError) {
      setError(updateError.message);
      return;
    }
    setState("done");
    setTimeout(() => {
      router.replace("/dashboard");
      router.refresh();
    }, 1200);
  }

  return (
    <AuthFrame
      title="Choose a new password"
      subtitle="Set a password for your ArtFlow Studio account."
      footer={
        <p className="text-body-sm text-on-surface-variant">
          <Link href="/login" className="text-label-md text-primary hover:underline">
            Back to sign in
          </Link>
        </p>
      }
    >
      {state === "checking" ? (
        <div className="flex items-center justify-center py-6">
          <Spinner className="text-primary" />
        </div>
      ) : state === "missing-session" ? (
        <div className="flex flex-col gap-3">
          <Alert tone="warning">
            This reset link is missing or has expired. Request a fresh link from the forgot
            password page.
          </Alert>
          <Link
            href="/forgot-password"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2.5 text-label-lg text-on-primary"
          >
            Request a new link
          </Link>
        </div>
      ) : state === "done" ? (
        <Alert tone="success">Password updated. Taking you to your dashboard…</Alert>
      ) : (
        <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
          <Field label="New password" htmlFor="reset-password">
            <Input
              id="reset-password"
              type="password"
              required
              autoComplete="new-password"
              placeholder="At least 8 characters"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </Field>
          <Field label="Confirm password" htmlFor="reset-confirm">
            <Input
              id="reset-confirm"
              type="password"
              required
              autoComplete="new-password"
              placeholder="Repeat your new password"
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
            />
          </Field>

          {error ? <Alert tone="error">{error}</Alert> : null}

          <Button type="submit" size="lg" disabled={loading} className="w-full">
            {loading ? <Spinner /> : null}
            Update password
          </Button>
        </form>
      )}
    </AuthFrame>
  );
}

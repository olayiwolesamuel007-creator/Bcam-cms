"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";
import { Church, Loader2 } from "lucide-react";
import { Alert } from "@/components/ui";

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const callbackUrl = searchParams.get("callbackUrl") || "/dashboard";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const result = await signIn("credentials", { email, password, redirect: false });
      if (!result || result.error) {
        setError("Incorrect email or password, or your account is inactive.");
        return;
      }
      router.replace(callbackUrl.startsWith("/") ? callbackUrl : "/dashboard");
      router.refresh();
    } catch {
      setError("Could not sign in right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="w-full">
      <header className="mb-8">
        <span className="mb-6 flex h-10 w-10 items-center justify-center rounded-lg bg-accent text-on-accent">
          <Church className="h-5 w-5" />
        </span>
        <h1 className="text-[32px] font-semibold leading-tight tracking-[-0.02em] text-ink">Grace Attendance</h1>
        <p className="mt-2 text-sm text-muted">Sign in to manage attendance and follow-up.</p>
      </header>

      <form onSubmit={onSubmit} className="card space-y-6 p-6 sm:p-8">
        {error ? <Alert tone="error">{error}</Alert> : null}

        <div>
          <label htmlFor="email" className="field-label">
            Email address
          </label>
          <input
            id="email"
            name="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className="input"
            placeholder="you@church.org"
          />
        </div>

        <div>
          <label htmlFor="password" className="field-label">
            Password
          </label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="input"
            placeholder="••••••••"
          />
        </div>

        <button type="submit" disabled={loading} className="btn-primary min-h-11 w-full">
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Sign in
        </button>
      </form>

      <p className="mt-6 text-xs text-muted">
        Members checking in?{" "}
        <a href="/checkin" className="font-medium text-accent transition duration-150 ease-out hover:underline">
          Go to check-in
        </a>
      </p>
    </div>
  );
}

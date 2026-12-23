"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, Church, Loader2, ShieldAlert } from "lucide-react";

const TOKEN_KEY = "church_device_token";

type State =
  | { phase: "loading" }
  | { phase: "success"; name: string }
  | { phase: "error"; message: string };

export function PairDeviceClient() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token");
  const [state, setState] = useState<State>({ phase: "loading" });

  useEffect(() => {
    let cancelled = false;

    async function pair() {
      if (!token) {
        setState({ phase: "error", message: "This pairing link is incomplete." });
        return;
      }
      try {
        const response = await fetch("/api/devices/pair", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token }),
        });
        const payload = (await response.json()) as { deviceToken?: string; name?: string; error?: string };
        if (cancelled) return;
        if (!response.ok || !payload.deviceToken) {
          setState({ phase: "error", message: payload.error ?? "Could not pair this device." });
          return;
        }
        window.localStorage.setItem(TOKEN_KEY, payload.deviceToken);
        setState({ phase: "success", name: payload.name ?? "Member" });
      } catch {
        if (!cancelled) setState({ phase: "error", message: "Network problem. Please try the link again." });
      }
    }

    void pair();
    return () => {
      cancelled = true;
    };
  }, [token]);

  return (
    <main className="flex min-h-dvh items-center bg-canvas px-4 pb-[max(2.5rem,env(safe-area-inset-bottom))] pt-[max(2rem,env(safe-area-inset-top))] sm:px-6 sm:py-16">
      <div className="mx-auto w-full max-w-sm">
        <header className="mb-8 flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-accent text-on-accent">
            <Church className="h-5 w-5" />
          </span>
          <p className="text-sm font-semibold text-ink">Grace Attendance</p>
        </header>

        <div className="card p-6 sm:p-8">
          {state.phase === "loading" ? (
            <div className="flex items-start gap-3">
              <Loader2 className="mt-1 h-4 w-4 shrink-0 animate-spin text-accent" />
              <p className="text-sm text-muted">Pairing this device…</p>
            </div>
          ) : null}

          {state.phase === "success" ? (
            <>
              <CheckCircle2 className="h-6 w-6 text-success" />
              <h1 className="mt-4 text-xl font-semibold tracking-[-0.02em] text-ink">Device paired</h1>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                This browser is now linked to <strong className="font-medium text-ink">{state.name}</strong>. Next time you scan the program QR, you&apos;ll be checked in automatically.
              </p>
              <Link href="/checkin" className="btn-primary mt-6 w-full">Go to check-in</Link>
            </>
          ) : null}

          {state.phase === "error" ? (
            <>
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-warning-soft text-warning">
                <ShieldAlert className="h-4 w-4" />
              </span>
              <h1 className="mt-4 text-xl font-semibold tracking-[-0.02em] text-ink">Pairing link problem</h1>
              <p className="mt-2 text-sm leading-relaxed text-muted">{state.message}</p>
              <p className="mt-4 text-xs leading-relaxed text-muted">
                Pairing links expire after 15 minutes. If this member already has a device, an administrator must revoke it before pairing a new one.
              </p>
              <Link href="/checkin" className="btn-secondary mt-6 w-full">Back to check-in</Link>
            </>
          ) : null}
        </div>
      </div>
    </main>
  );
}

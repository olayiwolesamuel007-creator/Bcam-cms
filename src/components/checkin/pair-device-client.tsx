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
    <main className="flex min-h-dvh items-center justify-center bg-gradient-to-b from-indigo-50 via-white to-amber-50/50 px-4 pb-[max(2.5rem,env(safe-area-inset-bottom))] pt-[max(2rem,env(safe-area-inset-top))] sm:py-10">
      <div className="w-full max-w-md">
        <header className="mb-6 flex items-center justify-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-indigo-700 text-white">
            <Church className="h-5 w-5" />
          </span>
          <p className="text-sm font-semibold text-slate-900">Grace Attendance</p>
        </header>

        <div className="card p-5 text-center sm:p-7">
          {state.phase === "loading" ? (
            <>
              <Loader2 className="mx-auto h-7 w-7 animate-spin text-indigo-600" />
              <p className="mt-4 text-sm text-slate-600">Pairing this device…</p>
            </>
          ) : null}

          {state.phase === "success" ? (
            <>
              <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                <CheckCircle2 className="h-8 w-8" />
              </span>
              <h1 className="mt-4 text-xl font-semibold text-slate-900">Device paired</h1>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                This browser is now linked to <strong>{state.name}</strong>. Next time you scan the program QR, you&apos;ll be checked in automatically.
              </p>
              <Link href="/checkin" className="btn-primary mt-5 w-full">Go to check-in</Link>
            </>
          ) : null}

          {state.phase === "error" ? (
            <>
              <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-amber-100 text-amber-700">
                <ShieldAlert className="h-8 w-8" />
              </span>
              <h1 className="mt-4 text-xl font-semibold text-slate-900">Pairing link problem</h1>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{state.message}</p>
              <p className="mt-3 text-xs leading-relaxed text-slate-400">
                Pairing links expire after 15 minutes. If this member already has a device, an administrator must revoke it before pairing a new one.
              </p>
              <Link href="/checkin" className="btn-secondary mt-5 w-full">Back to check-in</Link>
            </>
          ) : null}
        </div>
      </div>
    </main>
  );
}

"use client";
/* eslint-disable react-hooks/set-state-in-effect -- reads the local device token on mount and checks in */

import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  Church,
  Clock,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  UserPlus,
} from "lucide-react";
import { Alert, Button } from "@/components/ui";
import { formatDateTime } from "@/lib/time";

const TOKEN_KEY = "church_device_token";

interface CheckInResult {
  ok: true;
  deviceToken?: string;
  kind: "member" | "visitor";
  name: string;
  status: string;
  checkInTime: string | null;
  alreadyCheckedIn?: boolean;
  isWorker?: boolean;
  visitCount?: number;
  program: { id: string; name: string; startTime: string };
}

interface ApiFailure {
  error?: string;
  details?: { code?: string };
}

type Phase = "checking" | "success" | "newcomer" | "error";

const STATUS_LABELS: Record<string, string> = {
  present: "You're checked in",
  early: "Checked in early",
  on_time: "Checked in on time",
  late: "Checked in late",
  returning: "Welcome back!",
  new: "Welcome!",
};

export function CheckinClient() {
  const searchParams = useSearchParams();
  const programId = searchParams.get("program");
  const [phase, setPhase] = useState<Phase>("checking");
  const [result, setResult] = useState<CheckInResult | null>(null);
  const [failure, setFailure] = useState<{ message: string; code?: string } | null>(null);
  const [storedToken, setStoredToken] = useState<string | null>(null);

  const submitToken = useCallback(
    async (token: string) => {
      setPhase("checking");
      setFailure(null);
      try {
        const response = await fetch("/api/attendance/checkin", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ deviceToken: token, programId: programId || undefined }),
        });
        const payload = (await response.json()) as CheckInResult | ApiFailure;
        if (!response.ok) {
          const error = payload as ApiFailure;
          const code = error.details?.code;
          if (response.status === 401 || code === "DEVICE_NOT_BOUND") {
            window.localStorage.removeItem(TOKEN_KEY);
            setStoredToken(null);
            setPhase("newcomer");
            return;
          }
          setFailure({ message: error.error ?? "Check-in could not be completed.", code });
          setPhase("error");
          return;
        }
        setResult(payload as CheckInResult);
        setPhase("success");
      } catch {
        setFailure({ message: "Network problem. Please try again or see an usher.", code: "NETWORK" });
        setPhase("error");
      }
    },
    [programId],
  );

  useEffect(() => {
    const token = window.localStorage.getItem(TOKEN_KEY);
    setStoredToken(token);
    if (token) {
      void submitToken(token);
    } else {
      setPhase("newcomer");
    }
  }, [submitToken]);

  return (
    <main className="relative min-h-dvh overflow-hidden bg-gradient-to-b from-indigo-50 via-white to-amber-50/50 px-4 pb-[max(2rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))] sm:py-12">
      <div className="pointer-events-none absolute -right-24 top-0 h-72 w-72 rounded-full bg-amber-200/40 blur-3xl" />
      <div className="pointer-events-none absolute -left-24 bottom-0 h-80 w-80 rounded-full bg-indigo-200/40 blur-3xl" />

      <div className="relative mx-auto w-full max-w-lg">
        <header className="mb-5 flex items-center justify-center gap-2.5 sm:mb-6">
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-indigo-700 text-white shadow-md shadow-indigo-900/15">
            <Church className="h-5 w-5" />
          </span>
          <div>
            <p className="text-sm font-semibold leading-tight text-slate-900">Grace Attendance</p>
            <p className="text-[11px] uppercase tracking-wider text-slate-400">Check-in</p>
          </div>
        </header>

        {phase === "checking" ? (
          <div className="card flex flex-col items-center px-6 py-14 text-center">
            <Loader2 className="h-7 w-7 animate-spin text-indigo-600" />
            <p className="mt-4 text-sm font-medium text-slate-800">Checking you in…</p>
            <p className="mt-1 text-xs text-slate-500">One moment while we find your record.</p>
          </div>
        ) : null}

        {phase === "success" && result ? (
          <div className="card overflow-hidden">
            <div className="bg-gradient-to-br from-indigo-700 to-indigo-900 px-5 pb-7 pt-6 text-center text-white sm:px-6 sm:pb-8 sm:pt-7">
              <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-white/15 ring-4 ring-white/10">
                <CheckCircle2 className="h-8 w-8" />
              </span>
              <h1 className="mt-4 text-balance text-xl font-semibold tracking-tight sm:text-2xl">
                {STATUS_LABELS[result.status] ?? (result.kind === "visitor" ? "Welcome!" : "You're checked in")}, {result.name.split(" ")[0]}
              </h1>
              <p className="mt-1 text-sm text-indigo-100">
                {result.program.name}
                {result.program.startTime ? ` · ${formatDateTime(result.program.startTime)}` : ""}
              </p>
            </div>

            <div className="space-y-4 px-4 py-5 sm:px-6 sm:py-6">
              <div className="rounded-2xl bg-slate-50 px-4 py-4 text-center">
                <p className="text-xs font-medium uppercase tracking-wider text-slate-400">Your name</p>
                <p className="mt-1 text-xl font-semibold text-slate-900">{result.name}</p>
                {result.alreadyCheckedIn ? (
                  <p className="mt-1 text-xs text-slate-500">You were already checked in for this program — no duplicate was created.</p>
                ) : null}
              </div>

              {result.kind === "visitor" ? (
                <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                  <Sparkles className="mt-0.5 h-4 w-4 shrink-0" />
                  <p>
                    {result.visitCount && result.visitCount > 1
                      ? `This is visit #${result.visitCount}. We're glad you came back!`
                      : "We're so glad you joined us for the first time. Our follow-up team will reach out within 48 hours."}
                  </p>
                </div>
              ) : null}

              {result.isWorker ? (
                <div className="flex items-start gap-3 rounded-2xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm text-indigo-900">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
                  <p>
                    Worker check-in recorded as <strong className="capitalize">{result.status.replace("_", " ")}</strong>. Thank you for serving today.
                  </p>
                </div>
              ) : null}

              <p className="flex items-start gap-2 text-xs leading-relaxed text-slate-500">
                <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                Keep this device with you. Next time, simply scan the program QR again and we will check you in automatically.
              </p>
            </div>
          </div>
        ) : null}

        {phase === "error" && failure ? (
          <div className="card space-y-4 p-5 text-center sm:p-6">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-700">
              <Clock className="h-6 w-6" />
            </span>
            <div>
              <h1 className="text-lg font-semibold text-slate-900">We couldn&apos;t complete your check-in</h1>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{failure.message}</p>
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              {storedToken && failure.code !== "WORKER_QR_CUTOFF" ? (
                <Button onClick={() => void submitToken(storedToken)}>
                  <RefreshCw className="h-4 w-4" /> Try again
                </Button>
              ) : null}
              {failure.code === "WORKER_QR_CUTOFF" ? (
                <p className="rounded-xl bg-slate-50 px-4 py-3 text-xs leading-relaxed text-slate-600">
                  An usher can mark you present manually. Your record will be flagged <strong>late</strong>, as required by the worker attendance policy.
                </p>
              ) : null}
            </div>
          </div>
        ) : null}

        {phase === "newcomer" ? (
          <NewcomerForm
            programId={programId}
            onRegistered={(payload) => {
              if (payload.deviceToken) window.localStorage.setItem(TOKEN_KEY, payload.deviceToken);
              setStoredToken(payload.deviceToken ?? null);
              setResult(payload);
              setPhase("success");
            }}
          />
        ) : null}

        <p className="mt-6 text-center text-xs text-slate-400">
          <a href="/login" className="hover:text-indigo-700 hover:underline">Church staff sign in</a>
        </p>
      </div>
    </main>
  );
}

function NewcomerForm({
  programId,
  onRegistered,
}: {
  programId: string | null;
  onRegistered: (payload: CheckInResult) => void;
}) {
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<{ message: string; code?: string } | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const response = await fetch("/api/attendance/register-newcomer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          programId: programId || undefined,
          firstName,
          lastName: lastName || undefined,
          phone: phone || undefined,
          email: email || undefined,
          address: address || undefined,
        }),
      });
      const payload = (await response.json()) as CheckInResult & ApiFailure;
      if (!response.ok) {
        setError({ message: payload.error ?? "Registration failed.", code: payload.details?.code });
        return;
      }
      onRegistered(payload);
    } catch {
      setError({ message: "Network problem. Please try again." });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="card overflow-hidden">
      <div className="border-b border-slate-100 bg-gradient-to-br from-white to-indigo-50/60 px-5 py-5 sm:px-6 sm:py-6">
        <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-indigo-700 text-white shadow-md shadow-indigo-900/15">
          <UserPlus className="h-5 w-5" />
        </span>
        <h1 className="mt-4 text-balance text-lg font-semibold tracking-tight text-slate-900 sm:text-xl">Welcome! Let&apos;s get you checked in</h1>
        <p className="mt-1 text-sm leading-relaxed text-slate-600">
          It looks like this is your first time checking in on this device. Share a few details and you&apos;re all set.
        </p>
      </div>

      <form onSubmit={submit} className="space-y-4 px-4 py-5 sm:px-6 sm:py-6">
        {error ? (
          <Alert tone={error.code === "MEMBER_EXISTS" ? "info" : "error"}>
            {error.message}
            {error.code === "MEMBER_EXISTS" || error.code === "DEVICE_ALREADY_BOUND" ? (
              <span className="mt-1 block text-xs">An usher or the follow-up team can help you pair this device.</span>
            ) : null}
          </Alert>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="ci-first" className="field-label">First name *</label>
            <input id="ci-first" required autoComplete="given-name" autoCapitalize="words" enterKeyHint="next" value={firstName} onChange={(event) => setFirstName(event.target.value)} className="input" placeholder="Ada" />
          </div>
          <div>
            <label htmlFor="ci-last" className="field-label">Last name</label>
            <input id="ci-last" autoComplete="family-name" autoCapitalize="words" enterKeyHint="next" value={lastName} onChange={(event) => setLastName(event.target.value)} className="input" placeholder="Okafor" />
          </div>
        </div>

        <div>
          <label htmlFor="ci-phone" className="field-label">Phone number</label>
          <input id="ci-phone" type="tel" inputMode="tel" autoComplete="tel" enterKeyHint="next" value={phone} onChange={(event) => setPhone(event.target.value)} className="input" placeholder="+234 801 234 5678" />
        </div>

        <div>
          <label htmlFor="ci-email" className="field-label">Email address</label>
          <input id="ci-email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" enterKeyHint="next" value={email} onChange={(event) => setEmail(event.target.value)} className="input" placeholder="you@example.org" />
          <p className="mt-1 text-xs text-slate-400">Provide at least a phone number or email so we can stay in touch.</p>
        </div>

        <div>
          <label htmlFor="ci-address" className="field-label">Home address <span className="font-normal text-slate-400">(optional)</span></label>
          <input id="ci-address" autoComplete="street-address" enterKeyHint="done" value={address} onChange={(event) => setAddress(event.target.value)} className="input" placeholder="Area, city" />
        </div>

        <div className="rounded-xl bg-slate-50 px-4 py-3 text-xs leading-relaxed text-slate-500">
          <ShieldCheck className="mr-1.5 inline h-3.5 w-3.5 text-indigo-600" />
          Your details are used for church attendance and follow-up only. This browser will be linked to your check-in record after you register.
        </div>

        <button type="submit" disabled={submitting} className="btn-primary min-h-12 w-full !py-3 text-base">
          {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
          {submitting ? "Checking you in…" : "Complete check-in"}
        </button>
      </form>
    </div>
  );
}

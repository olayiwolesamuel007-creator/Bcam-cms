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
import { Alert, Button, Card } from "@/components/ui";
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
    <main className="min-h-dvh bg-canvas px-4 pb-[max(2rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))] sm:px-6 sm:py-16">
      <div className="mx-auto w-full max-w-lg">
        <header className="mb-8 flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-accent text-on-accent">
            <Church className="h-5 w-5" />
          </span>
          <div>
            <p className="text-sm font-semibold leading-tight text-ink">Grace Attendance</p>
            <p className="text-xs leading-tight text-muted">Check-in</p>
          </div>
        </header>

        {phase === "checking" ? (
          <Card className="flex items-start gap-3 p-6">
            <Loader2 className="mt-1 h-4 w-4 shrink-0 animate-spin text-accent" />
            <div>
              <p className="text-sm font-medium text-ink">Checking you in…</p>
              <p className="mt-1 text-sm text-muted">One moment while we find your record.</p>
            </div>
          </Card>
        ) : null}

        {phase === "success" && result ? (
          <Card className="p-6 sm:p-8">
            <CheckCircle2 className="h-6 w-6 text-success" />
            <h1 className="mt-4 text-2xl font-semibold leading-tight tracking-[-0.02em] text-ink">
              {STATUS_LABELS[result.status] ?? (result.kind === "visitor" ? "Welcome!" : "You're checked in")}, {result.name.split(" ")[0]}
            </h1>
            <p className="mt-2 text-sm text-muted">
              {result.program.name}
              {result.program.startTime ? ` · ${formatDateTime(result.program.startTime)}` : ""}
            </p>

            <div className="mt-6 border-t border-line pt-6">
              <p className="text-xs text-muted">Your name</p>
              <p className="mt-1 text-xl font-semibold text-ink">{result.name}</p>
              {result.alreadyCheckedIn ? (
                <p className="mt-1 text-xs text-muted">You were already checked in for this program — no duplicate was created.</p>
              ) : null}
            </div>

            {result.kind === "visitor" ? (
              <div className="mt-6 flex items-start gap-3 rounded-xl border border-line bg-canvas px-4 py-3 text-sm text-muted">
                <Sparkles className="mt-1 h-4 w-4 shrink-0 text-accent" />
                <p>
                  {result.visitCount && result.visitCount > 1
                    ? `This is visit #${result.visitCount}. We're glad you came back!`
                    : "We're so glad you joined us for the first time. Our follow-up team will reach out within 48 hours."}
                </p>
              </div>
            ) : null}

            {result.isWorker ? (
              <div className="mt-4 flex items-start gap-3 rounded-xl border border-line bg-canvas px-4 py-3 text-sm text-muted">
                <ShieldCheck className="mt-1 h-4 w-4 shrink-0 text-accent" />
                <p>
                  Worker check-in recorded as <strong className="font-medium capitalize text-ink">{result.status.replace("_", " ")}</strong>. Thank you for serving today.
                </p>
              </div>
            ) : null}

            <p className="mt-6 flex items-start gap-2 text-xs leading-relaxed text-muted">
              <Clock className="mt-1 h-4 w-4 shrink-0" />
              Keep this device with you. Next time, simply scan the program QR again and we will check you in automatically.
            </p>
          </Card>
        ) : null}

        {phase === "error" && failure ? (
          <Card className="p-6 sm:p-8">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-warning-soft text-warning">
              <Clock className="h-4 w-4" />
            </span>
            <h1 className="mt-4 text-xl font-semibold text-ink">We couldn&apos;t complete your check-in</h1>
            <p className="mt-2 text-sm leading-relaxed text-muted">{failure.message}</p>
            {storedToken && failure.code !== "WORKER_QR_CUTOFF" ? (
              <div className="mt-6">
                <Button onClick={() => void submitToken(storedToken)}>
                  <RefreshCw className="h-4 w-4" /> Try again
                </Button>
              </div>
            ) : null}
            {failure.code === "WORKER_QR_CUTOFF" ? (
              <p className="mt-4 rounded-xl bg-canvas px-4 py-3 text-xs leading-relaxed text-muted">
                An usher can mark you present manually. Your record will be flagged <strong className="font-medium text-ink">late</strong>, as required by the worker attendance policy.
              </p>
            ) : null}
          </Card>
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

        <p className="mt-6 text-xs text-muted">
          <a href="/login" className="font-medium text-accent transition duration-150 ease-out hover:underline">Church staff sign in</a>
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
    <Card className="overflow-hidden">
      <div className="border-b border-line px-6 py-6 sm:px-8 sm:py-8">
        <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-accent text-on-accent">
          <UserPlus className="h-5 w-5" />
        </span>
        <h1 className="mt-4 text-xl font-semibold tracking-[-0.02em] text-ink">Welcome! Let&apos;s get you checked in</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          It looks like this is your first time checking in on this device. Share a few details and you&apos;re all set.
        </p>
      </div>

      <form onSubmit={submit} className="space-y-6 px-6 py-6 sm:px-8 sm:py-8">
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
          <p className="mt-2 text-xs text-muted">Provide at least a phone number or email so we can stay in touch.</p>
        </div>

        <div>
          <label htmlFor="ci-address" className="field-label">Home address <span className="font-normal text-faint">(optional)</span></label>
          <input id="ci-address" autoComplete="street-address" enterKeyHint="done" value={address} onChange={(event) => setAddress(event.target.value)} className="input" placeholder="Area, city" />
        </div>

        <p className="flex items-start gap-2 text-xs leading-relaxed text-muted">
          <ShieldCheck className="mt-1 h-4 w-4 shrink-0 text-faint" />
          Your details are used for church attendance and follow-up only. This browser will be linked to your check-in record after you register.
        </p>

        <button type="submit" disabled={submitting} className="btn-primary min-h-11 w-full">
          {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
          {submitting ? "Checking you in…" : "Complete check-in"}
        </button>
      </form>
    </Card>
  );
}

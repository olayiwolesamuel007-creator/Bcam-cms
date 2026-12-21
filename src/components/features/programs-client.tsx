"use client";
/* eslint-disable react-hooks/set-state-in-effect -- initial data fetch on mount intentionally sets loading state */

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Clock,
  Copy,
  Plus,
  QrCode,
  Settings2,
  Users,
} from "lucide-react";
import { Alert, Badge, Button, Card, EmptyState, Modal, PageHeader } from "@/components/ui";
import { formatDateTime } from "@/lib/time";
import type { ProgramRow, ProgramTypeRow } from "@/types/api";

interface Option {
  id: string;
  name: string;
}

interface Props {
  initialProgramTypes: ProgramTypeRow[];
  campuses: Option[];
  canWrite: boolean;
  defaultCampusId: string | null;
}

function toLocalInput(date: Date) {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function nextSunday() {
  const date = new Date();
  const day = date.getDay();
  const daysUntilSunday = (7 - day) % 7 || 7;
  date.setDate(date.getDate() + daysUntilSunday);
  date.setHours(9, 0, 0, 0);
  return date;
}

function dateKeyLocal(date: Date) {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

const STATUS_TONES = {
  scheduled: "sky",
  completed: "green",
  cancelled: "slate",
} as const;

export function ProgramsClient({ initialProgramTypes, campuses, canWrite, defaultCampusId }: Props) {
  const [programTypes, setProgramTypes] = useState<ProgramTypeRow[]>(initialProgramTypes);
  const [programs, setPrograms] = useState<ProgramRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const sunday = useMemo(() => nextSunday(), []);
  const [name, setName] = useState("Sunday Service");
  const [programTypeId, setProgramTypeId] = useState(initialProgramTypes[0]?.id ?? "");
  const [campusId, setCampusId] = useState(defaultCampusId ?? "");
  const [date, setDate] = useState(dateKeyLocal(sunday));
  const [startTime, setStartTime] = useState(toLocalInput(sunday));
  const [endTime, setEndTime] = useState(toLocalInput(new Date(sunday.getTime() + 2 * 60 * 60 * 1000)));
  const [qrActive, setQrActive] = useState(true);

  const [typesOpen, setTypesOpen] = useState(false);
  const [typeSaving, setTypeSaving] = useState(false);
  const [typeError, setTypeError] = useState<string | null>(null);
  const [typeName, setTypeName] = useState("");
  const [countsForAbsence, setCountsForAbsence] = useState(false);
  const [absenceThreshold, setAbsenceThreshold] = useState(2);
  const [workerGrace, setWorkerGrace] = useState(10);
  const [workerCutoff, setWorkerCutoff] = useState(20);
  const [isSpecial, setIsSpecial] = useState(false);

  const [qr, setQr] = useState<{ program: ProgramRow; dataUrl: string; url: string } | null>(null);
  const [qrLoadingId, setQrLoadingId] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/programs");
      const data = (await response.json()) as { items?: ProgramRow[]; error?: string };
      if (!response.ok) throw new Error(data.error ?? "Could not load programs");
      setPrograms(data.items ?? []);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load programs");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function openCreate() {
    const next = nextSunday();
    setName("Sunday Service");
    setProgramTypeId(programTypes[0]?.id ?? "");
    setCampusId(defaultCampusId ?? "");
    setDate(dateKeyLocal(next));
    setStartTime(toLocalInput(next));
    setEndTime(toLocalInput(new Date(next.getTime() + 2 * 60 * 60 * 1000)));
    setQrActive(true);
    setFormError(null);
    setFormOpen(true);
  }

  async function createProgram(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setFormError(null);
    try {
      const response = await fetch("/api/programs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          programTypeId,
          campusId: campusId || null,
          date,
          startTime: new Date(startTime).toISOString(),
          endTime: endTime ? new Date(endTime).toISOString() : null,
          qrActive,
        }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Could not create program");
      setFormOpen(false);
      setNotice("Program scheduled.");
      await load();
    } catch (createError) {
      setFormError(createError instanceof Error ? createError.message : "Could not create program");
    } finally {
      setSaving(false);
    }
  }

  async function toggleQr(program: ProgramRow) {
    setTogglingId(program.id);
    setError(null);
    try {
      const response = await fetch(`/api/programs/${program.id}/qr-toggle`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: !program.qrActive }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Could not update QR");
      setPrograms((current) =>
        current.map((item) => (item.id === program.id ? { ...item, qrActive: !program.qrActive } : item)),
      );
      setNotice(`QR check-in ${!program.qrActive ? "activated" : "deactivated"} for ${program.name}.`);
    } catch (toggleError) {
      setError(toggleError instanceof Error ? toggleError.message : "Could not update QR");
    } finally {
      setTogglingId(null);
    }
  }

  async function openQr(program: ProgramRow) {
    setQrLoadingId(program.id);
    setError(null);
    setCopied(false);
    try {
      const response = await fetch(`/api/programs/${program.id}/qr`);
      const data = (await response.json()) as { dataUrl?: string; checkInUrl?: string; error?: string };
      if (!response.ok || !data.dataUrl || !data.checkInUrl) throw new Error(data.error ?? "Could not generate QR");
      setQr({ program, dataUrl: data.dataUrl, url: data.checkInUrl });
    } catch (qrError) {
      setError(qrError instanceof Error ? qrError.message : "Could not generate QR");
    } finally {
      setQrLoadingId(null);
    }
  }

  async function copyUrl() {
    if (!qr) return;
    try {
      await navigator.clipboard.writeText(qr.url);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  async function createProgramType(event: React.FormEvent) {
    event.preventDefault();
    setTypeSaving(true);
    setTypeError(null);
    try {
      const response = await fetch("/api/program-types", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: typeName,
          countsForAbsence,
          absenceThreshold: Number(absenceThreshold),
          workerGraceMinutes: Number(workerGrace),
          workerQrCutoffMinutes: Number(workerCutoff),
          isSpecial,
        }),
      });
      const data = (await response.json()) as ProgramTypeRow & { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Could not create program type");
      setProgramTypes((current) => [...current, data].sort((a, b) => a.name.localeCompare(b.name)));
      setTypeName("");
      setCountsForAbsence(false);
      setAbsenceThreshold(2);
      setWorkerGrace(10);
      setWorkerCutoff(20);
      setIsSpecial(false);
      setNotice(`Program type "${data.name}" added.`);
    } catch (typeCreateError) {
      setTypeError(typeCreateError instanceof Error ? typeCreateError.message : "Could not create program type");
    } finally {
      setTypeSaving(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Programs"
        description="Schedule services and events, activate the check-in QR, and manage program rules."
        actions={
          <>
            {canWrite ? (
              <Button variant="secondary" onClick={() => { setTypesOpen(true); setTypeError(null); }}>
                <Settings2 className="h-4 w-4" /> Program types
              </Button>
            ) : null}
            {canWrite ? (
              <Button onClick={openCreate}>
                <Plus className="h-4 w-4" /> Schedule program
              </Button>
            ) : null}
          </>
        }
      />

      {notice ? <div className="mb-4"><Alert tone="success">{notice}</Alert></div> : null}
      {error ? <div className="mb-4"><Alert tone="error">{error}</Alert></div> : null}

      {loading && programs.length === 0 ? (
        <Card className="p-8 text-center text-sm text-slate-500 sm:p-12">Loading programs…</Card>
      ) : programs.length === 0 ? (
        <EmptyState
          title="No programs yet"
          description="Create a Sunday Service or another program to start tracking attendance."
          action={canWrite ? <Button onClick={openCreate}><Plus className="h-4 w-4" /> Schedule program</Button> : undefined}
        />
      ) : (
        <div className="space-y-3">
          {programs.map((program) => (
            <Card key={program.id} className="p-4 sm:p-5">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-start gap-4">
                  <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl bg-indigo-50 text-indigo-800">
                    <span className="text-[10px] font-semibold uppercase leading-none">
                      {new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" }).format(new Date(program.date))}
                    </span>
                    <span className="text-lg font-semibold leading-tight">
                      {new Intl.DateTimeFormat("en-GB", { day: "2-digit", timeZone: "UTC" }).format(new Date(program.date))}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-semibold text-slate-900">{program.name}</h2>
                      <Badge tone="indigo">{program.programType.name}</Badge>
                      <Badge tone={STATUS_TONES[program.status]}>{program.status}</Badge>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" /> {formatDateTime(program.startTime)}
                      </span>
                      {program.campus ? (
                        <span className="inline-flex items-center gap-1">
                          <Users className="h-3.5 w-3.5" /> {program.campus.name}
                        </span>
                      ) : null}
                      <span>{program._count?.attendance ?? 0} attendance records</span>
                      <span>{program._count?.visits ?? 0} visitor visits</span>
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2 max-sm:w-full sm:justify-end">
                  {canWrite ? (
                    <button
                      type="button"
                      role="switch"
                      aria-checked={program.qrActive}
                      aria-label={`QR check-in for ${program.name}`}
                      disabled={togglingId === program.id || program.status === "cancelled"}
                      onClick={() => void toggleQr(program)}
                      className={`inline-flex items-center justify-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition disabled:opacity-50 max-sm:min-h-11 max-sm:flex-1 ${
                        program.qrActive
                          ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                          : "border-slate-200 bg-slate-50 text-slate-500"
                      }`}
                    >
                      <span className={`h-2 w-2 rounded-full ${program.qrActive ? "bg-emerald-500" : "bg-slate-400"}`} />
                      {program.qrActive ? "QR active" : "QR inactive"}
                    </button>
                  ) : (
                    <Badge tone={program.qrActive ? "green" : "slate"}>{program.qrActive ? "QR active" : "QR inactive"}</Badge>
                  )}
                  <Button
                    variant="secondary"
                    size="sm"
                    className="max-sm:min-h-11 max-sm:flex-1"
                    loading={qrLoadingId === program.id}
                    disabled={!program.qrActive}
                    onClick={() => void openQr(program)}
                  >
                    <QrCode className="h-4 w-4" /> View QR
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal open={formOpen} onClose={() => setFormOpen(false)} title="Schedule a program" wide>
        <form onSubmit={createProgram} className="space-y-4">
          {formError ? <Alert tone="error">{formError}</Alert> : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="field-label" htmlFor="program-name">Program name *</label>
              <input id="program-name" required value={name} onChange={(event) => setName(event.target.value)} className="input" placeholder="Sunday Service" />
            </div>
            <div>
              <label className="field-label" htmlFor="program-type">Program type *</label>
              <select id="program-type" required value={programTypeId} onChange={(event) => setProgramTypeId(event.target.value)} className="input">
                {programTypes.map((type) => (
                  <option key={type.id} value={type.id}>{type.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="field-label" htmlFor="program-campus">Campus</label>
              <select id="program-campus" value={campusId} onChange={(event) => setCampusId(event.target.value)} className="input">
                <option value="">All campuses</option>
                {campuses.map((campus) => (
                  <option key={campus.id} value={campus.id}>{campus.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="field-label" htmlFor="program-date">Service date *</label>
              <input id="program-date" type="date" required value={date} onChange={(event) => setDate(event.target.value)} className="input" />
            </div>
            <div>
              <label className="field-label" htmlFor="program-start">Start time *</label>
              <input id="program-start" type="datetime-local" required value={startTime} onChange={(event) => setStartTime(event.target.value)} className="input" />
            </div>
            <div>
              <label className="field-label" htmlFor="program-end">End time</label>
              <input id="program-end" type="datetime-local" value={endTime} onChange={(event) => setEndTime(event.target.value)} className="input" />
            </div>
            <label className="flex items-center gap-2 self-end rounded-lg border border-slate-200 px-3 py-2.5 text-sm text-slate-700">
              <input type="checkbox" checked={qrActive} onChange={(event) => setQrActive(event.target.checked)} className="h-4 w-4 rounded border-slate-300 text-indigo-700" />
              Activate QR check-in immediately
            </label>
          </div>
          <p className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs text-slate-500">
            Times use your browser timezone. Members can self check-in for as long as the QR remains active; workers must scan within the program type&apos;s cutoff.
          </p>
          <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
            <Button type="button" variant="secondary" onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button type="submit" loading={saving}>Schedule program</Button>
          </div>
        </form>
      </Modal>

      <Modal open={typesOpen} onClose={() => setTypesOpen(false)} title="Program types & rules" wide>
        <div className="space-y-5">
          <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
            {programTypes.map((type) => (
              <div key={type.id} className="flex flex-col gap-1 px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-medium text-slate-900">{type.name}</p>
                  <p className="text-xs text-slate-500">
                    {type.countsForAbsence ? `Absence tracking after ${type.absenceThreshold} misses` : "Does not trigger absence follow-up"}
                    {" · "}Worker grace {type.workerGraceMinutes}m · QR cutoff {type.workerQrCutoffMinutes}m
                  </p>
                </div>
                {type.isSpecial ? <Badge tone="violet">Special</Badge> : <Badge tone="sky">Regular</Badge>}
              </div>
            ))}
          </div>

          <form onSubmit={createProgramType} className="space-y-4 rounded-xl border border-slate-200 p-4">
            <h3 className="text-sm font-semibold text-slate-900">Add a program type</h3>
            {typeError ? <Alert tone="error">{typeError}</Alert> : null}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="field-label" htmlFor="type-name">Name *</label>
                <input id="type-name" required value={typeName} onChange={(event) => setTypeName(event.target.value)} className="input" placeholder="e.g. Convention" />
              </div>
              <div>
                <label className="field-label" htmlFor="type-threshold">Missed services before follow-up</label>
                <input id="type-threshold" type="number" min={1} max={12} value={absenceThreshold} disabled={!countsForAbsence} onChange={(event) => setAbsenceThreshold(Number(event.target.value))} className="input" />
              </div>
              <div>
                <label className="field-label" htmlFor="type-grace">Worker grace (minutes)</label>
                <input id="type-grace" type="number" min={0} max={240} value={workerGrace} onChange={(event) => setWorkerGrace(Number(event.target.value))} className="input" />
              </div>
              <div>
                <label className="field-label" htmlFor="type-cutoff">Worker QR cutoff (minutes)</label>
                <input id="type-cutoff" type="number" min={0} max={480} value={workerCutoff} onChange={(event) => setWorkerCutoff(Number(event.target.value))} className="input" />
              </div>
              <div className="flex flex-col justify-end gap-2">
                <label className="flex items-center gap-2 text-sm text-slate-700">
                  <input type="checkbox" checked={countsForAbsence} onChange={(event) => setCountsForAbsence(event.target.checked)} className="h-4 w-4 rounded border-slate-300 text-indigo-700" />
                  Counts toward absent-member follow-up
                </label>
                <label className="flex items-center gap-2 text-sm text-slate-700">
                  <input type="checkbox" checked={isSpecial} onChange={(event) => setIsSpecial(event.target.checked)} className="h-4 w-4 rounded border-slate-300 text-indigo-700" />
                  Special program
                </label>
              </div>
            </div>
            <div className="flex justify-end">
              <Button type="submit" loading={typeSaving} className="max-sm:w-full">
                <Plus className="h-4 w-4" /> Add program type
              </Button>
            </div>
          </form>
          <p className="text-xs text-slate-500">
            Only program types marked for absence tracking trigger the 2-miss follow-up. Midweek, Vigil and special events can still track attendance without triggering follow-up.
          </p>
        </div>
      </Modal>

      <Modal open={Boolean(qr)} onClose={() => setQr(null)} title={qr ? `Check-in QR · ${qr.program.name}` : "Check-in QR"}>
        {qr ? (
          <div className="space-y-4">
            <div className="flex justify-center rounded-2xl border border-slate-200 bg-white p-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={qr.dataUrl} alt={`Check-in QR code for ${qr.program.name}`} className="h-auto w-full max-w-64 sm:h-64 sm:w-64" />
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input readOnly value={qr.url} className="input min-w-0 flex-1 font-mono text-xs" onFocus={(event) => event.currentTarget.select()} aria-label="Check-in URL" />
              <Button type="button" variant="secondary" onClick={() => void copyUrl()} className="shrink-0">
                <Copy className="h-4 w-4" /> {copied ? "Copied" : "Copy"}
              </Button>
            </div>
            <p className="text-xs leading-relaxed text-slate-500">
              Display this QR at the entrance. A first-time scan opens the newcomer form and locks check-in to that device. Returning members are checked in automatically once their device is paired.
            </p>
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:justify-between">
              <a href={qr.url} target="_blank" rel="noreferrer" className="btn-secondary">
                Open check-in page
              </a>
              <a href={qr.dataUrl} download={`${qr.program.name.replace(/\s+/g, "-").toLowerCase()}-qr.png`} className="btn-primary">
                Download PNG
              </a>
            </div>
          </div>
        ) : null}
      </Modal>
    </>
  );
}

"use client";
/* eslint-disable react-hooks/set-state-in-effect -- initial data fetch on mount intentionally sets loading state */

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Clock,
  Search,
  ShieldCheck,
  UserX,
  Users,
} from "lucide-react";
import { Alert, Badge, Button, Card, EmptyState, PageHeader } from "@/components/ui";
import { formatDateTime } from "@/lib/time";

interface ProgramOption {
  id: string;
  name: string;
  date: string;
  startTime: string;
  status: string;
  programTypeName: string;
  campusName: string | null;
}

interface AttendanceRecord {
  id: string;
  status: "present" | "early" | "on_time" | "late" | "absent";
  isExcused: boolean;
  excuseReason: string | null;
  checkInTime: string | null;
  method: string;
}

interface RosterRow {
  id: string;
  firstName: string;
  lastName: string;
  isWorker: boolean;
  workerRoles: string[];
  attendance: AttendanceRecord | null;
}

interface RosterResponse {
  program: {
    id: string;
    name: string;
    date: string;
    startTime: string;
    programType: { name: string };
    campus: { name: string } | null;
  };
  roster: RosterRow[];
  counts: { total: number; checkedIn: number; excused: number; absent: number; notRecorded: number };
}

const STATUS_STYLES: Record<string, { label: string; className: string }> = {
  present: { label: "Present", className: "bg-emerald-100 text-emerald-800" },
  early: { label: "Early", className: "bg-emerald-100 text-emerald-800" },
  on_time: { label: "On time", className: "bg-emerald-100 text-emerald-800" },
  late: { label: "Late", className: "bg-amber-100 text-amber-800" },
  absent: { label: "Absent", className: "bg-rose-100 text-rose-800" },
};

function statusDisplay(record: AttendanceRecord | null) {
  if (!record) return { label: "Not recorded", className: "bg-slate-100 text-slate-600" };
  if (record.isExcused) return { label: "Excused", className: "bg-amber-100 text-amber-800" };
  return STATUS_STYLES[record.status] ?? STATUS_STYLES.present;
}

export function AttendanceClient({
  programs,
  canManual,
  canExcuse,
}: {
  programs: ProgramOption[];
  canManual: boolean;
  canExcuse: boolean;
}) {
  const [programId, setProgramId] = useState(programs[0]?.id ?? "");
  const [data, setData] = useState<RosterResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [memberQuery, setMemberQuery] = useState("");
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const load = useCallback(async (targetProgramId: string) => {
    if (!targetProgramId) {
      setData(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/attendance?programId=${targetProgramId}`);
      const payload = (await response.json()) as RosterResponse & { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Could not load attendance");
      setData({ program: payload.program, roster: payload.roster, counts: payload.counts });
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load attendance");
      setData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(programId);
  }, [load, programId]);

  const filteredRoster = useMemo(() => {
    if (!data) return [];
    const term = memberQuery.trim().toLowerCase();
    if (!term) return data.roster;
    return data.roster.filter((member) =>
      `${member.firstName} ${member.lastName}`.toLowerCase().includes(term) ||
      (member.attendance && statusDisplay(member.attendance).label.toLowerCase().includes(term)),
    );
  }, [data, memberQuery]);

  async function mark(member: RosterRow, body: { status?: string; isExcused?: boolean; excuseReason?: string }) {
    const key = `${member.id}:${body.isExcused ? "excuse" : body.status ?? "present"}`;
    setBusyKey(key);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch("/api/attendance/manual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ memberId: member.id, programId, ...body }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Could not update attendance");
      setNotice(`${member.firstName} ${member.lastName} updated.`);
      await load(programId);
    } catch (markError) {
      setError(markError instanceof Error ? markError.message : "Could not update attendance");
    } finally {
      setBusyKey(null);
    }
  }

  function excuse(member: RosterRow) {
    const reason = window.prompt(`Reason for excusing ${member.firstName} ${member.lastName}:`);
    if (!reason || !reason.trim()) return;
    void mark(member, { isExcused: true, excuseReason: reason.trim() });
  }

  const selectedProgram = programs.find((program) => program.id === programId);
  const counts = data?.counts;

  return (
    <>
      <PageHeader
        title="Attendance"
        description="Take manual attendance, mark excused absences (admin), and monitor check-ins for each program."
        actions={
          <a href="/checkin" target="_blank" rel="noreferrer" className="btn-secondary">
            <Clock className="h-4 w-4" /> Open self check-in
          </a>
        }
      />

      {!programs.length ? (
        <EmptyState title="No programs available" description="Schedule a program first, then return here to take attendance." />
      ) : (
        <>
          <Card className="mb-4 p-3.5 sm:mb-5 sm:p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div className="w-full sm:max-w-xl">
                <label htmlFor="attendance-program" className="field-label">Program</label>
                <select id="attendance-program" value={programId} onChange={(event) => { setProgramId(event.target.value); setNotice(null); }} className="input">
                  {programs.map((program) => (
                    <option key={program.id} value={program.id}>
                      {program.name} · {formatDateTime(program.startTime)}
                      {program.campusName ? ` · ${program.campusName}` : ""}
                      {program.status !== "scheduled" ? ` (${program.status})` : ""}
                    </option>
                  ))}
                </select>
              </div>
              {selectedProgram ? (
                <div className="flex flex-wrap gap-2 text-xs">
                  <Badge tone="indigo">{selectedProgram.programTypeName}</Badge>
                  {selectedProgram.status === "cancelled" ? <Badge tone="red">Cancelled</Badge> : null}
                  {!canManual ? <Badge tone="slate">View only</Badge> : null}
                </div>
              ) : null}
            </div>
          </Card>

          {notice ? <div className="mb-4"><Alert tone="success">{notice}</Alert></div> : null}
          {error ? <div className="mb-4"><Alert tone="error">{error}</Alert></div> : null}

          {counts ? (
            <div className="mb-4 grid grid-cols-2 gap-2.5 sm:mb-5 sm:gap-3 lg:grid-cols-4">
              <Card className="flex items-center gap-2.5 p-3.5 sm:gap-3 sm:p-4">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 sm:h-10 sm:w-10"><CheckCircle2 className="h-5 w-5" /></span>
                <div className="min-w-0"><p className="text-xs text-slate-500">Checked in</p><p className="text-xl font-semibold text-slate-900 sm:text-2xl">{counts.checkedIn}</p></div>
              </Card>
              <Card className="flex items-center gap-2.5 p-3.5 sm:gap-3 sm:p-4">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700 sm:h-10 sm:w-10"><ShieldCheck className="h-5 w-5" /></span>
                <div className="min-w-0"><p className="text-xs text-slate-500">Excused</p><p className="text-xl font-semibold text-slate-900 sm:text-2xl">{counts.excused}</p></div>
              </Card>
              <Card className="flex items-center gap-2.5 p-3.5 sm:gap-3 sm:p-4">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-700 sm:h-10 sm:w-10"><UserX className="h-5 w-5" /></span>
                <div className="min-w-0"><p className="text-xs text-slate-500">Absent</p><p className="text-xl font-semibold text-slate-900 sm:text-2xl">{counts.absent}</p></div>
              </Card>
              <Card className="flex items-center gap-2.5 p-3.5 sm:gap-3 sm:p-4">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600 sm:h-10 sm:w-10"><Users className="h-5 w-5" /></span>
                <div className="min-w-0"><p className="text-xs text-slate-500">Not recorded</p><p className="text-xl font-semibold text-slate-900 sm:text-2xl">{counts.notRecorded}</p></div>
              </Card>
            </div>
          ) : null}

          <Card>
            <div className="flex flex-col gap-3 border-b border-slate-100 p-3.5 sm:flex-row sm:items-center sm:justify-between sm:p-4">
              <div className="relative w-full sm:max-w-sm">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input value={memberQuery} onChange={(event) => setMemberQuery(event.target.value)} placeholder="Find a member…" className="input pl-9" aria-label="Find a member" />
              </div>
              {counts ? <p className="text-xs text-slate-500">{counts.total} active member{counts.total === 1 ? "" : "s"} in scope</p> : null}
            </div>

            {loading && !data ? (
              <div className="px-5 py-12 text-center text-sm text-slate-500">Loading roster…</div>
            ) : !data ? (
              <div className="px-5 py-12 text-center text-sm text-slate-500">Select a program to view its attendance.</div>
            ) : filteredRoster.length === 0 ? (
              <div className="px-5 py-12 text-center text-sm text-slate-500">
                {memberQuery ? "No members match your search." : "No active members in this program's scope."}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="table-mobile w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-4 py-3 font-medium">Member</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-4 py-3 font-medium">Time / method</th>
                      {canManual ? <th className="px-4 py-3 text-right font-medium">Actions</th> : null}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredRoster.map((member) => {
                      const record = member.attendance;
                      const display = statusDisplay(record);
                      const excusedLocked = Boolean(record?.isExcused) && !canExcuse;
                      return (
                        <tr key={member.id} className="hover:bg-slate-50/50">
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-medium text-slate-900">{member.firstName} {member.lastName}</span>
                              {member.isWorker ? <Badge tone="violet">Worker{member.workerRoles[0] ? ` · ${member.workerRoles[0]}` : ""}</Badge> : null}
                            </div>
                            {record?.isExcused && record.excuseReason ? (
                              <p className="mt-0.5 text-xs text-slate-500">Reason: {record.excuseReason}</p>
                            ) : null}
                          </td>
                          <td data-label="Status" className="px-4 py-3">
                            <span className={`badge ${display.className}`}>{display.label}</span>
                          </td>
                          <td data-label="Time / method" className="px-4 py-3 text-xs text-slate-500">
                            {record?.checkInTime ? (
                              <>
                                <p>{formatDateTime(record.checkInTime)}</p>
                                <p className="capitalize">{record.method.replace(/_/g, " ")}</p>
                              </>
                            ) : record?.isExcused ? "Excused absence" : "—"}
                          </td>
                          {canManual ? (
                            <td className="px-4 py-3">
                              <div className="flex flex-wrap justify-end gap-1.5 max-md:justify-start">
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  loading={busyKey === `${member.id}:present`}
                                  disabled={excusedLocked || Boolean(busyKey)}
                                  onClick={() => void mark(member, {})}
                                >
                                  Mark present
                                </Button>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  loading={busyKey === `${member.id}:absent`}
                                  disabled={excusedLocked || Boolean(busyKey)}
                                  onClick={() => void mark(member, { status: "absent" })}
                                >
                                  Absent
                                </Button>
                                {canExcuse ? (
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    loading={busyKey === `${member.id}:excuse`}
                                    disabled={Boolean(busyKey)}
                                    onClick={() => excuse(member)}
                                  >
                                    Excuse
                                  </Button>
                                ) : null}
                              </div>
                            </td>
                          ) : null}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <p className="mt-4 text-xs leading-relaxed text-slate-400">
            Manual worker check-ins after the QR cutoff are automatically flagged late. Only administrators can mark or change excused absences; excused absences reset the absence streak without notifying the member.
          </p>
        </>
      )}
    </>
  );
}

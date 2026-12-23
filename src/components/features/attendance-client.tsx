"use client";
/* eslint-disable react-hooks/set-state-in-effect -- initial data fetch on mount intentionally sets loading state */

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Clock,
  Search,
} from "lucide-react";
import { Alert, Badge, Button, Card, EmptyState, MetricCard, PageHeader } from "@/components/ui";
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

interface ServingRow {
  id: string;
  status: "present" | "early" | "on_time" | "late" | "absent";
  checkInTime: string | null;
  method: string;
  worker: { id: string; firstName: string; lastName: string | null; role: string | null };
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
  serving: ServingRow[];
}

const STATUS_STYLES: Record<string, { label: string; className: string }> = {
  present: { label: "Present", className: "bg-success-soft text-success" },
  early: { label: "Early", className: "bg-success-soft text-success" },
  on_time: { label: "On time", className: "bg-success-soft text-success" },
  late: { label: "Late", className: "bg-warning-soft text-warning" },
  absent: { label: "Absent", className: "bg-danger-soft text-danger" },
};

function statusDisplay(record: AttendanceRecord | null) {
  if (!record) return { label: "Not recorded", className: "bg-surface-2 text-muted" };
  if (record.isExcused) return { label: "Excused", className: "bg-warning-soft text-warning" };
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
      setData({
        program: payload.program,
        roster: payload.roster,
        counts: payload.counts,
        serving: payload.serving ?? [],
      });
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
          <Card className="mb-6 p-4 sm:p-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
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
            <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
              {[
                ["Checked in", counts.checkedIn],
                ["Excused", counts.excused],
                ["Absent", counts.absent],
                ["Not recorded", counts.notRecorded],
              ].map(([label, value]) => (
                <MetricCard key={label} label={String(label)} value={value} />
              ))}
            </div>
          ) : null}

          <Card>
            <div className="flex flex-col gap-3 border-b border-line p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <div className="relative w-full sm:max-w-sm">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
                <input value={memberQuery} onChange={(event) => setMemberQuery(event.target.value)} placeholder="Find a member…" className="input pl-9" aria-label="Find a member" />
              </div>
              {counts ? <p className="text-xs text-muted">{counts.total} active member{counts.total === 1 ? "" : "s"} in scope</p> : null}
            </div>

            {loading && !data ? (
              <p className="px-5 py-12 text-sm text-muted">Loading roster…</p>
            ) : !data ? (
              <p className="px-5 py-12 text-sm text-muted">Select a program to view its attendance.</p>
            ) : filteredRoster.length === 0 ? (
              <p className="px-5 py-12 text-sm text-muted">
                {memberQuery ? "No members match your search." : "No active members in this program's scope."}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="table-mobile w-full text-left text-sm">
                  <thead className="text-xs text-muted">
                    <tr>
                      <th className="px-5 py-3 font-medium">Member</th>
                      <th className="px-5 py-3 font-medium">Status</th>
                      <th className="px-5 py-3 font-medium">Time / method</th>
                      {canManual ? <th className="px-5 py-3 text-right font-medium">Actions</th> : null}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {filteredRoster.map((member) => {
                      const record = member.attendance;
                      const display = statusDisplay(record);
                      const excusedLocked = Boolean(record?.isExcused) && !canExcuse;
                      return (
                        <tr key={member.id}>
                          <td className="px-5 py-3.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-medium text-ink">{member.firstName} {member.lastName}</span>
                              {member.isWorker ? <Badge tone="violet">Worker{member.workerRoles[0] ? ` · ${member.workerRoles[0]}` : ""}</Badge> : null}
                            </div>
                            {record?.isExcused && record.excuseReason ? (
                              <p className="mt-1 text-xs text-muted">Reason: {record.excuseReason}</p>
                            ) : null}
                          </td>
                          <td data-label="Status" className="px-5 py-3.5">
                            <span className={`badge ${display.className}`}>{display.label}</span>
                          </td>
                          <td data-label="Time / method" className="px-5 py-3.5 text-xs text-muted">
                            {record?.checkInTime ? (
                              <>
                                <p>{formatDateTime(record.checkInTime)}</p>
                                <p className="capitalize">{record.method.replace(/_/g, " ")}</p>
                              </>
                            ) : record?.isExcused ? "Excused absence" : "—"}
                          </td>
                          {canManual ? (
                            <td className="px-5 py-3.5">
                              <div className="flex flex-wrap justify-end gap-2 max-md:justify-start">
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

          {data ? (
            <Card className="mt-6">
              <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-4 sm:px-5">
                <div>
                  <h2 className="text-sm font-semibold text-ink">Serving team check-ins</h2>
                  <p className="mt-1 text-xs text-muted">Workers without member records who scanned this program&apos;s QR.</p>
                </div>
                <span className="shrink-0 text-xs text-muted">{data.serving.length} checked in</span>
              </div>
              {data.serving.length === 0 ? (
                <p className="px-5 py-8 text-sm text-muted">
                  No serving team check-ins yet. Workers can tap &ldquo;Serving today?&rdquo; on the QR check-in page.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="table-mobile w-full text-left text-sm">
                    <thead className="text-xs text-muted">
                      <tr>
                        <th className="px-5 py-3 font-medium">Worker</th>
                        <th className="px-5 py-3 font-medium">Status</th>
                        <th className="px-5 py-3 font-medium">Time / method</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {data.serving.map((row) => {
                        const display =
                          STATUS_STYLES[row.status] ?? { label: row.status, className: "bg-surface-2 text-muted" };
                        return (
                          <tr key={row.id}>
                            <td className="px-5 py-3.5">
                              <span className="font-medium text-ink">
                                {row.worker.firstName} {row.worker.lastName ?? ""}
                              </span>
                              {row.worker.role ? <p className="mt-0.5 text-xs text-muted">{row.worker.role}</p> : null}
                            </td>
                            <td data-label="Status" className="px-5 py-3.5">
                              <span className={`badge ${display.className}`}>{display.label}</span>
                            </td>
                            <td data-label="Time / method" className="px-5 py-3.5 text-xs text-muted">
                              {row.checkInTime ? (
                                <>
                                  <p>{formatDateTime(row.checkInTime)}</p>
                                  <p className="capitalize">{row.method.replace(/_/g, " ")}</p>
                                </>
                              ) : (
                                "—"
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          ) : null}

          <p className="mt-6 text-xs leading-relaxed text-muted">
            Manual worker check-ins after the QR cutoff are automatically flagged late. Only administrators can mark or change excused absences; excused absences reset the absence streak without notifying the member.
          </p>
        </>
      )}
    </>
  );
}

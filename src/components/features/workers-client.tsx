"use client";
/* eslint-disable react-hooks/set-state-in-effect -- initial data fetch on mount intentionally sets loading state */

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Plus,
  ShieldAlert,
  Trash2,
  UserCog,
  Users,
} from "lucide-react";
import { Alert, Badge, Button, Card, EmptyState, Modal, PageHeader } from "@/components/ui";
import { formatDateOnly, formatDateTime } from "@/lib/time";

interface ProgramOption {
  id: string;
  name: string;
  label: string;
}
interface WorkerOption {
  id: string;
  name: string;
}

interface ServingWorkerRow {
  id: string;
  firstName: string;
  lastName: string | null;
  phone: string | null;
  role: string | null;
  active: boolean;
  campus: { id: string; name: string } | null;
  _count?: { attendance: number };
}

interface AssignmentRow {
  id: string;
  role: string;
  expectedArrival: string | null;
  member: { id: string; firstName: string; lastName: string; phone: string | null };
}

interface DisciplineRow {
  id: string;
  violation: "late" | "absent";
  action: "fine" | "warning" | "suspension" | "none";
  reason: string;
  amount: string | number;
  status: "pending" | "paid" | "waived" | "appealed";
  createdAt: string;
  member: { id: string; firstName: string; lastName: string };
  program: { id: string; name: string; date: string };
}

interface Fines {
  late: number;
  absent: number;
  currency: string;
}

const STATUS_TONES: Record<DisciplineRow["status"], "amber" | "green" | "slate" | "red"> = {
  pending: "amber",
  paid: "green",
  waived: "slate",
  appealed: "red",
};

export function WorkersClient({
  programs,
  workers,
  canWrite,
  canDiscipline,
  fines,
}: {
  programs: ProgramOption[];
  workers: WorkerOption[];
  canWrite: boolean;
  canDiscipline: boolean;
  fines: Fines;
}) {
  const [programId, setProgramId] = useState(programs[0]?.id ?? "");
  const [tab, setTab] = useState<"assignments" | "discipline" | "serving">("assignments");
  const [assignments, setAssignments] = useState<AssignmentRow[]>([]);
  const [disciplines, setDisciplines] = useState<DisciplineRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [assignOpen, setAssignOpen] = useState(false);
  const [assignMemberId, setAssignMemberId] = useState(workers[0]?.id ?? "");
  const [assignRole, setAssignRole] = useState("Usher");
  const [assignSaving, setAssignSaving] = useState(false);
  const [assignError, setAssignError] = useState<string | null>(null);

  const [discOpen, setDiscOpen] = useState(false);
  const [discMemberId, setDiscMemberId] = useState("");
  const [violation, setViolation] = useState<"late" | "absent">("late");
  const [action, setAction] = useState<DisciplineRow["action"]>("fine");
  const [reason, setReason] = useState("");
  const [amount, setAmount] = useState(fines.late);
  const [discSaving, setDiscSaving] = useState(false);
  const [discError, setDiscError] = useState<string | null>(null);
  const [statusBusyId, setStatusBusyId] = useState<string | null>(null);

  const [roster, setRoster] = useState<ServingWorkerRow[]>([]);
  const [rosterLoading, setRosterLoading] = useState(true);
  const [rosterOpen, setRosterOpen] = useState(false);
  const [rosterFirstName, setRosterFirstName] = useState("");
  const [rosterLastName, setRosterLastName] = useState("");
  const [rosterPhone, setRosterPhone] = useState("");
  const [rosterRole, setRosterRole] = useState("");
  const [rosterSaving, setRosterSaving] = useState(false);
  const [rosterError, setRosterError] = useState<string | null>(null);
  const [rosterBusyId, setRosterBusyId] = useState<string | null>(null);

  const loadRoster = useCallback(async () => {
    setRosterLoading(true);
    try {
      const response = await fetch("/api/serving-workers");
      const data = (await response.json().catch(() => null)) as
        | { items?: ServingWorkerRow[]; error?: string }
        | null;
      if (!response.ok || !data) throw new Error(data?.error ?? "Could not load serving team");
      setRoster(data.items ?? []);
    } catch (rosterLoadError) {
      setError(rosterLoadError instanceof Error ? rosterLoadError.message : "Could not load serving team");
    } finally {
      setRosterLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRoster();
  }, [loadRoster]);

  const load = useCallback(async (targetProgramId: string) => {
    if (!targetProgramId) {
      setAssignments([]);
      setDisciplines([]);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [assignResponse, discResponse] = await Promise.all([
        fetch(`/api/workers/assignments?programId=${targetProgramId}`),
        fetch(`/api/workers/discipline?programId=${targetProgramId}`),
      ]);
      const assignData = (await assignResponse.json()) as { items?: AssignmentRow[]; error?: string };
      const discData = (await discResponse.json()) as { items?: DisciplineRow[]; error?: string };
      if (!assignResponse.ok) throw new Error(assignData.error ?? "Could not load assignments");
      if (!discResponse.ok) throw new Error(discData.error ?? "Could not load discipline ledger");
      setAssignments(assignData.items ?? []);
      setDisciplines(discData.items ?? []);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load worker data");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(programId);
  }, [load, programId]);

  function openAssign() {
    setAssignMemberId(workers[0]?.id ?? "");
    setAssignRole("Usher");
    setAssignError(null);
    setAssignOpen(true);
  }

  async function createAssignment(event: React.FormEvent) {
    event.preventDefault();
    setAssignSaving(true);
    setAssignError(null);
    try {
      const response = await fetch("/api/workers/assignments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ memberId: assignMemberId, programId, role: assignRole }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Could not assign worker");
      setAssignOpen(false);
      setNotice("Worker assigned.");
      await load(programId);
    } catch (createError) {
      setAssignError(createError instanceof Error ? createError.message : "Could not assign worker");
    } finally {
      setAssignSaving(false);
    }
  }

  async function removeAssignment(assignment: AssignmentRow) {
    if (!window.confirm(`Remove ${assignment.member.firstName} ${assignment.member.lastName} as ${assignment.role}?`)) return;
    setError(null);
    try {
      const response = await fetch(`/api/workers/assignments/${assignment.id}`, { method: "DELETE" });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Could not remove assignment");
      setNotice("Assignment removed.");
      await load(programId);
    } catch (removeError) {
      setError(removeError instanceof Error ? removeError.message : "Could not remove assignment");
    }
  }

  function openDiscipline(memberId?: string) {
    setDiscMemberId(memberId ?? assignments[0]?.member.id ?? workers[0]?.id ?? "");
    setViolation("late");
    setAction("fine");
    setReason("");
    setAmount(fines.late);
    setDiscError(null);
    setDiscOpen(true);
  }

  function updateViolation(next: "late" | "absent") {
    setViolation(next);
    if (action === "fine") setAmount(next === "late" ? fines.late : fines.absent);
  }

  async function createDiscipline(event: React.FormEvent) {
    event.preventDefault();
    setDiscSaving(true);
    setDiscError(null);
    try {
      const response = await fetch("/api/workers/discipline", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          memberId: discMemberId,
          programId,
          violation,
          action,
          reason,
          amount: action === "fine" ? Number(amount) : 0,
        }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Could not record discipline");
      setDiscOpen(false);
      setNotice("Discipline record created and coordinators notified.");
      await load(programId);
    } catch (createError) {
      setDiscError(createError instanceof Error ? createError.message : "Could not record discipline");
    } finally {
      setDiscSaving(false);
    }
  }

  async function updateStatus(discipline: DisciplineRow, status: DisciplineRow["status"]) {
    setStatusBusyId(discipline.id);
    setError(null);
    try {
      const response = await fetch(`/api/workers/discipline/${discipline.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Could not update status");
      setDisciplines((current) =>
        current.map((item) => (item.id === discipline.id ? { ...item, status } : item)),
      );
      setNotice("Discipline ledger updated.");
    } catch (statusError) {
      setError(statusError instanceof Error ? statusError.message : "Could not update status");
    } finally {
      setStatusBusyId(null);
    }
  }

  function openRoster() {
    setRosterFirstName("");
    setRosterLastName("");
    setRosterPhone("");
    setRosterRole("");
    setRosterError(null);
    setRosterOpen(true);
  }

  async function createServingWorker(event: React.FormEvent) {
    event.preventDefault();
    setRosterSaving(true);
    setRosterError(null);
    try {
      const response = await fetch("/api/serving-workers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstName: rosterFirstName,
          lastName: rosterLastName || undefined,
          phone: rosterPhone || undefined,
          role: rosterRole || undefined,
        }),
      });
      const data = (await response.json().catch(() => null)) as (ServingWorkerRow & { error?: string }) | null;
      if (!response.ok || !data) throw new Error(data?.error ?? "Could not add serving team member");
      setRosterOpen(false);
      setNotice("Serving team member added.");
      await loadRoster();
    } catch (createError) {
      setRosterError(createError instanceof Error ? createError.message : "Could not add serving team member");
    } finally {
      setRosterSaving(false);
    }
  }

  async function toggleServingWorker(worker: ServingWorkerRow) {
    setRosterBusyId(worker.id);
    setError(null);
    try {
      const response = await fetch(`/api/serving-workers/${worker.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: !worker.active }),
      });
      const data = (await response.json().catch(() => null)) as (ServingWorkerRow & { error?: string }) | null;
      if (!response.ok || !data) throw new Error(data?.error ?? "Could not update serving team member");
      setRoster((current) => current.map((item) => (item.id === worker.id ? { ...item, ...data } : item)));
      setNotice(
        `${`${worker.firstName} ${worker.lastName ?? ""}`.trim()} ${!worker.active ? "reactivated" : "deactivated"}.`,
      );
    } catch (toggleError) {
      setError(toggleError instanceof Error ? toggleError.message : "Could not update serving team member");
    } finally {
      setRosterBusyId(null);
    }
  }

  const assignmentMemberIds = new Set(assignments.map((assignment) => assignment.member.id));
  const eligibleDiscMembers = workers.filter((worker) => assignmentMemberIds.has(worker.id));
  const totalFines = disciplines
    .filter((item) => item.action === "fine" && item.status === "pending")
    .reduce((sum, item) => sum + Number(item.amount), 0);

  return (
    <>
      <PageHeader
        title="Workers"
        description="Assign workers to programs, monitor punctuality and maintain the discipline ledger."
        actions={
          canWrite && programId ? (
            <Button onClick={openAssign}>
              <Plus className="h-4 w-4" /> Assign worker
            </Button>
          ) : undefined
        }
      />

      {notice ? <div className="mb-4"><Alert tone="success">{notice}</Alert></div> : null}
      {error ? <div className="mb-4"><Alert tone="error">{error}</Alert></div> : null}

      {programs.length === 0 ? (
        <EmptyState title="No programs available" description="Schedule a program before assigning workers." />
      ) : (
        <>
          <Card className="mb-6 p-4 sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div className="w-full sm:max-w-xl">
                <label htmlFor="worker-program" className="field-label">Program</label>
                <select id="worker-program" value={programId} onChange={(event) => { setProgramId(event.target.value); setNotice(null); }} className="input">
                  {programs.map((program) => <option key={program.id} value={program.id}>{program.label}</option>)}
                </select>
              </div>
              <div className="grid w-full grid-cols-3 gap-1 rounded-lg border border-line bg-surface-2 p-1 sm:inline-flex sm:w-auto">
                <button
                  type="button"
                  onClick={() => setTab("assignments")}
                  className={`inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-2 py-1.5 text-xs font-medium transition duration-150 ease-out sm:gap-2 sm:px-3 sm:text-sm ${tab === "assignments" ? "bg-surface text-ink shadow-ambient" : "text-muted hover:text-ink"}`}
                >
                  <UserCog className="hidden h-4 w-4 sm:block" /> Assignments <span className="hidden sm:inline">({assignments.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTab("discipline")}
                  className={`inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-2 py-1.5 text-xs font-medium transition duration-150 ease-out sm:gap-2 sm:px-3 sm:text-sm ${tab === "discipline" ? "bg-surface text-ink shadow-ambient" : "text-muted hover:text-ink"}`}
                >
                  <ShieldAlert className="hidden h-4 w-4 sm:block" /> Discipline <span className="hidden sm:inline">({disciplines.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTab("serving")}
                  className={`inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-2 py-1.5 text-xs font-medium transition duration-150 ease-out sm:gap-2 sm:px-3 sm:text-sm ${tab === "serving" ? "bg-surface text-ink shadow-ambient" : "text-muted hover:text-ink"}`}
                >
                  <Users className="hidden h-4 w-4 sm:block" /> Serving <span className="hidden sm:inline">({roster.length})</span>
                </button>
              </div>
            </div>
          </Card>

          {tab === "assignments" ? (
            <Card>
              <div className="flex items-center justify-between border-b border-line px-4 py-4">
                <h2 className="text-sm font-semibold text-ink">Assigned workers</h2>
                {loading ? <span className="text-xs text-faint">Loading…</span> : null}
              </div>
              {assignments.length === 0 && !loading ? (
                <div className="p-4">
                  <EmptyState
                    className="border-0 bg-transparent p-4 sm:p-6"
                    title="No workers assigned"
                    description="Assign workers so the system can apply punctuality rules and QR cutoff."
                    action={canWrite ? <Button onClick={openAssign}><Plus className="h-4 w-4" /> Assign worker</Button> : undefined}
                  />
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="table-mobile w-full text-left text-sm">
                    <thead className="text-xs text-muted">
                      <tr>
                        <th className="px-4 py-3 font-medium">Worker</th>
                        <th className="px-4 py-3 font-medium">Role</th>
                        <th className="px-4 py-3 font-medium">Expected arrival</th>
                        {canWrite || canDiscipline ? <th className="px-4 py-3 text-right font-medium">Actions</th> : null}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {assignments.map((assignment) => (
                        <tr key={assignment.id}>
                          <td className="px-4 py-3">
                            <p className="font-medium text-ink">{assignment.member.firstName} {assignment.member.lastName}</p>
                            <p className="text-xs text-muted">{assignment.member.phone ?? ""}</p>
                          </td>
                          <td data-label="Role" className="px-4 py-3"><Badge tone="violet">{assignment.role}</Badge></td>
                          <td data-label="Expected arrival" className="px-4 py-3 text-muted">{assignment.expectedArrival ? formatDateTime(assignment.expectedArrival) : "Program start"}</td>
                          {canWrite || canDiscipline ? (
                            <td className="px-4 py-3">
                              <div className="flex flex-wrap items-center justify-end gap-2 max-md:justify-start">
                                {canDiscipline ? (
                                  <Button size="sm" variant="secondary" onClick={() => openDiscipline(assignment.member.id)}>
                                    <AlertTriangle className="h-4 w-4" /> Record issue
                                  </Button>
                                ) : null}
                                {canWrite ? (
                                  <button type="button" onClick={() => void removeAssignment(assignment)} className="icon-btn hover:text-danger" title="Remove assignment" aria-label="Remove assignment">
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                ) : null}
                              </div>
                            </td>
                          ) : null}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          ) : tab === "discipline" ? (
            <Card>
              <div className="flex flex-col gap-4 border-b border-line px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-ink">Discipline ledger</h2>
                  <p className="mt-1 text-xs text-muted">Outstanding fines for this program: {fines.currency} {totalFines.toLocaleString()}</p>
                </div>
                {canDiscipline ? (
                  <Button size="sm" onClick={() => openDiscipline()} disabled={assignments.length === 0}>
                    <Plus className="h-4 w-4" /> Record discipline
                  </Button>
                ) : null}
              </div>
              {disciplines.length === 0 && !loading ? (
                <div className="p-4">
                  <EmptyState
                    className="border-0 bg-transparent p-4 sm:p-6"
                    title="No discipline records"
                    description="Late arrivals and unexcused worker absences will appear here with their fine status."
                  />
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="table-mobile w-full text-left text-sm">
                    <thead className="text-xs text-muted">
                      <tr>
                        <th className="px-4 py-3 font-medium">Worker</th>
                        <th className="px-4 py-3 font-medium">Violation</th>
                        <th className="px-4 py-3 font-medium">Action</th>
                        <th className="px-4 py-3 font-medium">Fine</th>
                        <th className="px-4 py-3 font-medium">Reason</th>
                        <th className="px-4 py-3 font-medium">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {disciplines.map((discipline) => (
                        <tr key={discipline.id}>
                          <td className="px-4 py-3">
                            <p className="font-medium text-ink">{discipline.member.firstName} {discipline.member.lastName}</p>
                            <p className="text-xs text-muted">{formatDateOnly(discipline.program.date)}</p>
                          </td>
                          <td data-label="Violation" className="px-4 py-3"><Badge tone={discipline.violation === "late" ? "amber" : "red"}>{discipline.violation}</Badge></td>
                          <td data-label="Action" className="px-4 py-3 capitalize text-muted">{discipline.action}</td>
                          <td data-label="Fine" className="whitespace-nowrap px-4 py-3 text-ink">
                            {discipline.action === "fine" ? `${fines.currency} ${Number(discipline.amount).toLocaleString()}` : "—"}
                          </td>
                          <td data-label="Reason" className="max-w-xs px-4 py-3 text-xs text-muted">{discipline.reason}</td>
                          <td data-label="Status" className="px-4 py-3">
                            {canDiscipline ? (
                              <div className="w-32 max-sm:w-full">
                                <select
                                  value={discipline.status}
                                  disabled={statusBusyId === discipline.id}
                                  onChange={(event) => void updateStatus(discipline, event.target.value as DisciplineRow["status"])}
                                  className="input py-1 text-xs"
                                  aria-label="Discipline status"
                                >
                                  <option value="pending">Pending</option>
                                  <option value="paid">Paid</option>
                                  <option value="waived">Waived</option>
                                  <option value="appealed">Appealed</option>
                                </select>
                              </div>
                            ) : (
                              <Badge tone={STATUS_TONES[discipline.status]}>{discipline.status}</Badge>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          ) : (
            <Card>
              <div className="flex flex-col gap-3 border-b border-line px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-ink">Serving team</h2>
                  <p className="mt-1 text-xs text-muted">
                    People who check in with &ldquo;Serving today&rdquo; on the QR page. They are not members or visitors.
                  </p>
                </div>
                {canWrite ? (
                  <Button size="sm" onClick={openRoster}>
                    <Plus className="h-4 w-4" /> Add worker
                  </Button>
                ) : null}
              </div>
              {rosterLoading && roster.length === 0 ? (
                <p className="px-5 py-8 text-sm text-muted">Loading serving team…</p>
              ) : roster.length === 0 ? (
                <div className="p-4">
                  <EmptyState
                    className="border-0 bg-transparent p-4 sm:p-6"
                    title="No serving team yet"
                    description="Workers can add themselves on the QR check-in page by tapping “Serving today”, or you can add them here."
                    action={canWrite ? <Button onClick={openRoster}><Plus className="h-4 w-4" /> Add worker</Button> : undefined}
                  />
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="table-mobile w-full text-left text-sm">
                    <thead className="text-xs text-muted">
                      <tr>
                        <th className="px-4 py-3 font-medium">Worker</th>
                        <th className="px-4 py-3 font-medium">Role</th>
                        <th className="px-4 py-3 font-medium">Check-ins</th>
                        <th className="px-4 py-3 font-medium">Status</th>
                        {canWrite ? <th className="px-4 py-3 text-right font-medium">Actions</th> : null}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {roster.map((worker) => (
                        <tr key={worker.id}>
                          <td className="px-4 py-3">
                            <p className="font-medium text-ink">{worker.firstName} {worker.lastName ?? ""}</p>
                            <p className="text-xs text-muted">
                              {worker.phone ?? "No phone"}
                              {worker.campus ? ` · ${worker.campus.name}` : ""}
                            </p>
                          </td>
                          <td data-label="Role" className="px-4 py-3 text-muted">{worker.role || "—"}</td>
                          <td data-label="Check-ins" className="px-4 py-3 tabular-nums text-muted">{worker._count?.attendance ?? 0}</td>
                          <td data-label="Status" className="px-4 py-3">
                            <Badge tone={worker.active ? "green" : "slate"}>{worker.active ? "active" : "inactive"}</Badge>
                          </td>
                          {canWrite ? (
                            <td className="px-4 py-3">
                              <div className="flex justify-end max-md:justify-start">
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  loading={rosterBusyId === worker.id}
                                  onClick={() => void toggleServingWorker(worker)}
                                >
                                  {worker.active ? "Deactivate" : "Reactivate"}
                                </Button>
                              </div>
                            </td>
                          ) : null}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}
        </>
      )}

      <Modal open={assignOpen} onClose={() => setAssignOpen(false)} title="Assign a worker">
        <form onSubmit={createAssignment} className="space-y-6">
          {assignError ? <Alert tone="error">{assignError}</Alert> : null}
          {workers.length === 0 ? (
            <Alert tone="warning">No active members are marked as workers. Edit a member and tick &quot;Worker / volunteer&quot; first.</Alert>
          ) : null}
          <div>
            <label htmlFor="assign-worker" className="field-label">Worker *</label>
            <select id="assign-worker" required value={assignMemberId} onChange={(event) => setAssignMemberId(event.target.value)} className="input">
              <option value="">Choose a worker</option>
              {workers.map((worker) => <option key={worker.id} value={worker.id}>{worker.name}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="assign-role" className="field-label">Role *</label>
            <input id="assign-role" required value={assignRole} onChange={(event) => setAssignRole(event.target.value)} className="input" placeholder="Usher, Media, Choir…" />
          </div>
          <div className="flex flex-col-reverse gap-2 border-t border-line pt-6 sm:flex-row sm:justify-end">
            <Button type="button" variant="secondary" onClick={() => setAssignOpen(false)}>Cancel</Button>
            <Button type="submit" loading={assignSaving} disabled={!assignMemberId}>Assign worker</Button>
          </div>
        </form>
      </Modal>

      <Modal open={discOpen} onClose={() => setDiscOpen(false)} title="Record worker discipline">
        <form onSubmit={createDiscipline} className="space-y-6">
          {discError ? <Alert tone="error">{discError}</Alert> : null}
          <div>
            <label htmlFor="disc-member" className="field-label">Worker *</label>
            <select id="disc-member" required value={discMemberId} onChange={(event) => setDiscMemberId(event.target.value)} className="input">
              <option value="">Choose an assigned worker</option>
              {eligibleDiscMembers.map((worker) => <option key={worker.id} value={worker.id}>{worker.name}</option>)}
              {eligibleDiscMembers.length === 0 ? workers.map((worker) => <option key={worker.id} value={worker.id}>{worker.name}</option>) : null}
            </select>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="disc-violation" className="field-label">Violation *</label>
              <select id="disc-violation" value={violation} onChange={(event) => updateViolation(event.target.value as "late" | "absent")} className="input">
                <option value="late">Late</option>
                <option value="absent">Absent</option>
              </select>
            </div>
            <div>
              <label htmlFor="disc-action" className="field-label">Action *</label>
              <select id="disc-action" value={action} onChange={(event) => { const next = event.target.value as DisciplineRow["action"]; setAction(next); if (next === "fine") setAmount(violation === "late" ? fines.late : fines.absent); }} className="input">
                <option value="fine">Fine</option>
                <option value="warning">Warning</option>
                <option value="suspension">Suspension</option>
                <option value="none">None</option>
              </select>
            </div>
          </div>
          {action === "fine" ? (
            <div>
              <label htmlFor="disc-amount" className="field-label">Fine amount ({fines.currency}) *</label>
              <input id="disc-amount" type="number" min={0} required value={amount} onChange={(event) => setAmount(Number(event.target.value))} className="input" />
              <p className="mt-2 text-xs text-muted">Defaults from the policy setting: late {fines.currency} {fines.late.toLocaleString()}, absent {fines.currency} {fines.absent.toLocaleString()}.</p>
            </div>
          ) : null}
          <div>
            <label htmlFor="disc-reason" className="field-label">Reason *</label>
            <textarea id="disc-reason" required minLength={3} rows={3} value={reason} onChange={(event) => setReason(event.target.value)} className="input resize-y" placeholder="Explain the violation and any context…" />
          </div>
          <div className="flex flex-col-reverse gap-2 border-t border-line pt-6 sm:flex-row sm:justify-end">
            <Button type="button" variant="secondary" onClick={() => setDiscOpen(false)}>Cancel</Button>
            <Button type="submit" loading={discSaving} disabled={!discMemberId || !reason.trim()}>Record discipline</Button>
          </div>
        </form>
      </Modal>

      <Modal open={rosterOpen} onClose={() => setRosterOpen(false)} title="Add serving team member">
        <form onSubmit={createServingWorker} className="space-y-6">
          {rosterError ? <Alert tone="error">{rosterError}</Alert> : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="roster-first" className="field-label">First name *</label>
              <input
                id="roster-first"
                required
                value={rosterFirstName}
                onChange={(event) => setRosterFirstName(event.target.value)}
                className="input"
                placeholder="Ada"
              />
            </div>
            <div>
              <label htmlFor="roster-last" className="field-label">Last name</label>
              <input
                id="roster-last"
                value={rosterLastName}
                onChange={(event) => setRosterLastName(event.target.value)}
                className="input"
                placeholder="Okafor"
              />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="roster-phone" className="field-label">Phone number</label>
              <input
                id="roster-phone"
                type="tel"
                value={rosterPhone}
                onChange={(event) => setRosterPhone(event.target.value)}
                className="input"
                placeholder="+234 801 234 5678"
              />
            </div>
            <div>
              <label htmlFor="roster-role" className="field-label">Serving role</label>
              <input
                id="roster-role"
                value={rosterRole}
                onChange={(event) => setRosterRole(event.target.value)}
                className="input"
                placeholder="Usher, Media, Choir…"
              />
            </div>
          </div>
          <p className="rounded-xl bg-canvas px-4 py-3 text-xs leading-relaxed text-muted">
            Serving team entries are kept separate from Members and Visitors. Workers can pick their name — or enter their name and phone on first use — on the program QR check-in page.
          </p>
          <div className="flex flex-col-reverse gap-2 border-t border-line pt-6 sm:flex-row sm:justify-end">
            <Button type="button" variant="secondary" onClick={() => setRosterOpen(false)}>Cancel</Button>
            <Button type="submit" loading={rosterSaving} disabled={!rosterFirstName.trim()}>Add worker</Button>
          </div>
        </form>
      </Modal>
    </>
  );
}

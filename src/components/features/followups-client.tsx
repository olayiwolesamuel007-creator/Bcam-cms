"use client";
/* eslint-disable react-hooks/set-state-in-effect -- initial data fetch on mount intentionally sets loading state */

import { useCallback, useEffect, useState } from "react";
import {
  CalendarClock,
  CheckCircle2,
  Mail,
  Phone,
  RefreshCw,
  UserRound,
} from "lucide-react";
import { Alert, Badge, Button, Card, EmptyState, PageHeader } from "@/components/ui";
import { formatDateOnly, formatDateTime } from "@/lib/time";
import type { FollowUpRow } from "@/types/api";

interface Assignee {
  id: string;
  name: string | null;
  email: string;
  role: string;
}

interface Props {
  canWrite: boolean;
  currentUserId: string;
}

const REASON_LABELS: Record<FollowUpRow["reason"], string> = {
  absence: "Absence follow-up",
  visitor_welcome: "New visitor welcome",
  newcomer_no_return: "Newcomer — no return",
  worker_discipline: "Worker discipline",
  manual: "Manual follow-up",
};

const REASON_TONES: Record<FollowUpRow["reason"], "amber" | "sky" | "violet" | "red" | "slate"> = {
  absence: "amber",
  visitor_welcome: "sky",
  newcomer_no_return: "violet",
  worker_discipline: "red",
  manual: "slate",
};

const STATUS_TONES: Record<FollowUpRow["status"], "amber" | "sky" | "green" | "red" | "slate"> = {
  pending: "amber",
  contacted: "sky",
  resolved: "green",
  escalated: "red",
  closed: "slate",
};

const OPEN_STATUSES: Array<FollowUpRow["status"]> = ["pending", "contacted", "escalated"];

export function FollowupsClient({ canWrite, currentUserId }: Props) {
  const [items, setItems] = useState<FollowUpRow[]>([]);
  const [assignees, setAssignees] = useState<Assignee[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState("open");
  const [reasonFilter, setReasonFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const pageSize = 25;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const load = useCallback(
    async (targetPage: number) => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({ page: String(targetPage) });
        if (reasonFilter) params.set("reason", reasonFilter);
        if (statusFilter && statusFilter !== "open" && statusFilter !== "all") params.set("status", statusFilter);
        const response = await fetch(`/api/followups?${params.toString()}`);
        const data = (await response.json()) as {
          items?: FollowUpRow[];
          assignees?: Assignee[];
          total?: number;
          error?: string;
        };
        if (!response.ok) throw new Error(data.error ?? "Could not load follow-ups");
        let loaded = data.items ?? [];
        if (statusFilter === "open") loaded = loaded.filter((item) => OPEN_STATUSES.includes(item.status));
        if (statusFilter === "open" || statusFilter === "all") setItems(loaded);
        else setItems(loaded);
        setAssignees(data.assignees ?? []);
        setTotal(statusFilter === "open" ? loaded.length : data.total ?? 0);
        setPage(targetPage);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : "Could not load follow-ups");
      } finally {
        setLoading(false);
      }
    },
    [statusFilter, reasonFilter],
  );

  useEffect(() => {
    void load(1);
  }, [load]);

  function updateItem(updated: FollowUpRow) {
    setItems((current) => current.map((item) => (item.id === updated.id ? { ...item, ...updated } : item)));
  }

  return (
    <>
      <PageHeader
        title="Follow-up queue"
        description="Absent members after consecutive misses, new visitors, newcomers who have not returned, and worker discipline."
        actions={
          <Button variant="secondary" onClick={() => void load(page)} loading={loading}>
            <RefreshCw className="h-4 w-4" /> Refresh
          </Button>
        }
      />

      {notice ? <div className="mb-4"><Alert tone="success">{notice}</Alert></div> : null}
      {error ? <div className="mb-4"><Alert tone="error">{error}</Alert></div> : null}

      <Card className="mb-4 p-3.5 sm:mb-5 sm:p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="w-full sm:w-52">
            <label htmlFor="fu-status" className="field-label">Status</label>
            <select id="fu-status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="input">
              <option value="open">Open queue</option>
              <option value="all">All statuses</option>
              <option value="pending">Pending</option>
              <option value="contacted">Contacted</option>
              <option value="escalated">Escalated</option>
              <option value="resolved">Resolved</option>
              <option value="closed">Closed</option>
            </select>
          </div>
          <div className="w-full sm:w-64">
            <label htmlFor="fu-reason" className="field-label">Reason</label>
            <select id="fu-reason" value={reasonFilter} onChange={(event) => setReasonFilter(event.target.value)} className="input">
              <option value="">All reasons</option>
              <option value="absence">Absence</option>
              <option value="visitor_welcome">New visitor welcome</option>
              <option value="newcomer_no_return">Newcomer — no return</option>
              <option value="worker_discipline">Worker discipline</option>
              <option value="manual">Manual</option>
            </select>
          </div>
        </div>
      </Card>

      {loading && items.length === 0 ? (
        <Card className="p-8 text-center text-sm text-slate-500 sm:p-12">Loading follow-ups…</Card>
      ) : items.length === 0 ? (
        <EmptyState
          title="Nothing in the queue"
          description="New follow-ups appear automatically after the absence engine, visitor registration, or newcomer no-return jobs run."
        />
      ) : (
        <div className="space-y-4">
          {items.map((item) => (
            <FollowUpCard
              key={item.id}
              item={item}
              assignees={assignees}
              canWrite={canWrite}
              currentUserId={currentUserId}
              onSaved={(updated) => {
                updateItem(updated);
                setNotice("Follow-up updated.");
              }}
              onError={(message) => setError(message)}
            />
          ))}
        </div>
      )}

      {totalPages > 1 ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm text-slate-500">
          <span>Page {page} of {totalPages}</span>
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" disabled={page <= 1 || loading} onClick={() => void load(page - 1)}>Previous</Button>
            <Button variant="secondary" size="sm" disabled={page >= totalPages || loading} onClick={() => void load(page + 1)}>Next</Button>
          </div>
        </div>
      ) : null}
    </>
  );
}

function FollowUpCard({
  item,
  assignees,
  canWrite,
  currentUserId,
  onSaved,
  onError,
}: {
  item: FollowUpRow;
  assignees: Assignee[];
  canWrite: boolean;
  currentUserId: string;
  onSaved: (updated: FollowUpRow) => void;
  onError: (message: string) => void;
}) {
  const [status, setStatus] = useState<FollowUpRow["status"]>(item.status);
  const [assignedTo, setAssignedTo] = useState(item.assignedTo ?? "");
  const [notes, setNotes] = useState(item.notes ?? "");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const person = item.member ?? item.visitor;
  const fullName = person ? `${person.firstName} ${person.lastName ?? ""}`.trim() : "Unknown person";
  const isOpen = OPEN_STATUSES.includes(item.status);
  const assigneeName = (id: string | null) => {
    if (!id) return null;
    const found = assignees.find((user) => user.id === id);
    return found?.name ?? found?.email ?? null;
  };

  async function save() {
    setSaving(true);
    setSaved(false);
    onError("");
    try {
      const response = await fetch(`/api/followups/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status,
          assignedTo: assignedTo || null,
          notes: notes.trim() || null,
        }),
      });
      const data = (await response.json()) as Partial<FollowUpRow> & { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Could not save follow-up");
      onSaved({ ...item, ...data });
      setSaved(true);
    } catch (saveError) {
      onError(saveError instanceof Error ? saveError.message : "Could not save follow-up");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className={`p-4 sm:p-5 ${isOpen ? "" : "opacity-85"}`}>
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 flex-1 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={REASON_TONES[item.reason]}>{REASON_LABELS[item.reason]}</Badge>
            <Badge tone={STATUS_TONES[item.status]}>{item.status}</Badge>
            <span className="text-xs text-slate-400">Opened {formatDateTime(item.createdAt)}</span>
          </div>

          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900 sm:text-lg">
              <UserRound className="h-4 w-4 shrink-0 text-slate-400" /> <span className="min-w-0 break-words">{fullName}</span>
            </h2>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
              {person?.phone ? (
                <a href={`tel:${person.phone}`} className="inline-flex items-center gap-1 text-indigo-700 hover:underline">
                  <Phone className="h-3.5 w-3.5" /> {person.phone}
                </a>
              ) : null}
              {person?.email ? (
                <a href={`mailto:${person.email}`} className="inline-flex items-center gap-1 text-indigo-700 hover:underline">
                  <Mail className="h-3.5 w-3.5" /> {person.email}
                </a>
              ) : null}
              {!person?.phone && !person?.email ? <span className="text-xs text-slate-400">No contact details on record</span> : null}
            </div>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
              {item.sourceProgram ? (
                <span className="inline-flex items-center gap-1">
                  <CalendarClock className="h-3.5 w-3.5" /> {item.sourceProgram.name} · {formatDateOnly(item.sourceProgram.date)}
                </span>
              ) : null}
              {item.visitor ? (
                <span>Visitor visits: {item.visitor.visitCount}</span>
              ) : null}
              {item.reason === "absence" ? <span>Trigger: consecutive missed services</span> : null}
              {assigneeName(item.assignedTo) ? (
                <span className="inline-flex items-center gap-1"><CheckCircle2 className="h-3.5 w-3.5" /> Assigned to {assigneeName(item.assignedTo)}</span>
              ) : null}
              {item.resolvedAt ? <span>Resolved {formatDateTime(item.resolvedAt)}</span> : null}
            </div>
          </div>

          {item.notes ? (
            <div className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-sm text-slate-700">
              <span className="text-xs font-medium uppercase tracking-wide text-slate-400">Latest note</span>
              <p className="mt-0.5 whitespace-pre-line">{item.notes}</p>
            </div>
          ) : null}
        </div>

        {canWrite ? (
          <div className="w-full shrink-0 space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 sm:p-4 lg:w-80">
            <div>
              <label htmlFor={`status-${item.id}`} className="field-label !text-xs">Status</label>
              <select id={`status-${item.id}`} value={status} onChange={(event) => setStatus(event.target.value as FollowUpRow["status"])} className="input">
                <option value="pending">Pending</option>
                <option value="contacted">Contacted</option>
                <option value="escalated">Escalated</option>
                <option value="resolved">Resolved</option>
                <option value="closed">Closed</option>
              </select>
            </div>
            <div>
              <label htmlFor={`assignee-${item.id}`} className="field-label !text-xs">Assigned to</label>
              <select
                id={`assignee-${item.id}`}
                value={assignedTo}
                onChange={(event) => setAssignedTo(event.target.value === currentUserId && !assignees.some((a) => a.id === currentUserId) ? "" : event.target.value)}
                className="input"
              >
                <option value="">Unassigned</option>
                {assignees.map((assignee) => (
                  <option key={assignee.id} value={assignee.id}>
                    {assignee.name ?? assignee.email} ({assignee.role.replace(/_/g, " ")})
                  </option>
                ))}
                {currentUserId && !assignees.some((assignee) => assignee.id === currentUserId) ? (
                  <option value={currentUserId}>Me</option>
                ) : null}
              </select>
            </div>
            <div>
              <label htmlFor={`notes-${item.id}`} className="field-label !text-xs">Contact notes / outcome</label>
              <textarea
                id={`notes-${item.id}`}
                rows={3}
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                className="input resize-y"
                placeholder="e.g. Called, will return next Sunday…"
              />
            </div>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
              {saved ? <span className="text-xs font-medium text-emerald-700 sm:mr-auto">Saved</span> : null}
              <Button size="sm" loading={saving} onClick={() => void save()} className="max-sm:min-h-11 max-sm:w-full">Save update</Button>
            </div>
          </div>
        ) : null}
      </div>
    </Card>
  );
}

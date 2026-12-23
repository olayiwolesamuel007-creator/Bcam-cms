"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CalendarPlus,
  Mail,
  Phone,
  Plus,
  Search,
  UserCheck,
  UserPlus,
} from "lucide-react";
import { Alert, Badge, Button, Card, EmptyState, Modal, PageHeader, Pagination } from "@/components/ui";
import { formatDateTime } from "@/lib/time";
import type { VisitorRow } from "@/types/api";

interface Option {
  id: string;
  name: string;
}
interface ProgramOption extends Option {
  startTime: string;
}

interface Props {
  campuses: Option[];
  programs: ProgramOption[];
  canWrite: boolean;
  canConvert: boolean;
  defaultCampusId: string | null;
}

const STATUS_TONES: Record<VisitorRow["status"], "sky" | "amber" | "green" | "indigo" | "slate"> = {
  new: "sky",
  following_up: "amber",
  returning: "green",
  converted: "indigo",
  inactive: "slate",
};

const EMPTY_FORM = {
  firstName: "",
  lastName: "",
  phone: "",
  email: "",
  address: "",
  campusId: "",
  firstVisitProgramId: "",
};

/** Reads a JSON body without throwing on empty or non-JSON error responses. */
async function readJson<T>(response: Response): Promise<T | null> {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

function failureMessage<T extends { error?: string }>(data: T | null, status: number, fallback: string) {
  return data?.error ?? `${fallback} (HTTP ${status})`;
}

export function VisitorsClient({ campuses, programs, canWrite, canConvert, defaultCampusId }: Props) {
  const [items, setItems] = useState<VisitorRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState({ ...EMPTY_FORM, campusId: defaultCampusId ?? "" });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [visitFor, setVisitFor] = useState<VisitorRow | null>(null);
  const [visitProgramId, setVisitProgramId] = useState("");
  const [visitSaving, setVisitSaving] = useState(false);
  const [visitError, setVisitError] = useState<string | null>(null);

  const [convertingId, setConvertingId] = useState<string | null>(null);
  const pageSize = 25;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const load = useCallback(
    async (targetPage: number) => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({ page: String(targetPage) });
        if (query.trim()) params.set("query", query.trim());
        if (statusFilter) params.set("status", statusFilter);
        const response = await fetch(`/api/visitors?${params.toString()}`);
        const data = await readJson<{ items?: VisitorRow[]; total?: number; error?: string }>(response);
        if (!response.ok || !data) throw new Error(failureMessage(data, response.status, "Could not load visitors"));
        setItems(data.items ?? []);
        setTotal(data.total ?? 0);
        setPage(targetPage);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : "Could not load visitors");
      } finally {
        setLoading(false);
      }
    },
    [query, statusFilter],
  );

  useEffect(() => {
    const timer = setTimeout(() => void load(1), query ? 250 : 0);
    return () => clearTimeout(timer);
  }, [load, query]);

  function openCreate() {
    setForm({ ...EMPTY_FORM, campusId: defaultCampusId ?? "", firstVisitProgramId: programs[0]?.id ?? "" });
    setFormError(null);
    setFormOpen(true);
  }

  async function registerVisitor(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setFormError(null);
    try {
      const response = await fetch("/api/visitors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstName: form.firstName,
          lastName: form.lastName || null,
          phone: form.phone || null,
          email: form.email || null,
          address: form.address || null,
          campusId: form.campusId || null,
          firstVisitProgramId: form.firstVisitProgramId || null,
        }),
      });
      const data = await readJson<{ error?: string }>(response);
      if (!response.ok || !data) throw new Error(failureMessage(data, response.status, "Could not register visitor"));
      setFormOpen(false);
      setNotice("Visitor registered and added to the welcome follow-up queue.");
      await load(1);
    } catch (createError) {
      setFormError(createError instanceof Error ? createError.message : "Could not register visitor");
    } finally {
      setSaving(false);
    }
  }

  function openVisit(visitor: VisitorRow) {
    setVisitFor(visitor);
    setVisitProgramId(programs[0]?.id ?? "");
    setVisitError(null);
  }

  async function logVisit(event: React.FormEvent) {
    event.preventDefault();
    if (!visitFor) return;
    setVisitSaving(true);
    setVisitError(null);
    try {
      const response = await fetch(`/api/visitors/${visitFor.id}/visit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ programId: visitProgramId }),
      });
      const data = await readJson<{ error?: string; alreadyLogged?: boolean; visitCount?: number }>(response);
      if (!response.ok || !data) throw new Error(failureMessage(data, response.status, "Could not log visit"));
      setVisitFor(null);
      setNotice(
        data.alreadyLogged
          ? "That visit was already logged for this program."
          : `Return visit logged. Total visits: ${data.visitCount ?? ""}.`,
      );
      await load(page);
    } catch (visitLogError) {
      setVisitError(visitLogError instanceof Error ? visitLogError.message : "Could not log visit");
    } finally {
      setVisitSaving(false);
    }
  }

  async function convert(visitor: VisitorRow) {
    const name = `${visitor.firstName} ${visitor.lastName ?? ""}`.trim();
    if (!window.confirm(`Convert ${name} into a member? Their paired device (if any) will carry over.`)) return;
    setConvertingId(visitor.id);
    setError(null);
    try {
      const response = await fetch(`/api/visitors/${visitor.id}/convert`, { method: "POST" });
      const data = await readJson<{ error?: string; memberId?: string }>(response);
      if (!response.ok || !data) throw new Error(failureMessage(data, response.status, "Could not convert visitor"));
      setNotice(`${name} is now a member.`);
      await load(page);
    } catch (convertError) {
      setError(convertError instanceof Error ? convertError.message : "Could not convert visitor");
    } finally {
      setConvertingId(null);
    }
  }

  return (
    <>
      <PageHeader
        title="Visitors & newcomers"
        description="Track first-timers, return visits and conversion into membership."
        actions={
          canWrite ? (
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" /> Register visitor
            </Button>
          ) : undefined
        }
      />

      {notice ? <div className="mb-4"><Alert tone="success">{notice}</Alert></div> : null}
      {error ? <div className="mb-4"><Alert tone="error">{error}</Alert></div> : null}

      <Card>
        <div className="flex flex-col gap-3 border-b border-line p-4 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search visitor name, phone or email…" className="input pl-9" aria-label="Search visitors" />
          </div>
          <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="input sm:w-48" aria-label="Filter visitor status">
            <option value="">All statuses</option>
            <option value="new">New</option>
            <option value="following_up">Following up</option>
            <option value="returning">Returning</option>
            <option value="converted">Converted</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>

        {loading && items.length === 0 ? (
          <div className="px-4 py-12 text-sm text-muted">Loading visitors…</div>
        ) : items.length === 0 ? (
          <div className="p-4">
            <EmptyState
              className="border-0 bg-transparent p-4 sm:p-6"
              title="No visitors found"
              description={query || statusFilter ? "Try a different search or filter." : "Visitors appear here when they register at a check-in QR or are added by the follow-up team."}
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="table-mobile w-full text-left text-sm">
              <thead className="text-xs text-muted">
                <tr>
                  <th className="px-4 py-3 font-medium">Visitor</th>
                  <th className="px-4 py-3 font-medium">Contact</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Visits</th>
                  <th className="px-4 py-3 font-medium">First seen</th>
                  {canWrite || canConvert ? <th className="px-4 py-3 text-right font-medium">Actions</th> : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {items.map((visitor) => {
                  const isConverted = visitor.status === "converted";
                  return (
                    <tr key={visitor.id}>
                      <td className="px-4 py-3">
                        <p className="font-medium text-ink">{visitor.firstName} {visitor.lastName ?? ""}</p>
                        {visitor.campus ? <p className="whitespace-nowrap text-xs text-muted">{visitor.campus.name}</p> : null}
                        {visitor.convertedToMember ? (
                          <p className="mt-1 text-xs font-medium text-accent">Member: {visitor.convertedToMember.firstName} {visitor.convertedToMember.lastName}</p>
                        ) : null}
                      </td>
                      <td data-label="Contact" className="px-4 py-3">
                        {visitor.phone ? <p className="inline-flex items-center gap-2 break-all text-muted"><Phone className="h-4 w-4 shrink-0 text-faint" /> {visitor.phone}</p> : null}
                        {visitor.email ? <p className="inline-flex items-center gap-2 break-all text-xs text-muted"><Mail className="h-4 w-4 shrink-0 text-faint" /> {visitor.email}</p> : null}
                        {!visitor.phone && !visitor.email ? <span className="text-faint">—</span> : null}
                      </td>
                      <td data-label="Status" className="px-4 py-3"><Badge tone={STATUS_TONES[visitor.status]}>{visitor.status.replace(/_/g, " ")}</Badge></td>
                      <td data-label="Visits" className="px-4 py-3">
                        <p className="font-medium text-ink">{visitor.visitCount}</p>
                        <p className="whitespace-nowrap text-xs text-muted">{visitor._count?.followUps ?? 0} follow-up{visitor._count?.followUps === 1 ? "" : "s"}</p>
                      </td>
                      <td data-label="First seen" className="whitespace-nowrap px-4 py-3 text-xs text-muted">
                        {visitor.firstVisitProgram ? (
                          <>
                            <p className="font-medium text-ink">{visitor.firstVisitProgram.name}</p>
                            <p>{formatDateTime(visitor.createdAt)}</p>
                          </>
                        ) : (
                          <p>{formatDateTime(visitor.createdAt)}</p>
                        )}
                      </td>
                      {canWrite || canConvert ? (
                        <td className="px-4 py-3">
                          <div className="flex flex-nowrap justify-end gap-2 max-md:flex-wrap max-md:justify-start">
                            {canWrite && !isConverted && visitor.status !== "inactive" ? (
                              <Button size="sm" variant="secondary" onClick={() => openVisit(visitor)}>
                                <CalendarPlus className="h-4 w-4" /> Log visit
                              </Button>
                            ) : null}
                            {canConvert && !isConverted ? (
                              <Button size="sm" loading={convertingId === visitor.id} onClick={() => void convert(visitor)}>
                                <UserCheck className="h-4 w-4" /> Convert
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

        <Pagination
          page={page}
          totalPages={totalPages}
          total={total}
          itemLabel="visitor"
          loading={loading}
          onPage={(target) => void load(target)}
          className="border-t border-line"
        />
      </Card>

      <Modal open={formOpen} onClose={() => setFormOpen(false)} title="Register a visitor" wide>
        <form onSubmit={registerVisitor} className="space-y-6">
          {formError ? <Alert tone="error">{formError}</Alert> : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="visitor-first" className="field-label">First name *</label>
              <input id="visitor-first" required value={form.firstName} onChange={(event) => setForm({ ...form, firstName: event.target.value })} className="input" />
            </div>
            <div>
              <label htmlFor="visitor-last" className="field-label">Last name</label>
              <input id="visitor-last" value={form.lastName} onChange={(event) => setForm({ ...form, lastName: event.target.value })} className="input" />
            </div>
            <div>
              <label htmlFor="visitor-phone" className="field-label">Phone</label>
              <input id="visitor-phone" value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} className="input" placeholder="+234…" />
            </div>
            <div>
              <label htmlFor="visitor-email" className="field-label">Email</label>
              <input id="visitor-email" type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} className="input" />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="visitor-address" className="field-label">Address</label>
              <input id="visitor-address" value={form.address} onChange={(event) => setForm({ ...form, address: event.target.value })} className="input" />
            </div>
            <div>
              <label htmlFor="visitor-campus" className="field-label">Campus</label>
              <select id="visitor-campus" value={form.campusId} onChange={(event) => setForm({ ...form, campusId: event.target.value })} className="input">
                <option value="">No campus</option>
                {campuses.map((campus) => <option key={campus.id} value={campus.id}>{campus.name}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="visitor-program" className="field-label">First visit program</label>
              <select id="visitor-program" value={form.firstVisitProgramId} onChange={(event) => setForm({ ...form, firstVisitProgramId: event.target.value })} className="input">
                <option value="">Not linked to a program</option>
                {programs.map((program) => <option key={program.id} value={program.id}>{program.name} · {formatDateTime(program.startTime)}</option>)}
              </select>
            </div>
          </div>
          <p className="text-xs leading-relaxed text-muted">Provide a phone number or email. A welcome follow-up is created automatically within 48 hours.</p>
          <div className="flex flex-col-reverse gap-2 border-t border-line pt-6 sm:flex-row sm:justify-end">
            <Button type="button" variant="secondary" onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button type="submit" loading={saving}><UserPlus className="h-4 w-4" /> Register visitor</Button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(visitFor)} onClose={() => setVisitFor(null)} title="Log a return visit">
        {visitFor ? (
          <form onSubmit={logVisit} className="space-y-6">
            {visitError ? <Alert tone="error">{visitError}</Alert> : null}
            <p className="text-sm text-muted">
              Record that <strong className="font-medium text-ink">{visitFor.firstName} {visitFor.lastName ?? ""}</strong> attended another program.
            </p>
            <div>
              <label htmlFor="visit-program" className="field-label">Program *</label>
              <select id="visit-program" required value={visitProgramId} onChange={(event) => setVisitProgramId(event.target.value)} className="input">
                <option value="">Choose a program</option>
                {programs.map((program) => <option key={program.id} value={program.id}>{program.name} · {formatDateTime(program.startTime)}</option>)}
              </select>
            </div>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button type="button" variant="secondary" onClick={() => setVisitFor(null)}>Cancel</Button>
              <Button type="submit" loading={visitSaving} disabled={!visitProgramId}>Log visit</Button>
            </div>
          </form>
        ) : null}
      </Modal>
    </>
  );
}

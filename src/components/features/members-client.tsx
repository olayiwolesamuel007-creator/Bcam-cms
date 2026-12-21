"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Download,
  Link2,
  Pencil,
  Plus,
  Search,
  Upload,
  UserMinus,
  Users,
} from "lucide-react";
import { Alert, Badge, Button, Card, EmptyState, Modal, PageHeader } from "@/components/ui";
import { formatDateOnly } from "@/lib/time";
import type { MemberRow } from "@/types/api";

interface Option {
  id: string;
  name: string;
}

interface DepartmentOption extends Option {
  campusId: string;
}

interface Props {
  campuses: Option[];
  departments: DepartmentOption[];
  canWrite: boolean;
  canImport: boolean;
  canManageDevices: boolean;
  defaultCampusId: string | null;
  role: string;
}

interface MemberForm {
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
  dob: string;
  gender: string;
  joinDate: string;
  campusId: string;
  departmentId: string;
  status: MemberRow["status"];
  isWorker: boolean;
  source: string;
}

const EMPTY_FORM: MemberForm = {
  firstName: "",
  lastName: "",
  phone: "",
  email: "",
  dob: "",
  gender: "",
  joinDate: "",
  campusId: "",
  departmentId: "",
  status: "active",
  isWorker: false,
  source: "",
};

const STATUS_TONES: Record<MemberRow["status"], "green" | "slate" | "amber" | "sky" | "red"> = {
  active: "green",
  inactive: "slate",
  visitor: "sky",
  transferred: "amber",
  deceased: "red",
};

function toDateInput(value: string | null) {
  return value ? value.slice(0, 10) : "";
}

export function MembersClient({
  campuses,
  departments,
  canWrite,
  canImport,
  canManageDevices,
  defaultCampusId,
  role,
}: Props) {
  const [items, setItems] = useState<MemberRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<MemberForm>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [importOpen, setImportOpen] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const [pairing, setPairing] = useState<{ name: string; url: string } | null>(null);
  const [pairingBusyId, setPairingBusyId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const pageSize = 25;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const load = useCallback(
    async (targetPage: number) => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({ page: String(targetPage), pageSize: String(pageSize) });
        if (query.trim()) params.set("query", query.trim());
        if (statusFilter) params.set("status", statusFilter);
        const response = await fetch(`/api/members?${params.toString()}`);
        const data = (await response.json()) as { items?: MemberRow[]; total?: number; error?: string };
        if (!response.ok) throw new Error(data.error ?? "Could not load members");
        setItems(data.items ?? []);
        setTotal(data.total ?? 0);
        setPage(targetPage);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : "Could not load members");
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
    setEditingId(null);
    setForm({ ...EMPTY_FORM, campusId: defaultCampusId ?? "" });
    setFormError(null);
    setFormOpen(true);
  }

  function openEdit(member: MemberRow) {
    setEditingId(member.id);
    setForm({
      firstName: member.firstName,
      lastName: member.lastName,
      phone: member.phone ?? "",
      email: member.email ?? "",
      dob: toDateInput(member.dob),
      gender: member.gender ?? "",
      joinDate: toDateInput(member.joinDate),
      campusId: member.campusId ?? "",
      departmentId: member.departmentId ?? "",
      status: member.status,
      isWorker: member.isWorker,
      source: member.source ?? "",
    });
    setFormError(null);
    setFormOpen(true);
  }

  function updateField<K extends keyof MemberForm>(key: K, value: MemberForm[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function saveMember(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setFormError(null);
    try {
      const payload = {
        ...form,
        phone: form.phone.trim() || null,
        email: form.email.trim() || null,
        dob: form.dob || null,
        gender: form.gender.trim() || null,
        joinDate: form.joinDate || null,
        campusId: form.campusId || null,
        departmentId: form.departmentId || null,
        source: form.source.trim() || null,
      };
      const response = await fetch(editingId ? `/api/members/${editingId}` : "/api/members", {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await response.json()) as { error?: string; details?: unknown };
      if (!response.ok) throw new Error(data.error ?? "Could not save member");
      setFormOpen(false);
      setNotice(editingId ? "Member updated." : "Member added.");
      await load(editingId ? page : 1);
    } catch (saveError) {
      setFormError(saveError instanceof Error ? saveError.message : "Could not save member");
    } finally {
      setSaving(false);
    }
  }

  async function deactivate(member: MemberRow) {
    if (!window.confirm(`Deactivate ${member.firstName} ${member.lastName}? Attendance history is kept.`)) return;
    setError(null);
    try {
      const response = await fetch(`/api/members/${member.id}`, { method: "DELETE" });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Could not deactivate member");
      setNotice(`${member.firstName} ${member.lastName} was deactivated.`);
      await load(page);
    } catch (deactivateError) {
      setError(deactivateError instanceof Error ? deactivateError.message : "Could not deactivate member");
    }
  }

  async function createPairingLink(member: MemberRow) {
    setPairingBusyId(member.id);
    setError(null);
    setCopied(false);
    try {
      const response = await fetch(`/api/members/${member.id}/pairing-link`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      const data = (await response.json()) as { url?: string; error?: string };
      if (!response.ok || !data.url) throw new Error(data.error ?? "Could not create pairing link");
      setPairing({ name: `${member.firstName} ${member.lastName}`, url: data.url });
    } catch (pairError) {
      setError(pairError instanceof Error ? pairError.message : "Could not create pairing link");
    } finally {
      setPairingBusyId(null);
    }
  }

  async function copyPairingUrl() {
    if (!pairing) return;
    try {
      await navigator.clipboard.writeText(pairing.url);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  async function submitImport(event: React.FormEvent) {
    event.preventDefault();
    if (!importFile) {
      setImportError("Choose a CSV file first.");
      return;
    }
    setImporting(true);
    setImportError(null);
    setImportResult(null);
    try {
      const body = new FormData();
      body.append("file", importFile);
      if (defaultCampusId) body.append("campusId", defaultCampusId);
      const response = await fetch("/api/members/import", { method: "POST", body });
      const data = (await response.json()) as {
        created?: number;
        skipped?: number;
        totalRows?: number;
        errors?: Array<{ row: number; message: string }>;
        error?: string;
      };
      if (!response.ok) throw new Error(data.error ?? "Import failed");
      setImportResult(
        `Imported ${data.created ?? 0} of ${data.totalRows ?? 0} rows. Skipped ${data.skipped ?? 0} duplicates.` +
          (data.errors && data.errors.length > 0
            ? ` ${data.errors.length} row(s) had errors (first: row ${data.errors[0].row} — ${data.errors[0].message}).`
            : ""),
      );
      setImportFile(null);
      if (fileInput.current) fileInput.current.value = "";
      await load(1);
    } catch (uploadError) {
      setImportError(uploadError instanceof Error ? uploadError.message : "Import failed");
    } finally {
      setImporting(false);
    }
  }

  function downloadTemplate() {
    const csv =
      "firstName,lastName,phone,email,dob,gender,joinDate,isWorker,source\n" +
      "Ada,Okafor,+2348012345678,ada@example.org,1992-05-14,Female,2026-01-12,false,transfer\n";
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "members-import-template.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  const filteredDepartments = form.campusId
    ? departments.filter((department) => department.campusId === form.campusId)
    : departments;

  return (
    <>
      <PageHeader
        title="Members"
        description="Member directory, onboarding dates and device pairing for QR check-in."
        actions={
          <>
            {canImport ? (
              <Button variant="secondary" onClick={() => { setImportOpen(true); setImportError(null); setImportResult(null); }}>
                <Upload className="h-4 w-4" /> Import CSV
              </Button>
            ) : null}
            {canWrite ? (
              <Button onClick={openCreate}>
                <Plus className="h-4 w-4" /> Add member
              </Button>
            ) : null}
          </>
        }
      />

      {notice ? (
        <div className="mb-4">
          <Alert tone="success">{notice}</Alert>
        </div>
      ) : null}
      {error ? (
        <div className="mb-4">
          <Alert tone="error">{error}</Alert>
        </div>
      ) : null}

      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search name, phone or email…"
              className="input pl-9"
              aria-label="Search members"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            className="input sm:w-44"
            aria-label="Filter by status"
          >
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="transferred">Transferred</option>
            <option value="deceased">Deceased</option>
          </select>
        </div>

        {loading && items.length === 0 ? (
          <div className="px-4 py-12 text-center text-sm text-slate-500 sm:px-5">Loading members…</div>
        ) : items.length === 0 ? (
          <div className="p-4">
            <EmptyState
              title="No members found"
              description={query || statusFilter ? "Try a different search or filter." : "Add your first member or import a CSV to get started."}
              action={
                canWrite ? (
                  <Button onClick={openCreate}>
                    <Plus className="h-4 w-4" /> Add member
                  </Button>
                ) : undefined
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="table-mobile w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Member</th>
                  <th className="px-4 py-3 font-medium">Contact</th>
                  <th className="px-4 py-3 font-medium">Campus / Dept</th>
                  <th className="px-4 py-3 font-medium">Joined</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  {canWrite || canManageDevices ? <th className="px-4 py-3 text-right font-medium">Actions</th> : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((member) => (
                  <tr key={member.id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-xs font-semibold uppercase text-indigo-700">
                          {member.firstName.slice(0, 1)}
                          {member.lastName.slice(0, 1)}
                        </span>
                        <div>
                          <p className="font-medium text-slate-900">
                            {member.firstName} {member.lastName}
                          </p>
                          <p className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                            {member.isWorker ? <Badge tone="violet">Worker</Badge> : null}
                            {member.engagement ? <span>Engagement {Number(member.engagement.score).toFixed(0)}</span> : null}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td data-label="Contact" className="px-4 py-3">
                      <p className="break-words text-slate-700">{member.phone ?? "—"}</p>
                      <p className="break-words text-xs text-slate-500">{member.email ?? ""}</p>
                    </td>
                    <td data-label="Campus / Dept" className="px-4 py-3">
                      <p className="text-slate-700">{member.campus?.name ?? "—"}</p>
                      <p className="text-xs text-slate-500">{member.department?.name ?? ""}</p>
                    </td>
                    <td data-label="Joined" className="whitespace-nowrap px-4 py-3 text-slate-600">{formatDateOnly(member.joinDate)}</td>
                    <td data-label="Status" className="px-4 py-3">
                      <Badge tone={STATUS_TONES[member.status]}>{member.status}</Badge>
                    </td>
                    {canWrite || canManageDevices ? (
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1 max-md:justify-start">
                          {canWrite ? (
                            <button type="button" onClick={() => openEdit(member)} className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-indigo-700 sm:h-8 sm:w-8" title="Edit member" aria-label={`Edit ${member.firstName}`}>
                              <Pencil className="h-4 w-4" />
                            </button>
                          ) : null}
                          {canManageDevices && member.status === "active" ? (
                            <button
                              type="button"
                              onClick={() => void createPairingLink(member)}
                              disabled={pairingBusyId === member.id}
                              className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-indigo-700 disabled:opacity-40 sm:h-8 sm:w-8"
                              title="Create device pairing link"
                              aria-label={`Pair device for ${member.firstName}`}
                            >
                              <Link2 className="h-4 w-4" />
                            </button>
                          ) : null}
                          {canWrite && member.status === "active" ? (
                            <button
                              type="button"
                              onClick={() => void deactivate(member)}
                              className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-rose-600 sm:h-8 sm:w-8"
                              title="Deactivate member"
                              aria-label={`Deactivate ${member.firstName}`}
                            >
                              <UserMinus className="h-4 w-4" />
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

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-4 py-3 text-xs text-slate-500 sm:text-sm">
          <span>
            {total} member{total === 1 ? "" : "s"} · page {page} of {totalPages}
          </span>
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" disabled={page <= 1 || loading} onClick={() => void load(page - 1)}>
              Previous
            </Button>
            <Button variant="secondary" size="sm" disabled={page >= totalPages || loading} onClick={() => void load(page + 1)}>
              Next
            </Button>
          </div>
        </div>
      </Card>

      {role === "member" ? null : (
        <p className="mt-4 flex items-center gap-2 text-xs text-slate-400">
          <Users className="h-3.5 w-3.5" /> Deactivating a member keeps attendance history and closes nothing automatically.
        </p>
      )}

      <Modal open={formOpen} onClose={() => setFormOpen(false)} title={editingId ? "Edit member" : "Add member"} wide>
        <form onSubmit={saveMember} className="space-y-4">
          {formError ? <Alert tone="error">{formError}</Alert> : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="field-label" htmlFor="member-first-name">First name *</label>
              <input id="member-first-name" required value={form.firstName} onChange={(event) => updateField("firstName", event.target.value)} className="input" />
            </div>
            <div>
              <label className="field-label" htmlFor="member-last-name">Last name *</label>
              <input id="member-last-name" required value={form.lastName} onChange={(event) => updateField("lastName", event.target.value)} className="input" />
            </div>
            <div>
              <label className="field-label" htmlFor="member-phone">Phone</label>
              <input id="member-phone" value={form.phone} onChange={(event) => updateField("phone", event.target.value)} className="input" placeholder="+234…" />
            </div>
            <div>
              <label className="field-label" htmlFor="member-email">Email</label>
              <input id="member-email" type="email" value={form.email} onChange={(event) => updateField("email", event.target.value)} className="input" />
            </div>
            <div>
              <label className="field-label" htmlFor="member-dob">Date of birth</label>
              <input id="member-dob" type="date" value={form.dob} onChange={(event) => updateField("dob", event.target.value)} className="input" />
            </div>
            <div>
              <label className="field-label" htmlFor="member-gender">Gender</label>
              <input id="member-gender" value={form.gender} onChange={(event) => updateField("gender", event.target.value)} className="input" placeholder="Optional" />
            </div>
            <div>
              <label className="field-label" htmlFor="member-join-date">Join date</label>
              <input id="member-join-date" type="date" value={form.joinDate} onChange={(event) => updateField("joinDate", event.target.value)} className="input" />
              {!editingId ? <p className="mt-1 text-xs text-slate-400">Defaults to today. Onboarding grace is applied from this date.</p> : null}
            </div>
            <div>
              <label className="field-label" htmlFor="member-campus">Campus</label>
              <select id="member-campus" value={form.campusId} onChange={(event) => { updateField("campusId", event.target.value); updateField("departmentId", ""); }} className="input">
                <option value="">No campus</option>
                {campuses.map((campus) => (
                  <option key={campus.id} value={campus.id}>{campus.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="field-label" htmlFor="member-department">Department</label>
              <select id="member-department" value={form.departmentId} onChange={(event) => updateField("departmentId", event.target.value)} className="input">
                <option value="">No department</option>
                {filteredDepartments.map((department) => (
                  <option key={department.id} value={department.id}>{department.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="field-label" htmlFor="member-status">Status</label>
              <select id="member-status" value={form.status} onChange={(event) => updateField("status", event.target.value as MemberForm["status"])} className="input">
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="transferred">Transferred</option>
                <option value="deceased">Deceased</option>
              </select>
            </div>
            <div>
              <label className="field-label" htmlFor="member-source">Source</label>
              <input id="member-source" value={form.source} onChange={(event) => updateField("source", event.target.value)} className="input" placeholder="e.g. transfer, outreach" />
            </div>
            <label className="flex items-center gap-2 self-end rounded-lg border border-slate-200 px-3 py-2.5 text-sm text-slate-700">
              <input type="checkbox" checked={form.isWorker} onChange={(event) => updateField("isWorker", event.target.checked)} className="h-4 w-4 rounded border-slate-300 text-indigo-700" />
              Worker / volunteer
            </label>
          </div>
          <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
            <Button type="button" variant="secondary" onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button type="submit" loading={saving}>{editingId ? "Save changes" : "Add member"}</Button>
          </div>
        </form>
      </Modal>

      <Modal open={importOpen} onClose={() => setImportOpen(false)} title="Import members from CSV">
        <form onSubmit={submitImport} className="space-y-4">
          <p className="text-sm leading-relaxed text-slate-600">
            Upload a CSV with columns <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">firstName, lastName, phone, email, dob, gender, joinDate, isWorker, source</code>. Existing phone/email matches are skipped. New members receive the standard onboarding grace period.
          </p>
          <button type="button" onClick={downloadTemplate} className="inline-flex items-center gap-1.5 text-sm font-medium text-indigo-700 hover:underline">
            <Download className="h-4 w-4" /> Download CSV template
          </button>
          <div>
            <label className="field-label" htmlFor="csv-file">CSV file</label>
            <input
              ref={fileInput}
              id="csv-file"
              type="file"
              accept=".csv,text/csv"
              onChange={(event) => setImportFile(event.target.files?.[0] ?? null)}
              className="input file:mr-3 file:rounded-md file:border-0 file:bg-indigo-50 file:px-3 file:py-1 file:text-sm file:font-medium file:text-indigo-700"
            />
          </div>
          {importError ? <Alert tone="error">{importError}</Alert> : null}
          {importResult ? <Alert tone="success">{importResult}</Alert> : null}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="secondary" onClick={() => setImportOpen(false)}>Close</Button>
            <Button type="submit" loading={importing} disabled={!importFile}>
              <Upload className="h-4 w-4" /> Import members
            </Button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(pairing)} onClose={() => setPairing(null)} title="Device pairing link">
        {pairing ? (
          <div className="space-y-4">
            <Alert tone="info">
              Open this link on <strong>{pairing.name}&apos;s</strong> phone within 15 minutes. The link expires after one device is paired.
            </Alert>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input readOnly value={pairing.url} className="input min-w-0 flex-1 font-mono text-xs" onFocus={(event) => event.currentTarget.select()} aria-label="Pairing URL" />
              <Button type="button" variant="secondary" onClick={() => void copyPairingUrl()} className="shrink-0">{copied ? "Copied" : "Copy"}</Button>
            </div>
            <p className="text-xs leading-relaxed text-slate-500">
              For security, the member should open the link themselves and keep the browser on their phone. The pairing code is never shown in reports.
            </p>
          </div>
        ) : null}
      </Modal>
    </>
  );
}

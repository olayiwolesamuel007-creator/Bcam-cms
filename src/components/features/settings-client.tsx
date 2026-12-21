"use client";

import { useState } from "react";
import {
  BellRing,
  CalendarHeart,
  CheckCircle2,
  Clock,
  Gauge,
  QrCode,
  Save,
  UserPlus,
} from "lucide-react";
import { Alert, Button, Card, PageHeader } from "@/components/ui";
import type { AppSettings } from "@/lib/settings";

const CELEBRATION_LABELS: Record<string, string> = {
  birthday: "Birthdays",
  wedding_anniversary: "Wedding anniversaries",
  dedication: "Child dedications",
  baptism: "Baptisms",
  work_anniversary: "Work anniversaries",
};

const ALL_CELEBRATIONS = Object.keys(CELEBRATION_LABELS);

export function SettingsClient({
  initialSettings,
  canWrite,
}: {
  initialSettings: AppSettings;
  canWrite: boolean;
}) {
  const [settings, setSettings] = useState<AppSettings>(initialSettings);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function patch<K extends keyof AppSettings>(key: K, value: AppSettings[K]) {
    setSettings((current) => ({ ...current, [key]: value }));
    setNotice(null);
  }

  function toggleCelebration(type: string) {
    const list = settings.celebration_types.includes(type)
      ? settings.celebration_types.filter((item) => item !== type)
      : [...settings.celebration_types, type];
    patch("celebration_types", list);
  }

  const weightSum =
    settings.engagement_weights.attendance +
    settings.engagement_weights.recency +
    settings.engagement_weights.consistency +
    settings.engagement_weights.variety;

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      const data = (await response.json()) as AppSettings & { error?: string; details?: unknown };
      if (!response.ok) {
        const detail = Array.isArray(data.details)
          ? (data.details as Array<{ message?: string }>).map((item) => item.message).filter(Boolean).join("; ")
          : "";
        throw new Error(detail || data.error || "Could not save settings");
      }
      setSettings(data);
      setNotice("Settings saved. New rules apply to subsequent check-ins and scheduled jobs.");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save settings");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Settings"
        description="Policy thresholds, worker rules, check-in behavior and engagement weights. Changes are audited."
      />

      {notice ? <div className="mb-4"><Alert tone="success">{notice}</Alert></div> : null}
      {error ? <div className="mb-4"><Alert tone="error">{error}</Alert></div> : null}
      {!canWrite ? (
        <div className="mb-4"><Alert tone="info">You have read-only access to settings. Only administrators can make changes.</Alert></div>
      ) : null}

      <form onSubmit={save} className="space-y-6">
        <div className="grid gap-4 sm:gap-6 xl:grid-cols-2">
          <Card className="p-4 sm:p-5">
            <div className="mb-4 flex items-center gap-2">
              <BellRing className="h-4 w-4 text-indigo-600" />
              <h2 className="text-sm font-semibold text-slate-900">Absence & follow-up</h2>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="set-grace" className="field-label">Onboarding grace (days)</label>
                <input id="set-grace" type="number" min={0} max={365} disabled={!canWrite} value={settings.onboarding_grace_days} onChange={(event) => patch("onboarding_grace_days", Number(event.target.value))} className="input" />
                <p className="mt-1 text-xs text-slate-500">New members are exempt from absence follow-up for this many days after joining.</p>
              </div>
              <div>
                <label htmlFor="set-threshold" className="field-label">Consecutive misses before follow-up</label>
                <input id="set-threshold" type="number" min={1} max={12} disabled={!canWrite} value={settings.absence_threshold_sundays} onChange={(event) => patch("absence_threshold_sundays", Number(event.target.value))} className="input" />
                <p className="mt-1 text-xs text-slate-500">Default for program types marked for absence tracking. An excused absence resets the streak.</p>
              </div>
            </div>
          </Card>

          <Card className="p-4 sm:p-5">
            <div className="mb-4 flex items-center gap-2">
              <Clock className="h-4 w-4 text-indigo-600" />
              <h2 className="text-sm font-semibold text-slate-900">Workers & punctuality</h2>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="set-wgrace" className="field-label">Grace period (minutes)</label>
                <input id="set-wgrace" type="number" min={0} max={240} disabled={!canWrite} value={settings.worker_grace_minutes} onChange={(event) => patch("worker_grace_minutes", Number(event.target.value))} className="input" />
                <p className="mt-1 text-xs text-slate-500">Early is 10+ minutes before start. On time runs through this grace window.</p>
              </div>
              <div>
                <label htmlFor="set-cutoff" className="field-label">QR cutoff after start (minutes)</label>
                <input id="set-cutoff" type="number" min={0} max={480} disabled={!canWrite} value={settings.worker_qr_cutoff_minutes} onChange={(event) => patch("worker_qr_cutoff_minutes", Number(event.target.value))} className="input" />
                <p className="mt-1 text-xs text-slate-500">After cutoff, worker QR is blocked and only manual marking (flagged late) is allowed.</p>
              </div>
              <div>
                <label htmlFor="set-fine-late" className="field-label">Late fine</label>
                <input id="set-fine-late" type="number" min={0} disabled={!canWrite} value={settings.worker_fines.late} onChange={(event) => patch("worker_fines", { ...settings.worker_fines, late: Number(event.target.value) })} className="input" />
              </div>
              <div>
                <label htmlFor="set-fine-absent" className="field-label">Absent fine</label>
                <input id="set-fine-absent" type="number" min={0} disabled={!canWrite} value={settings.worker_fines.absent} onChange={(event) => patch("worker_fines", { ...settings.worker_fines, absent: Number(event.target.value) })} className="input" />
              </div>
              <div>
                <label htmlFor="set-currency" className="field-label">Currency code</label>
                <input id="set-currency" maxLength={3} disabled={!canWrite} value={settings.worker_fines.currency} onChange={(event) => patch("worker_fines", { ...settings.worker_fines, currency: event.target.value.toUpperCase() })} className="input" />
              </div>
            </div>
          </Card>

          <Card className="p-4 sm:p-5">
            <div className="mb-4 flex items-center gap-2">
              <QrCode className="h-4 w-4 text-indigo-600" />
              <h2 className="text-sm font-semibold text-slate-900">Check-in & WhatsApp</h2>
            </div>
            <div className="space-y-4">
              <label className="flex items-start gap-2 rounded-xl border border-slate-200 px-3.5 py-3 text-sm text-slate-700">
                <input type="checkbox" checked={settings.member_checkin_no_limit} disabled className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-700" />
                <span>
                  Members can check in at any time while QR is active
                  <span className="mt-0.5 block text-xs text-slate-500">Locked on by policy. Use the per-program QR toggle to close check-in.</span>
                </span>
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="set-rotation" className="field-label">QR rotation (seconds)</label>
                  <input id="set-rotation" type="number" min={0} disabled={!canWrite} value={settings.qr_rotation_seconds} onChange={(event) => patch("qr_rotation_seconds", Number(event.target.value))} className="input" />
                  <p className="mt-1 text-xs text-slate-500">0 keeps the static program QR. Rotating QR is not yet enabled by the scanner.</p>
                </div>
                <div>
                  <label htmlFor="set-wa-ref" className="field-label">WhatsApp API key reference</label>
                  <input id="set-wa-ref" disabled={!canWrite} value={settings.whatsapp_sender.api_key_ref} onChange={(event) => patch("whatsapp_sender", { ...settings.whatsapp_sender, api_key_ref: event.target.value })} className="input" />
                  <p className="mt-1 text-xs text-slate-500">Env reference only, e.g. env:WHATSAPP_API_KEY. Never paste the raw key here.</p>
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="set-wa-phone" className="field-label">WhatsApp sender number</label>
                  <input id="set-wa-phone" disabled={!canWrite} value={settings.whatsapp_sender.phone} onChange={(event) => patch("whatsapp_sender", { ...settings.whatsapp_sender, phone: event.target.value })} className="input" placeholder="+234…" />
                </div>
              </div>
            </div>
          </Card>

          <Card className="p-4 sm:p-5">
            <div className="mb-4 flex items-center gap-2">
              <UserPlus className="h-4 w-4 text-indigo-600" />
              <h2 className="text-sm font-semibold text-slate-900">Visitors & conversion</h2>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="set-conv-days" className="field-label">Conversion after (days)</label>
                <input id="set-conv-days" type="number" min={1} disabled={!canWrite} value={settings.conversion_after_days} onChange={(event) => patch("conversion_after_days", Number(event.target.value))} className="input" />
              </div>
              <div>
                <label htmlFor="set-conv-visits" className="field-label">Minimum visits before auto-conversion</label>
                <input id="set-conv-visits" type="number" min={0} disabled={!canWrite} value={settings.conversion_after_visits} onChange={(event) => patch("conversion_after_visits", Number(event.target.value))} className="input" />
                <p className="mt-1 text-xs text-slate-500">Set to 0 to rely on days only. Manual conversion is always available.</p>
              </div>
              <div>
                <label htmlFor="set-noreturn" className="field-label">No-return follow-up after (days)</label>
                <input id="set-noreturn" type="number" min={1} disabled={!canWrite} value={settings.newcomer_followup_no_return_days} onChange={(event) => patch("newcomer_followup_no_return_days", Number(event.target.value))} className="input" />
              </div>
              <label className="flex items-start gap-2 self-end rounded-xl border border-slate-200 px-3.5 py-3 text-sm text-slate-700">
                <input type="checkbox" checked={settings.auto_convert_visitors} disabled={!canWrite} onChange={(event) => patch("auto_convert_visitors", event.target.checked)} className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-700" />
                <span>
                  Auto-convert eligible visitors
                  <span className="mt-0.5 block text-xs text-slate-500">Off by default. Review the visitor list before enabling.</span>
                </span>
              </label>
            </div>
          </Card>

          <Card className="p-4 sm:p-5 xl:col-span-2">
            <div className="mb-4 flex items-center gap-2">
              <Gauge className="h-4 w-4 text-indigo-600" />
              <h2 className="text-sm font-semibold text-slate-900">Engagement weights</h2>
              <span className={`ml-auto text-xs font-medium ${Math.abs(weightSum - 1) < 0.001 ? "text-emerald-700" : "text-rose-600"}`}>
                Sum: {weightSum.toFixed(2)}
              </span>
            </div>
            <div className="grid gap-4 sm:grid-cols-4">
              {(
                [
                  ["attendance", "Attendance"],
                  ["recency", "Recency"],
                  ["consistency", "Consistency"],
                  ["variety", "Variety"],
                ] as const
              ).map(([key, label]) => (
                <div key={key}>
                  <label htmlFor={`set-weight-${key}`} className="field-label">{label}</label>
                  <input
                    id={`set-weight-${key}`}
                    type="number"
                    min={0}
                    max={1}
                    step={0.05}
                    disabled={!canWrite}
                    value={settings.engagement_weights[key]}
                    onChange={(event) => patch("engagement_weights", { ...settings.engagement_weights, [key]: Number(event.target.value) })}
                    className="input"
                  />
                </div>
              ))}
            </div>
            <p className="mt-2 text-xs text-slate-500">Weights must add up to 1.00. The nightly scoring job will use these weights on its next run.</p>

            <div className="mt-6 border-t border-slate-100 pt-5">
              <div className="mb-3 flex items-center gap-2">
                <CalendarHeart className="h-4 w-4 text-indigo-600" />
                <h2 className="text-sm font-semibold text-slate-900">Celebration types</h2>
              </div>
              <div className="flex flex-wrap gap-2">
                {ALL_CELEBRATIONS.map((type) => {
                  const checked = settings.celebration_types.includes(type);
                  return (
                    <label key={type} className={`inline-flex cursor-pointer items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm ${checked ? "border-indigo-200 bg-indigo-50 text-indigo-800" : "border-slate-200 bg-white text-slate-600"}`}>
                      <input type="checkbox" checked={checked} disabled={!canWrite} onChange={() => toggleCelebration(type)} className="h-4 w-4 rounded border-slate-300 text-indigo-700" />
                      {CELEBRATION_LABELS[type]}
                    </label>
                  );
                })}
              </div>
            </div>
          </Card>
        </div>

        {canWrite ? (
          <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-20 -mx-1 flex items-center gap-3 rounded-2xl border border-slate-200 bg-white/95 px-3 py-2.5 shadow-lg shadow-slate-900/5 backdrop-blur lg:static lg:mx-0 lg:justify-end lg:border-0 lg:bg-transparent lg:px-0 lg:py-0 lg:shadow-none">
            {notice ? <span className="inline-flex items-center gap-1.5 text-xs text-emerald-700 sm:text-sm"><CheckCircle2 className="h-4 w-4 shrink-0" /> Saved</span> : null}
            <Button type="submit" loading={saving} className="flex-1 lg:flex-none">
              <Save className="h-4 w-4" /> Save settings
            </Button>
          </div>
        ) : null}
      </form>
    </>
  );
}

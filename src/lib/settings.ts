import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";

export interface WorkerFines {
  late: number;
  absent: number;
  currency: string;
}

export interface WhatsAppSender {
  phone: string;
  api_key_ref: string;
}

export interface EngagementWeights {
  attendance: number;
  recency: number;
  consistency: number;
  variety: number;
}

export interface AppSettings {
  onboarding_grace_days: number;
  absence_threshold_sundays: number;
  worker_grace_minutes: number;
  worker_qr_cutoff_minutes: number;
  member_checkin_no_limit: boolean;
  conversion_after_days: number;
  conversion_after_visits: number;
  auto_convert_visitors: boolean;
  newcomer_followup_no_return_days: number;
  worker_fines: WorkerFines;
  whatsapp_sender: WhatsAppSender;
  qr_rotation_seconds: number;
  celebration_types: string[];
  engagement_weights: EngagementWeights;
}

export const SETTINGS_DEFAULTS: AppSettings = {
  onboarding_grace_days: 14,
  absence_threshold_sundays: 2,
  worker_grace_minutes: 10,
  worker_qr_cutoff_minutes: 20,
  member_checkin_no_limit: true,
  conversion_after_days: 30,
  conversion_after_visits: 3,
  auto_convert_visitors: process.env.AUTO_CONVERT_VISITORS === "true",
  newcomer_followup_no_return_days: 14,
  worker_fines: { late: 500, absent: 2000, currency: "NGN" },
  whatsapp_sender: { phone: "", api_key_ref: "env:WHATSAPP_API_KEY" },
  qr_rotation_seconds: 0,
  celebration_types: ["birthday", "wedding_anniversary", "dedication", "baptism"],
  engagement_weights: { attendance: 0.4, recency: 0.3, consistency: 0.2, variety: 0.1 },
};

export const SETTING_KEYS = Object.keys(SETTINGS_DEFAULTS) as Array<keyof AppSettings>;

const nonNegativeInt = z.coerce.number().int().min(0).max(100_000);
const positiveInt = z.coerce.number().int().min(1).max(100_000);

const finesSchema = z
  .object({
    late: nonNegativeInt,
    absent: nonNegativeInt,
    currency: z.string().trim().min(3).max(3).transform((v) => v.toUpperCase()),
  })
  .strict();

const senderSchema = z
  .object({
    phone: z.string().trim().max(32),
    api_key_ref: z.string().trim().min(1).max(200),
  })
  .strict();

const weightsSchema = z
  .object({
    attendance: z.coerce.number().min(0).max(1),
    recency: z.coerce.number().min(0).max(1),
    consistency: z.coerce.number().min(0).max(1),
    variety: z.coerce.number().min(0).max(1),
  })
  .strict()
  .refine(
    (w) => Math.abs(w.attendance + w.recency + w.consistency + w.variety - 1) < 0.001,
    { message: "Engagement weights must add up to 1.0" },
  );

export const settingsPatchSchema = z
  .object({
    onboarding_grace_days: nonNegativeInt,
    absence_threshold_sundays: positiveInt.max(12),
    worker_grace_minutes: nonNegativeInt,
    worker_qr_cutoff_minutes: nonNegativeInt,
    member_checkin_no_limit: z.boolean(),
    conversion_after_days: positiveInt,
    conversion_after_visits: nonNegativeInt,
    auto_convert_visitors: z.boolean(),
    newcomer_followup_no_return_days: positiveInt,
    worker_fines: finesSchema,
    whatsapp_sender: senderSchema,
    qr_rotation_seconds: nonNegativeInt,
    celebration_types: z.array(z.enum(["birthday", "wedding_anniversary", "dedication", "baptism", "work_anniversary"])),
    engagement_weights: weightsSchema,
  })
  .partial()
  .strict();

export function isSettingKey(value: string): value is keyof AppSettings {
  return (SETTING_KEYS as string[]).includes(value);
}

export async function getSettings(): Promise<AppSettings> {
  const rows = await prisma.setting.findMany();
  const merged: AppSettings = {
    ...SETTINGS_DEFAULTS,
    worker_fines: { ...SETTINGS_DEFAULTS.worker_fines },
    whatsapp_sender: { ...SETTINGS_DEFAULTS.whatsapp_sender },
    celebration_types: [...SETTINGS_DEFAULTS.celebration_types],
    engagement_weights: { ...SETTINGS_DEFAULTS.engagement_weights },
  };

  for (const row of rows) {
    if (isSettingKey(row.key)) {
      // Stored values are validated on write; defaults protect against new keys.
      (merged as unknown as Record<string, unknown>)[row.key] = row.value;
    }
  }

  return merged;
}

export async function updateSettings(
  patch: Partial<AppSettings>,
  updatedBy?: string | null,
): Promise<AppSettings> {
  await prisma.$transaction(
    Object.entries(patch).map(([key, value]) =>
      prisma.setting.upsert({
        where: { key },
        create: { key, value: value as Prisma.InputJsonValue, updatedBy: updatedBy ?? null },
        update: { value: value as Prisma.InputJsonValue, updatedBy: updatedBy ?? null },
      }),
    ),
  );
  return getSettings();
}

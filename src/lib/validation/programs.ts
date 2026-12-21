import { z } from "zod";

export const programTypeCreateSchema = z.object({
  name: z.string().trim().min(2).max(80),
  countsForAbsence: z.boolean().optional().default(false),
  absenceThreshold: z.coerce.number().int().min(1).max(12).optional().default(2),
  workerGraceMinutes: z.coerce.number().int().min(0).max(240).optional().default(10),
  workerQrCutoffMinutes: z.coerce.number().int().min(0).max(480).optional().default(20),
  isSpecial: z.boolean().optional().default(false),
}).refine((data) => data.workerQrCutoffMinutes >= data.workerGraceMinutes, {
  message: "QR cutoff must be at least the grace period",
  path: ["workerQrCutoffMinutes"],
});

export const programTypeUpdateSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  countsForAbsence: z.boolean().optional(),
  absenceThreshold: z.coerce.number().int().min(1).max(12).optional(),
  workerGraceMinutes: z.coerce.number().int().min(0).max(240).optional(),
  workerQrCutoffMinutes: z.coerce.number().int().min(0).max(480).optional(),
  isSpecial: z.boolean().optional(),
});

const isoDateTime = z.string().datetime({ offset: true, message: "Expected an ISO date-time" });

export const programCreateSchema = z.object({
  programTypeId: z.string().uuid(),
  campusId: z.string().uuid().nullable().optional(),
  name: z.string().trim().min(2).max(120),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD"),
  startTime: isoDateTime,
  endTime: isoDateTime.nullable().optional(),
  qrActive: z.boolean().optional().default(true),
  status: z.enum(["scheduled", "cancelled", "completed"]).optional().default("scheduled"),
}).refine((data) => !data.endTime || new Date(data.endTime) > new Date(data.startTime), {
  message: "End time must be after start time",
  path: ["endTime"],
});

export const programUpdateSchema = z.object({
  programTypeId: z.string().uuid().optional(),
  campusId: z.string().uuid().nullable().optional(),
  name: z.string().trim().min(2).max(120).optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD").optional(),
  startTime: isoDateTime.optional(),
  endTime: isoDateTime.nullable().optional(),
  qrActive: z.boolean().optional(),
  status: z.enum(["scheduled", "cancelled", "completed"]).optional(),
});

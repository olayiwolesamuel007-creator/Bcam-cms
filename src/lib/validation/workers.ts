import { z } from "zod";

const isoDateTime = z.string().datetime({ offset: true });

export const programAssignmentSchema = z.object({
  memberId: z.string().uuid(),
  programId: z.string().uuid(),
  role: z.string().trim().min(2).max(80),
  expectedArrival: isoDateTime.optional().nullable(),
});

export const disciplineCreateSchema = z.object({
  memberId: z.string().uuid(),
  programId: z.string().uuid(),
  violation: z.enum(["late", "absent"]),
  action: z.enum(["fine", "warning", "suspension", "none"]),
  reason: z.string().trim().min(3, "A reason is required").max(500),
  amount: z.coerce.number().min(0).max(10_000_000).optional(),
  status: z.enum(["pending", "paid", "waived", "appealed"]).optional(),
});

export const disciplineUpdateSchema = z.object({
  status: z.enum(["pending", "paid", "waived", "appealed"]).optional(),
  action: z.enum(["fine", "warning", "suspension", "none"]).optional(),
  reason: z.string().trim().min(3).max(500).optional(),
  amount: z.coerce.number().min(0).max(10_000_000).optional(),
});

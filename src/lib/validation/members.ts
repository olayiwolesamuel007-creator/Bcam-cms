import { z } from "zod";

const nullableTrimmed = (max: number) =>
  z.preprocess(
    (value) => (typeof value === "string" ? (value.trim() === "" ? null : value.trim()) : value),
    z.string().max(max).nullable().optional(),
  );

const optionalEmail = z.preprocess(
  (value) => (typeof value === "string" ? value.trim().toLowerCase() || null : value),
  z.string().email().max(254).nullable().optional(),
);

const optionalDateString = z.preprocess(
  (value) => (typeof value === "string" ? value.trim() || null : value),
  z.string().regex(/^\d{4}-\d{2}-\d{2}/, "Expected YYYY-MM-DD").nullable().optional(),
);

export const memberCreateSchema = z.object({
  firstName: z.string().trim().min(1).max(100),
  lastName: z.string().trim().min(1).max(100),
  phone: nullableTrimmed(32),
  email: optionalEmail,
  dob: optionalDateString,
  gender: nullableTrimmed(30),
  householdId: z.string().uuid().nullable().optional(),
  departmentId: z.string().uuid().nullable().optional(),
  campusId: z.string().uuid().nullable().optional(),
  joinDate: optionalDateString,
  status: z.enum(["active", "inactive", "transferred", "deceased"]).optional(),
  isWorker: z.boolean().optional(),
  source: nullableTrimmed(80),
  photoUrl: nullableTrimmed(500),
});

export const memberUpdateSchema = memberCreateSchema.partial();

export type MemberCreateInput = z.infer<typeof memberCreateSchema>;

export const memberImportRowSchema = z.object({
  firstname: z.string().trim().min(1),
  lastname: z.string().trim().min(1),
  phone: nullableTrimmed(32),
  email: optionalEmail,
  dob: optionalDateString,
  gender: nullableTrimmed(30),
  joindate: optionalDateString,
  isworker: z.preprocess((value) => {
    if (typeof value === "boolean") return value;
    if (typeof value === "string") return ["true", "yes", "1", "y"].includes(value.trim().toLowerCase());
    return false;
  }, z.boolean()),
  source: nullableTrimmed(80),
  address: nullableTrimmed(300),
});

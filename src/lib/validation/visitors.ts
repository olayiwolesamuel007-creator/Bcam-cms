import { z } from "zod";

const optionalContact = z.string().trim().max(100).optional().nullable();

export const visitorCreateSchema = z
  .object({
    firstName: z.string().trim().min(1).max(100),
    lastName: optionalContact,
    phone: z.string().trim().max(32).optional().nullable(),
    email: z.union([z.literal(""), z.string().trim().email().max(254)]).optional().nullable(),
    address: z.string().trim().max(300).optional().nullable(),
    campusId: z.string().uuid().nullable().optional(),
    invitedById: z.string().uuid().nullable().optional(),
    firstVisitProgramId: z.string().uuid().nullable().optional(),
  })
  .refine((data) => Boolean(data.phone?.trim() || data.email?.trim()), {
    message: "Provide a phone number or email address",
    path: ["phone"],
  });

export const visitorVisitSchema = z.object({
  programId: z.string().uuid(),
});

import { z } from "zod";
import { NextResponse, type NextRequest } from "next/server";
import { writeAuditLog } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { ApiError, emptyToNull, jsonError, normalizeEmail, normalizePhone } from "@/lib/errors";
import { notifyRoles } from "@/lib/notifications";
import { resolveCheckInProgram } from "@/lib/programs";
import { generateOpaqueToken, hashToken } from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z
  .object({
    programId: z.string().uuid().optional().nullable(),
    firstName: z.string().trim().min(1).max(100),
    lastName: z.string().trim().max(100).optional().nullable(),
    phone: z.string().trim().max(32).optional().nullable(),
    email: z.union([z.literal(""), z.string().trim().email().max(254)]).optional().nullable(),
    address: z.string().trim().max(300).optional().nullable(),
  })
  .refine((data) => Boolean(emptyToNull(data.phone) || emptyToNull(data.email)), {
    message: "Provide a phone number or email address",
    path: ["phone"],
  });

export async function POST(request: NextRequest) {
  try {
    const body = schema.parse(await request.json());
    const phone = normalizePhone(emptyToNull(body.phone));
    const emailRaw = emptyToNull(body.email);
    const email = emailRaw ? normalizeEmail(emailRaw) : null;

    const program = await resolveCheckInProgram(body.programId);
    if (!program) {
      throw new ApiError(400, "There is no active check-in program right now.", { code: "NO_ACTIVE_PROGRAM" });
    }

    const deviceToken = generateOpaqueToken(32);
    const tokenHash = hashToken(deviceToken);
    const now = new Date();

    const result = await prisma.$transaction(async (tx) => {
      const contactFilters = [
        ...(phone ? [{ phone }] : []),
        ...(email ? [{ email }] : []),
      ];

      if (contactFilters.length > 0) {
        const existingMember = await tx.member.findFirst({
          where: { OR: contactFilters },
          select: { id: true },
        });
        if (existingMember) {
          throw new ApiError(
            409,
            "You are already registered as a member. Please ask an usher to pair this device with your member record.",
            { code: "MEMBER_EXISTS" },
          );
        }
      }

      let visitor = contactFilters.length > 0
        ? await tx.visitor.findFirst({
            where: { OR: contactFilters },
            orderBy: { createdAt: "asc" },
          })
        : null;

      let welcomeFollowUpId: string | null = null;
      let isNewVisitor = false;
      let alreadyVisited = false;

      if (visitor) {
        if (visitor.convertedToMemberId || visitor.status === "converted") {
          throw new ApiError(
            409,
            "This visitor has already been converted to a member. Please ask an usher to pair this device.",
            { code: "VISITOR_CONVERTED" },
          );
        }
        const existingDevice = await tx.device.findFirst({
          where: { visitorId: visitor.id, revokedAt: null },
          select: { id: true },
        });
        if (existingDevice) {
          throw new ApiError(
            409,
            "This visitor is already registered on another device. Please use device recovery or contact the follow-up team.",
            { code: "DEVICE_ALREADY_BOUND" },
          );
        }

        const existingVisit = await tx.visitorVisit.findUnique({
          where: { visitorId_programId: { visitorId: visitor.id, programId: program.id } },
        });
        alreadyVisited = Boolean(existingVisit);

        if (!existingVisit) {
          await tx.visitorVisit.create({
            data: { visitorId: visitor.id, programId: program.id, visitDate: program.date },
          });
          visitor = await tx.visitor.update({
            where: { id: visitor.id },
            data: {
              firstName: body.firstName,
              lastName: emptyToNull(body.lastName) ?? visitor.lastName,
              phone: phone ?? visitor.phone,
              email: email ?? visitor.email,
              address: emptyToNull(body.address) ?? visitor.address,
              campusId: visitor.campusId ?? program.campusId,
              firstVisitProgramId: visitor.firstVisitProgramId ?? program.id,
              visitCount: { increment: 1 },
              status: visitor.status === "new" ? "following_up" : visitor.status,
            },
          });
        } else {
          visitor = await tx.visitor.update({
            where: { id: visitor.id },
            data: {
              firstName: body.firstName,
              lastName: emptyToNull(body.lastName) ?? visitor.lastName,
              phone: phone ?? visitor.phone,
              email: email ?? visitor.email,
              address: emptyToNull(body.address) ?? visitor.address,
              campusId: visitor.campusId ?? program.campusId,
              firstVisitProgramId: visitor.firstVisitProgramId ?? program.id,
            },
          });
        }

        const existingWelcome = await tx.followUp.findFirst({
          where: { visitorId: visitor.id, reason: "visitor_welcome" },
          select: { id: true },
        });
        if (!existingWelcome) {
          const followUp = await tx.followUp.create({
            data: {
              visitorId: visitor.id,
              reason: "visitor_welcome",
              sourceProgramId: program.id,
              dedupeKey: `visitor_welcome:${visitor.id}`,
            },
          });
          welcomeFollowUpId = followUp.id;
        }
      } else {
        isNewVisitor = true;
        visitor = await tx.visitor.create({
          data: {
            firstName: body.firstName,
            lastName: emptyToNull(body.lastName),
            phone,
            email,
            address: emptyToNull(body.address),
            campusId: program.campusId,
            firstVisitProgramId: program.id,
            visitCount: 1,
            status: "new",
          },
        });
        await tx.visitorVisit.create({
          data: { visitorId: visitor.id, programId: program.id, visitDate: program.date },
        });
        const followUp = await tx.followUp.create({
          data: {
            visitorId: visitor.id,
            reason: "visitor_welcome",
            sourceProgramId: program.id,
            dedupeKey: `visitor_welcome:${visitor.id}`,
          },
        });
        welcomeFollowUpId = followUp.id;
      }

      await tx.device.create({
        data: {
          tokenHash,
          visitorId: visitor.id,
          email,
          lastSeenAt: now,
        },
      });

      return {
        visitorId: visitor.id,
        name: [visitor.firstName, visitor.lastName].filter(Boolean).join(" "),
        visitCount: visitor.visitCount,
        visitorStatus: visitor.status,
        isNewVisitor,
        alreadyVisited,
        welcomeFollowUpId,
        campusId: visitor.campusId,
      };
    });

    if (result.welcomeFollowUpId) {
      await notifyRoles(
        ["followup_team", "admin"],
        {
          title: "New visitor registered",
          body: `${result.name} checked in for the first time at ${program.name}. Please follow up within 48 hours.`,
          idempotencyKey: `visitor_welcome:${result.visitorId}`,
          campusId: result.campusId,
        },
      );
    }

    await writeAuditLog({
      action: "visitor.qr_registration",
      entity: "Visitor",
      entityId: result.visitorId,
      meta: { programId: program.id, isNewVisitor: result.isNewVisitor, welcomeFollowUpId: result.welcomeFollowUpId },
    });

    return NextResponse.json(
      {
        ok: true,
        deviceToken,
        kind: "visitor",
        name: result.name,
        status: result.isNewVisitor ? "new" : "returning",
        visitCount: result.visitCount,
        alreadyCheckedIn: result.alreadyVisited,
        checkInTime: now.toISOString(),
        program: { id: program.id, name: program.name, startTime: program.startTime.toISOString() },
      },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

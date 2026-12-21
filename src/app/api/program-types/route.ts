import { NextResponse, type NextRequest } from "next/server";
import { writeAuditLog } from "@/lib/audit";
import { requireApiUser } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { jsonError } from "@/lib/errors";
import { getSettings } from "@/lib/settings";
import { programTypeCreateSchema } from "@/lib/validation/programs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireApiUser("programs:read");
    const items = await prisma.programType.findMany({
      orderBy: [{ isSpecial: "asc" }, { name: "asc" }],
    });
    return NextResponse.json({ items });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireApiUser("programs:write");
    const parsed = programTypeCreateSchema.parse(await request.json());
    const settings = await getSettings();

    const item = await prisma.programType.create({
      data: {
        name: parsed.name,
        countsForAbsence: parsed.countsForAbsence,
        absenceThreshold: parsed.countsForAbsence
          ? parsed.absenceThreshold
          : parsed.absenceThreshold || settings.absence_threshold_sundays,
        workerGraceMinutes:
          parsed.workerGraceMinutes === 10 && settings.worker_grace_minutes !== 10
            ? settings.worker_grace_minutes
            : parsed.workerGraceMinutes,
        workerQrCutoffMinutes:
          parsed.workerQrCutoffMinutes === 20 && settings.worker_qr_cutoff_minutes !== 20
            ? settings.worker_qr_cutoff_minutes
            : parsed.workerQrCutoffMinutes,
        isSpecial: parsed.isSpecial,
      },
    });

    await writeAuditLog({
      userId: user.id,
      action: "program_type.create",
      entity: "ProgramType",
      entityId: item.id,
      meta: { name: item.name, countsForAbsence: item.countsForAbsence },
    });

    return NextResponse.json(item, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}

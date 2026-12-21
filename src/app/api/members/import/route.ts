import Papa from "papaparse";
import { NextResponse, type NextRequest } from "next/server";
import { writeAuditLog } from "@/lib/audit";
import { requireApiUser } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { ApiError, jsonError, normalizeEmail, normalizePhone, parseDateOnly } from "@/lib/errors";
import { getSettings } from "@/lib/settings";
import { addDays, todayDateOnly } from "@/lib/time";
import { memberImportRowSchema } from "@/lib/validation/members";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_ROWS = 5000;

function normalizeHeader(header: string) {
  return header.trim().toLowerCase().replace(/[\s_-]/g, "");
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireApiUser("members:import");
    const contentType = request.headers.get("content-type") ?? "";
    let csvText = "";
    let campusId: string | null = null;
    let departmentId: string | null = null;

    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      const file = form.get("file");
      if (!(file instanceof File)) throw new ApiError(400, "Attach a CSV file in the 'file' field");
      if (file.size > 2 * 1024 * 1024) throw new ApiError(413, "CSV file must be 2 MB or smaller");
      csvText = await file.text();
      campusId = (form.get("campusId") as string) || user.campusId || null;
      departmentId = (form.get("departmentId") as string) || null;
    } else {
      const body = (await request.json()) as { csv?: string; campusId?: string; departmentId?: string };
      csvText = body.csv ?? "";
      campusId = body.campusId || user.campusId || null;
      departmentId = body.departmentId || null;
    }

    if (!csvText.trim()) throw new ApiError(400, "CSV content is empty");

    const parsed = Papa.parse<Record<string, unknown>>(csvText, {
      header: true,
      skipEmptyLines: "greedy",
      transformHeader: normalizeHeader,
    });

    if (parsed.data.length === 0) throw new ApiError(400, "CSV contains no data rows");
    if (parsed.data.length > MAX_ROWS) throw new ApiError(413, `CSV exceeds the ${MAX_ROWS} row limit`);

    const settings = await getSettings();
    const defaultJoinDate = todayDateOnly();
    let created = 0;
    let skipped = 0;
    const errors: Array<{ row: number; message: string }> = [];

    for (let index = 0; index < parsed.data.length; index += 1) {
      const rowNumber = index + 2; // header is row 1
      const result = memberImportRowSchema.safeParse(parsed.data[index]);
      if (!result.success) {
        errors.push({ row: rowNumber, message: result.error.issues.map((issue) => issue.message).join("; ") });
        continue;
      }

      const row = result.data;
      const phone = normalizePhone(row.phone);
      const email = row.email ? normalizeEmail(row.email) : null;

      let dob: Date | null = null;
      let joinDate: Date | null = null;
      try {
        dob = parseDateOnly(row.dob, "dob");
        joinDate = parseDateOnly(row.joindate, "joinDate") ?? defaultJoinDate;
      } catch (error) {
        errors.push({ row: rowNumber, message: error instanceof Error ? error.message : "Invalid date" });
        continue;
      }

      if (phone || email) {
        const duplicate = await prisma.member.findFirst({
          where: {
            OR: [...(phone ? [{ phone }] : []), ...(email ? [{ email }] : [])],
          },
          select: { id: true },
        });
        if (duplicate) {
          skipped += 1;
          continue;
        }
      }

      try {
        await prisma.member.create({
          data: {
            firstName: row.firstname,
            lastName: row.lastname,
            phone,
            email,
            dob,
            gender: row.gender,
            joinDate,
            onboardingGraceUntil: addDays(joinDate ?? defaultJoinDate, settings.onboarding_grace_days),
            status: "active",
            isWorker: row.isworker,
            source: row.source ?? "csv_import",
            campusId,
            departmentId,
          },
        });
        created += 1;
      } catch (error) {
        if ((error as { code?: string }).code === "P2002") {
          skipped += 1;
        } else {
          errors.push({ row: rowNumber, message: "Could not save row" });
        }
      }
    }

    await writeAuditLog({
      userId: user.id,
      action: "member.import",
      entity: "Member",
      meta: { created, skipped, errors: errors.length },
    });

    return NextResponse.json({
      created,
      skipped,
      errors,
      totalRows: parsed.data.length,
      parseWarnings: parsed.errors.slice(0, 10).map((item) => ({ row: item.row, message: item.message })),
    });
  } catch (error) {
    return jsonError(error);
  }
}

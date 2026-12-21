import QRCode from "qrcode";
import { NextResponse, type NextRequest } from "next/server";
import { requireApiUser } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { ApiError, jsonError } from "@/lib/errors";
import { getAppUrl } from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: NextRequest, context: RouteContext) {
  try {
    await requireApiUser("programs:read");
    const { id } = await context.params;
    const program = await prisma.program.findUnique({
      where: { id },
      select: { id: true, name: true, qrActive: true, status: true },
    });
    if (!program) throw new ApiError(404, "Program not found");

    const baseUrl = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") || getAppUrl() || request.nextUrl.origin;
    const checkInUrl = `${baseUrl}/checkin?program=${program.id}`;
    const dataUrl = await QRCode.toDataURL(checkInUrl, {
      width: 480,
      margin: 2,
      errorCorrectionLevel: "M",
    });

    return NextResponse.json({
      programId: program.id,
      programName: program.name,
      qrActive: program.qrActive,
      checkInUrl,
      dataUrl,
    });
  } catch (error) {
    return jsonError(error);
  }
}

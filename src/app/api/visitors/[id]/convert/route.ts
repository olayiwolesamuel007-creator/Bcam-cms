import { NextResponse, type NextRequest } from "next/server";
import { writeAuditLog } from "@/lib/audit";
import { requireApiUser } from "@/lib/authz";
import { ApiError, jsonError } from "@/lib/errors";
import { convertVisitorToMember } from "@/lib/visitors/convert";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(_request: NextRequest, context: RouteContext) {
  try {
    const user = await requireApiUser("visitors:convert");
    const { id } = await context.params;
    const result = await convertVisitorToMember(id);
    if (!result.member) throw new ApiError(404, "Linked member not found");

    if (!result.alreadyConverted) {
      await writeAuditLog({
        userId: user.id,
        action: "visitor.convert",
        entity: "Visitor",
        entityId: id,
        meta: { memberId: result.member.id },
      });
    }

    return NextResponse.json({
      memberId: result.member.id,
      member: result.member,
      alreadyConverted: result.alreadyConverted,
    });
  } catch (error) {
    return jsonError(error);
  }
}

import { z } from "zod";
import { NextResponse, type NextRequest } from "next/server";
import { writeAuditLog } from "@/lib/audit";
import { requireApiUser } from "@/lib/authz";
import { jsonError } from "@/lib/errors";
import { getSettings, settingsPatchSchema, updateSettings } from "@/lib/settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireApiUser("settings:read");
    const settings = await getSettings();
    return NextResponse.json(settings);
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const user = await requireApiUser("settings:write");
    const raw = await request.json();
    const patch = settingsPatchSchema.parse(raw);
    const settings = await updateSettings(patch, user.id);

    const changedKeys = Object.keys(patch as z.infer<typeof settingsPatchSchema>);
    await writeAuditLog({
      userId: user.id,
      action: "settings.update",
      entity: "Setting",
      meta: { keys: changedKeys },
    });

    return NextResponse.json(settings);
  } catch (error) {
    return jsonError(error);
  }
}

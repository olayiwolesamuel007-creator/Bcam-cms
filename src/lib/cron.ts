import type { Prisma } from "@prisma/client";
import type { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { ApiError } from "@/lib/errors";
import { safeCompare } from "@/lib/security";

/** Vercel Cron sends `Authorization: Bearer <CRON_SECRET>`; manual calls use the same header. */
export function assertCronAuth(request: NextRequest) {
  const expected = process.env.CRON_SECRET;
  if (!expected) throw new ApiError(500, "CRON_SECRET is not configured");
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token || !safeCompare(token, expected)) {
    throw new ApiError(401, "Invalid cron credentials");
  }
}

export async function runTrackedJob<T>(jobName: string, fn: () => Promise<T>): Promise<T> {
  const run = await prisma.jobRun.create({ data: { jobName, status: "running" } });
  try {
    const summary = await fn();
    await prisma.jobRun.update({
      where: { id: run.id },
      data: {
        status: "succeeded",
        finishedAt: new Date(),
        summary: JSON.parse(JSON.stringify(summary)) as Prisma.InputJsonValue,
      },
    });
    return summary;
  } catch (error) {
    await prisma.jobRun.update({
      where: { id: run.id },
      data: {
        status: "failed",
        finishedAt: new Date(),
        error: error instanceof Error ? error.message : String(error),
      },
    });
    throw error;
  }
}

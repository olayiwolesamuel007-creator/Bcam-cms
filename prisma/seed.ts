import bcrypt from "bcryptjs";
import type { Prisma } from "@prisma/client";
import { prisma } from "../src/lib/db";
import { SETTINGS_DEFAULTS } from "../src/lib/settings";

async function main() {
  const adminEmail = (process.env.SEED_ADMIN_EMAIL || "admin@example.org").trim().toLowerCase();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD;
  if (!adminPassword || adminPassword.length < 8) {
    throw new Error("Set SEED_ADMIN_PASSWORD to a password of at least 8 characters before running the seed.");
  }

  const campus = await prisma.campus.upsert({
    where: { name: "Main Campus" },
    update: {},
    create: { name: "Main Campus", timezone: process.env.CHURCH_TIMEZONE || "Africa/Lagos" },
  });

  for (const name of ["Ushering", "Media", "Follow-up", "Worship"]) {
    await prisma.department.upsert({
      where: { campusId_name: { campusId: campus.id, name } },
      update: {},
      create: { campusId: campus.id, name },
    });
  }

  const programTypes: Array<{
    name: string;
    countsForAbsence: boolean;
    absenceThreshold?: number;
    isSpecial?: boolean;
  }> = [
    { name: "Sunday Service", countsForAbsence: true, absenceThreshold: 2 },
    { name: "Midweek Service", countsForAbsence: false },
    { name: "Vigil", countsForAbsence: false },
    { name: "Special Event", countsForAbsence: false, isSpecial: true },
  ];

  const settings = await prisma.setting.findMany({ select: { key: true } });
  const existingKeys = new Set(settings.map((row) => row.key));
  const defaultSettings: Array<[string, unknown]> = [
    ["worker_grace_minutes", SETTINGS_DEFAULTS.worker_grace_minutes],
    ["worker_qr_cutoff_minutes", SETTINGS_DEFAULTS.worker_qr_cutoff_minutes],
  ];

  for (const type of programTypes) {
    const created = await prisma.programType.upsert({
      where: { name: type.name },
      update: {},
      create: {
        name: type.name,
        countsForAbsence: type.countsForAbsence,
        absenceThreshold: type.absenceThreshold ?? SETTINGS_DEFAULTS.absence_threshold_sundays,
        workerGraceMinutes: SETTINGS_DEFAULTS.worker_grace_minutes,
        workerQrCutoffMinutes: SETTINGS_DEFAULTS.worker_qr_cutoff_minutes,
        isSpecial: type.isSpecial ?? false,
      },
    });
    if (!existingKeys.has("worker_grace_minutes")) defaultSettings.push(["worker_grace_minutes", created.workerGraceMinutes]);
  }

  // Store every default once. Existing settings are never overwritten by re-seeding.
  for (const [key, value] of Object.entries(SETTINGS_DEFAULTS)) {
    if (existingKeys.has(key)) continue;
    await prisma.setting.upsert({
      where: { key },
      update: {},
      create: { key, value: value as Prisma.InputJsonValue },
    });
  }

  const passwordHash = await bcrypt.hash(adminPassword, 12);
  const admin = await prisma.user.upsert({
    where: { email: adminEmail },
    update: { name: process.env.SEED_ADMIN_NAME || "Church Admin", role: "admin", campusId: campus.id, active: true, passwordHash },
    create: {
      email: adminEmail,
      name: process.env.SEED_ADMIN_NAME || "Church Admin",
      role: "admin",
      campusId: campus.id,
      passwordHash,
    },
  });

  console.log(`Seed complete. Campus: ${campus.name}. Admin: ${admin.email}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

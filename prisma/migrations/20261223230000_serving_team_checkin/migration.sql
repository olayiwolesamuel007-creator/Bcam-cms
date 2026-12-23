-- CreateTable
CREATE TABLE "ServingWorker" (
    "id" TEXT NOT NULL,
    "firstName" TEXT NOT NULL,
    "lastName" TEXT,
    "phone" TEXT,
    "role" TEXT,
    "campusId" TEXT,
    "departmentId" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ServingWorker_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ServingAttendance" (
    "id" TEXT NOT NULL,
    "workerId" TEXT NOT NULL,
    "programId" TEXT NOT NULL,
    "checkInTime" TIMESTAMP(3),
    "method" "AttendanceMethod" NOT NULL DEFAULT 'qr_self',
    "status" "AttendanceStatus" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ServingAttendance_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ServingWorker_phone_key" ON "ServingWorker"("phone");

-- CreateIndex
CREATE INDEX "ServingWorker_active_firstName_idx" ON "ServingWorker"("active", "firstName");

-- CreateIndex
CREATE INDEX "ServingWorker_campusId_idx" ON "ServingWorker"("campusId");

-- CreateIndex
CREATE INDEX "ServingWorker_departmentId_idx" ON "ServingWorker"("departmentId");

-- CreateIndex
CREATE INDEX "ServingAttendance_programId_status_idx" ON "ServingAttendance"("programId", "status");

-- CreateIndex
CREATE INDEX "ServingAttendance_workerId_createdAt_idx" ON "ServingAttendance"("workerId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ServingAttendance_workerId_programId_key" ON "ServingAttendance"("workerId", "programId");

-- AddForeignKey
ALTER TABLE "ServingWorker" ADD CONSTRAINT "ServingWorker_campusId_fkey" FOREIGN KEY ("campusId") REFERENCES "Campus"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ServingWorker" ADD CONSTRAINT "ServingWorker_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ServingAttendance" ADD CONSTRAINT "ServingAttendance_workerId_fkey" FOREIGN KEY ("workerId") REFERENCES "ServingWorker"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ServingAttendance" ADD CONSTRAINT "ServingAttendance_programId_fkey" FOREIGN KEY ("programId") REFERENCES "Program"("id") ON DELETE CASCADE ON UPDATE CASCADE;

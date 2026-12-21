export interface MemberRow {
  id: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  email: string | null;
  dob: string | null;
  gender: string | null;
  joinDate: string | null;
  status: "active" | "inactive" | "visitor" | "transferred" | "deceased";
  isWorker: boolean;
  source: string | null;
  campusId: string | null;
  departmentId: string | null;
  campus: { id: string; name: string } | null;
  department: { id: string; name: string } | null;
  engagement?: { score: string | number; computedAt: string } | null;
}

export interface ProgramTypeRow {
  id: string;
  name: string;
  countsForAbsence: boolean;
  absenceThreshold: number;
  workerGraceMinutes: number;
  workerQrCutoffMinutes: number;
  isSpecial: boolean;
}

export interface ProgramRow {
  id: string;
  name: string;
  date: string;
  startTime: string;
  endTime: string | null;
  qrActive: boolean;
  status: "scheduled" | "cancelled" | "completed";
  campusId: string | null;
  programTypeId: string;
  programType: ProgramTypeRow;
  campus: { id: string; name: string } | null;
  _count?: { attendance: number; assignments: number; visits: number };
}

export interface FollowUpRow {
  id: string;
  memberId: string | null;
  visitorId: string | null;
  reason: "absence" | "visitor_welcome" | "newcomer_no_return" | "worker_discipline" | "manual";
  sourceProgramId: string | null;
  assignedTo: string | null;
  status: "pending" | "contacted" | "resolved" | "escalated" | "closed";
  notes: string | null;
  createdAt: string;
  resolvedAt: string | null;
  member: { id: string; firstName: string; lastName: string; phone: string | null; email: string | null; campus: { id: string; name: string } | null; department: { id: string; name: string } | null } | null;
  visitor: { id: string; firstName: string; lastName: string | null; phone: string | null; email: string | null; status: string; visitCount: number; campus: { id: string; name: string } | null } | null;
  sourceProgram: { id: string; name: string; date: string; startTime: string } | null;
}

export interface VisitorRow {
  id: string;
  firstName: string;
  lastName: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  status: "new" | "following_up" | "returning" | "converted" | "inactive";
  visitCount: number;
  createdAt: string;
  campus: { id: string; name: string } | null;
  firstVisitProgram: { id: string; name: string; date: string } | null;
  convertedToMember: { id: string; firstName: string; lastName: string } | null;
  _count?: { visits: number; followUps: number };
}

import type { Member, Prisma, UserRole } from "@prisma/client";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { ApiError } from "@/lib/errors";

export type Permission =
  | "members:read"
  | "members:write"
  | "members:import"
  | "programs:read"
  | "programs:write"
  | "attendance:read"
  | "attendance:manual"
  | "attendance:excuse"
  | "followups:read"
  | "followups:write"
  | "visitors:read"
  | "visitors:write"
  | "visitors:convert"
  | "workers:read"
  | "workers:write"
  | "workers:discipline"
  | "reports:read"
  | "celebrations:read"
  | "settings:read"
  | "settings:write"
  | "devices:write"
  | "audit:read"
  | "users:write";

const ALL_PERMISSIONS: Permission[] = [
  "members:read",
  "members:write",
  "members:import",
  "programs:read",
  "programs:write",
  "attendance:read",
  "attendance:manual",
  "attendance:excuse",
  "followups:read",
  "followups:write",
  "visitors:read",
  "visitors:write",
  "visitors:convert",
  "workers:read",
  "workers:write",
  "workers:discipline",
  "reports:read",
  "celebrations:read",
  "settings:read",
  "settings:write",
  "devices:write",
  "audit:read",
  "users:write",
];

export const ROLE_PERMISSIONS: Record<UserRole, Permission[]> = {
  admin: ALL_PERMISSIONS,
  pastor: [
    "members:read",
    "programs:read",
    "attendance:read",
    "followups:read",
    "visitors:read",
    "workers:read",
    "reports:read",
    "celebrations:read",
    "settings:read",
    "audit:read",
  ],
  dept_head: [
    "members:read",
    "programs:read",
    "attendance:read",
    "followups:read",
    "followups:write",
    "visitors:read",
    "reports:read",
  ],
  usher: [
    "members:read",
    "programs:read",
    "attendance:read",
    "attendance:manual",
    "visitors:read",
    "visitors:write",
  ],
  followup_team: [
    "members:read",
    "programs:read",
    "attendance:read",
    "followups:read",
    "followups:write",
    "visitors:read",
    "visitors:write",
    "celebrations:read",
  ],
  worker_coordinator: [
    "members:read",
    "programs:read",
    "attendance:read",
    "workers:read",
    "workers:write",
    "workers:discipline",
    "reports:read",
  ],
  member: [],
};

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  campusId: string | null;
  departmentId: string | null;
  memberId: string | null;
}

export function can(role: UserRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

export function canAny(role: UserRole, permissions: Permission[]): boolean {
  return permissions.some((permission) => can(role, permission));
}

export async function getCurrentUser(): Promise<SessionUser | null> {
  const session = await auth();
  if (!session?.user?.id || !session.user.role) return null;
  return {
    id: session.user.id,
    email: session.user.email ?? "",
    name: session.user.name ?? session.user.email ?? "User",
    role: session.user.role,
    campusId: session.user.campusId ?? null,
    departmentId: session.user.departmentId ?? null,
    memberId: session.user.memberId ?? null,
  };
}

export async function requireApiUser(permission?: Permission): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) throw new ApiError(401, "Authentication required");
  if (permission && !can(user.role, permission)) {
    throw new ApiError(403, "You do not have permission to perform this action");
  }
  return user;
}

export async function requirePageUser(permission?: Permission): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role === "member") redirect("/checkin");
  if (permission && !can(user.role, permission)) redirect("/dashboard?denied=1");
  return user;
}

/**
 * Data scope for member records. Admins and pastors see everything.
 * Other staff are limited to their assigned campus; dept heads are also
 * limited to their department; members only see their own linked record.
 */
export function memberWhereForUser(user: SessionUser): Prisma.MemberWhereInput {
  const where: Prisma.MemberWhereInput = {};
  if (user.role === "admin" || user.role === "pastor") return where;

  if (user.role === "member") {
    where.id = user.memberId ?? "__no_member_linked__";
    return where;
  }

  if (user.campusId) where.campusId = user.campusId;
  if (user.role === "dept_head") {
    where.departmentId = user.departmentId ?? "__no_department_assigned__";
  }
  return where;
}

export function assertMemberInScope(user: SessionUser, member: Pick<Member, "id" | "campusId" | "departmentId">) {
  if (user.role === "admin" || user.role === "pastor") return;
  if (user.role === "member" && user.memberId !== member.id) {
    throw new ApiError(403, "You can only access your own member record");
  }
  if (user.campusId && member.campusId !== user.campusId) {
    throw new ApiError(403, "Member is outside your campus scope");
  }
  if (user.role === "dept_head" && (!user.departmentId || member.departmentId !== user.departmentId)) {
    throw new ApiError(403, "Member is outside your department scope");
  }
}

export function isScopedRole(role: UserRole) {
  return role !== "admin" && role !== "pastor";
}

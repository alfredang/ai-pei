/**
 * Back-office (staff) session. Students and Teachers who are not also staff
 * get null here, so every `isAdminRequest()` / `getAdminSession()` guard keeps
 * them out of /admin and the admin APIs.
 *
 * `role` is the active staff view (from the role switcher); access checks
 * should use `roles` via src/lib/roles.ts.
 */
import { getCurrentUser } from "@/lib/session";
import { redirect } from "next/navigation";
import { canAccessAdminRoute, hasAnyRole, isStaff, STAFF_ORDER, STAFF_ROLES, type Role } from "@/lib/roles";

export type AdminRole = "developer" | "marketing" | "principal" | "admin";

export async function getAdminSession(): Promise<{
  role: AdminRole;
  roles: Role[];
  email: string;
  name: string;
  id: string;
  photoUrl: string | null;
} | null> {
  const user = await getCurrentUser();
  if (!user || !isStaff(user.roles)) return null;
  const active =
    user.activeRole && STAFF_ROLES.includes(user.activeRole)
      ? (user.activeRole as AdminRole)
      : (STAFF_ORDER.find((r) => user.roles.includes(r)) as AdminRole);
  return { role: active, roles: user.roles, email: user.email, name: user.name, id: String(user.id), photoUrl: user.photoUrl };
}

export function canAccessRoute(roles: readonly Role[], pathname: string): boolean {
  return canAccessAdminRoute(roles, pathname);
}

/**
 * Guard for admin pages and server actions (actions are callable directly, so
 * each one must check again). Redirects when the user lacks every listed role.
 */
export async function requireStaff(roles: readonly Role[]) {
  const session = await getAdminSession();
  if (!session) redirect("/adminlogin");
  if (!hasAnyRole(session.roles, roles)) redirect("/admin");
  return session;
}

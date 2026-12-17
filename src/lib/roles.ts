/**
 * The one place that decides role membership and what each role may open.
 * Every screen, API route and sign-in path asks this module — never an ad-hoc
 * `roles.includes(...)` elsewhere.
 *
 * A user can hold several roles (e.g. a Teacher who is also a Developer). The
 * "active role" is the view they picked in the role switcher; it selects the
 * menu and the landing page, but access checks use every role they hold.
 */

export const ROLES = ["student", "teacher", "developer", "marketing", "admin", "principal"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  student: "Student",
  teacher: "Teacher",
  developer: "Developer",
  marketing: "Marketing",
  admin: "Admin",
  principal: "Principal",
};

/** Roles that use the student/teacher LMS portal at /lms. */
export const PORTAL_ROLES: readonly Role[] = ["student", "teacher"];
/** Roles that use the staff back office at /admin. */
export const STAFF_ROLES: readonly Role[] = ["developer", "marketing", "principal", "admin"];
/** Highest first: the default view when no (valid) view was picked. */
export const STAFF_ORDER: readonly Role[] = ["admin", "principal", "developer", "marketing"];

export const ACTIVE_ROLE_COOKIE = "ti_active_role";

export function isRole(v: unknown): v is Role {
  return typeof v === "string" && (ROLES as readonly string[]).includes(v);
}

/** Clean a raw DB/form value into a de-duplicated, ordered role list. */
export function normaliseRoles(raw: unknown): Role[] {
  const arr = Array.isArray(raw) ? raw : [];
  return ROLES.filter((r) => arr.includes(r));
}

export function hasRole(roles: readonly Role[], role: Role): boolean {
  return roles.includes(role);
}

export function hasAnyRole(roles: readonly Role[], wanted: readonly Role[]): boolean {
  return wanted.some((r) => roles.includes(r));
}

export function isStaff(roles: readonly Role[]): boolean {
  return hasAnyRole(roles, STAFF_ROLES);
}

/** Admins and the Principal can open the portal too (to inspect any class). */
export function canUsePortal(roles: readonly Role[]): boolean {
  return hasAnyRole(roles, [...PORTAL_ROLES, "admin", "principal"]);
}

/** Sees every class in the portal, with the teacher's tools (admin, principal). */
export function overseesAllClasses(roles: readonly Role[]): boolean {
  return hasAnyRole(roles, ["admin", "principal"]);
}

/**
 * Pick the view to show: the cookie's choice if the user really holds that
 * role, otherwise the highest staff role, otherwise teacher, otherwise student.
 */
export function resolveActiveRole(roles: readonly Role[], wanted?: string | null): Role | null {
  if (wanted && isRole(wanted) && roles.includes(wanted)) return wanted;
  const order: Role[] = [...STAFF_ORDER, "teacher", "student"];
  return order.find((r) => roles.includes(r)) ?? null;
}

/** Where each view lands after sign-in or a role switch. */
export function landingPath(role: Role | null): string {
  switch (role) {
    case "student":
    case "teacher":
      return "/lms";
    case "developer":
      return "/admin/courses";
    case "principal":
    case "marketing":
    case "admin":
      return "/admin";
    default:
      return "/studentlogin";
  }
}

/**
 * Back-office route access, by the roles the user holds.
 * - admin: everything.
 * - admin: everything, and the only role for the website (pages, categories,
 *   tags, menus, media library), Settings, testimonials and URL redirects.
 * - developer: course building (courses, lessons, materials, exams) + media.
 * - marketing: newsletter, blog (posts), affiliates and leads, nothing else.
 * - principal: academic oversight — classes, applications, enrolments and student
 *   contracts (and certificates in the portal) and Company Settings (principal details).
 */
const DEVELOPER_PREFIXES = ["/admin/courses", "/admin/exams", "/admin/media"];
const MARKETING_PREFIXES = [
  "/admin/posts",
  "/admin/leads",
  "/admin/affiliates",
  "/admin/marketing/newsletter",
  "/admin/marketing/blog",
  "/admin/marketing/affiliate-payouts",
];
const PRINCIPAL_PREFIXES = ["/admin/classes", "/admin/calendar", "/admin/enrolments", "/admin/affiliates/referrals", "/admin/company", "/admin/users", "/admin/agentic-workflows"];
// Company Settings pages only an Admin may open (their pages call requireStaff(["admin"])).
const ADMIN_COMPANY_PREFIXES = ["/admin/company/integrations", "/admin/company/email-templates", "/admin/company/class-emails", "/admin/company/quickbooks"];
const ADMIN_ONLY_PREFIXES = [
  "/admin/users",
  "/admin/classes",
  "/admin/calendar",
  "/admin/enrolments",
  "/admin/company",
  "/admin/agentic-workflows",
  "/admin/settings/credentials",
  "/admin/settings/db-sync",
];

export function canAccessAdminRoute(roles: readonly Role[], pathname: string): boolean {
  if (roles.includes("admin")) return true;
  if (!isStaff(roles)) return false;
  if (pathname === "/admin" || pathname === "/admin/") return true;
  if (pathname.startsWith("/admin/profile")) return true; // everyone edits their own profile
  if (
    roles.includes("principal") &&
    PRINCIPAL_PREFIXES.some((p) => pathname.startsWith(p)) &&
    !ADMIN_COMPANY_PREFIXES.some((p) => pathname.startsWith(p))
  )
    return true;
  if (ADMIN_ONLY_PREFIXES.some((p) => pathname.startsWith(p))) return false;
  if (roles.includes("developer") && DEVELOPER_PREFIXES.some((p) => pathname.startsWith(p))) return true;
  if (roles.includes("marketing") && (pathname === "/admin/marketing" || MARKETING_PREFIXES.some((p) => pathname.startsWith(p)))) return true;
  return false;
}

/** Map the new roles onto the legacy `users.role` enum column (kept for old code paths). */
export function legacyRoleFor(roles: readonly Role[]): "admin" | "editor" | "author" {
  if (roles.includes("admin")) return "admin";
  if (roles.includes("marketing")) return "editor";
  return "author";
}

/** A safe same-site redirect target ("/x" but not "//evil.com"). */
export function safeNext(raw: string | null | undefined, fallback: string): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) return fallback;
  return raw;
}

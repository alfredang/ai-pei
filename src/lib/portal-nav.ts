/**
 * The /lms portal menu for each view (as on tertiarycourses.com.sg: learner
 * and trainer sidebars). Pure data so the client header can import it.
 */
import type { Role } from "@/lib/roles";

export type PortalNavItem = {
  group: string;
  href: string;
  label: string;
  icon: "classes" | "attendance" | "grading" | "courses" | "billing" | "receipts" | "certificates" | "contract" | "timer" | "whiteboard" | "poll" | "profile" | "dashboard";
  external?: boolean;
};

const PROFILE: PortalNavItem = { group: "Account", href: "/lms/profile", label: "My Profile", icon: "profile" };

const STUDENT: PortalNavItem[] = [
  { group: "Menu", href: "/lms", label: "My Classes", icon: "dashboard" },
  { group: "Menu", href: "/lms/calendar", label: "Student Calendar", icon: "classes" },
  { group: "Menu", href: "/lms/courses", label: "Browse Courses", icon: "courses" },
  { group: "My Documents", href: "/lms/contracts", label: "My Contract", icon: "contract" },
  { group: "My Documents", href: "/lms/billing", label: "Invoices", icon: "billing" },
  { group: "My Documents", href: "/lms/receipts", label: "Receipts", icon: "receipts" },
  { group: "My Documents", href: "/lms/certificates", label: "Certificates", icon: "certificates" },
  PROFILE,
];

const TEACHER: PortalNavItem[] = [
  { group: "Menu", href: "/lms", label: "My Classes", icon: "dashboard" },
  { group: "Menu", href: "/lms/calendar", label: "Teacher Calendar", icon: "classes" },
  { group: "Menu", href: "/lms/attendance", label: "E-Attendance", icon: "attendance" },
  { group: "Menu", href: "/lms/grading", label: "Exam Grading", icon: "grading" },
  { group: "Menu", href: "/lms/training-hours", label: "Training Hours", icon: "timer" },
  { group: "Menu", href: "/lms/payouts", label: "Payouts", icon: "billing" },
  // The sidebar's TOOLS catalogue (src/lib/portal-tools.ts) is added by SidebarShell's `tools`.
  PROFILE,
];

const OVERSIGHT: PortalNavItem[] = [
  { group: "Menu", href: "/lms", label: "All Classes", icon: "dashboard" },
  { group: "Menu", href: "/admin/calendar", label: "Admin Calendar", icon: "classes" },
  { group: "Menu", href: "/lms/attendance", label: "E-Attendance", icon: "attendance" },
  { group: "Menu", href: "/lms/grading", label: "Exam Grading", icon: "grading" },
  PROFILE,
];

export function portalNav(view: Role | null): PortalNavItem[] {
  if (view === "teacher") return TEACHER;
  if (view === "admin" || view === "principal") return OVERSIGHT;
  return STUDENT;
}

/** Icons drawn beside a top-bar link (the teacher's bar, as ai-lms-tms's trainer bar). */
export type HeaderIcon = "book" | "timer" | "whiteboard" | "poll";
export type QuickLink = { href: string; label: string; external?: boolean; icon?: HeaderIcon };

const MY_CLASSES: QuickLink = { href: "/lms", label: "My Classes", icon: "book" };

/** The teacher's bar (ai-lms-tms trainer bar): My Classes and three classroom tools, each in a new tab. */
const TEACHER_BAR: QuickLink[] = [
  MY_CLASSES,
  { href: "https://alfredang.github.io/musical-timer-countdown/", label: "Timer", external: true, icon: "timer" },
  { href: "https://alfredang.github.io/whiteboard/", label: "Whiteboard", external: true, icon: "whiteboard" },
  { href: "https://alfredang.github.io/livepoll/", label: "Poll", external: true, icon: "poll" },
];

/** Quick links in the top bar, beside the full menu in the sidebar. */
export function portalQuickLinks(view: Role | null): QuickLink[] {
  if (view === "teacher") return TEACHER_BAR;
  // Student: My Classes only, with its icon (ai-lms-tms learner bar); the store pills follow.
  if (view === "student" || view === null) return [MY_CLASSES];
  return portalNav(view)
    .filter((i) => i.href === "/lms" || i.href === "/admin/calendar")
    .map(({ href, label }) => ({ href, label }));
}

/** Views whose sidebar carries the TOOLS catalogue (ai-lms-tms: learner and trainer). */
export function showsTools(view: Role | null): boolean {
  return view === "student" || view === "teacher" || view === null;
}

/** Which menu entry a pathname belongs to. */
export function isNavActive(href: string, pathname: string): boolean {
  if (href === "/lms") return pathname === "/lms" || pathname.startsWith("/lms/classes");
  return pathname === href || pathname.startsWith(`${href}/`);
}

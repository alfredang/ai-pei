/**
 * The /lms portal menu for each view (as on tertiarycourses.com.sg: learner
 * and trainer sidebars). Pure data so the client header can import it.
 */
import type { Role } from "@/lib/roles";

export type PortalNavItem = { href: string; label: string; external?: boolean };

const STUDENT: PortalNavItem[] = [
  { href: "/lms", label: "My Classes" },
  { href: "/lms/calendar", label: "My Calendar" },
  { href: "/lms/courses", label: "Browse Courses" },
  { href: "/lms/contracts", label: "My Contract" },
  { href: "/lms/billing", label: "Billing History" },
  { href: "/lms/certificates", label: "Certificates" },
];

const TEACHER: PortalNavItem[] = [
  { href: "/lms", label: "My Classes" },
  { href: "/lms/calendar", label: "My Calendar" },
  { href: "/lms/attendance", label: "E-Attendance" },
  { href: "/lms/grading", label: "Exam Grading" },
  { href: "/lms/payouts", label: "Payouts" },
  // Classroom tools, as in the group's LMS: they open in a new tab.
  { href: "https://alfredang.github.io/musical-timer-countdown/", label: "Break Timer", external: true },
  { href: "https://alfredang.github.io/whiteboard/", label: "Whiteboard", external: true },
];

const OVERSIGHT: PortalNavItem[] = [
  { href: "/lms", label: "All Classes" },
  { href: "/lms/calendar", label: "Calendar" },
  { href: "/lms/attendance", label: "E-Attendance" },
  { href: "/lms/grading", label: "Exam Grading" },
];

export function portalNav(view: Role | null): PortalNavItem[] {
  if (view === "teacher") return TEACHER;
  if (view === "admin" || view === "principal") return OVERSIGHT;
  return STUDENT;
}

/** Which menu entry a pathname belongs to. */
export function isNavActive(href: string, pathname: string): boolean {
  if (href === "/lms") return pathname === "/lms" || pathname.startsWith("/lms/classes");
  return pathname === href || pathname.startsWith(`${href}/`);
}

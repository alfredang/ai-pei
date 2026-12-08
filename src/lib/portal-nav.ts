/**
 * The /lms portal menu for each view (as on tertiarycourses.com.sg: learner
 * and trainer sidebars). Pure data so the client header can import it.
 */
import type { Role } from "@/lib/roles";

export type PortalNavItem = {
  group: string;
  href: string;
  label: string;
  icon: "classes" | "attendance" | "grading" | "courses" | "billing" | "certificates" | "contract" | "timer" | "whiteboard" | "profile" | "dashboard";
  external?: boolean;
};

const PROFILE: PortalNavItem = { group: "Account", href: "/lms/profile", label: "My Profile", icon: "profile" };

const STUDENT: PortalNavItem[] = [
  { group: "Menu", href: "/lms", label: "My Classes", icon: "dashboard" },
  { group: "Menu", href: "/lms/calendar", label: "My Calendar", icon: "classes" },
  { group: "Menu", href: "/lms/courses", label: "Browse Courses", icon: "courses" },
  { group: "Menu", href: "/lms/certificates", label: "Certificates", icon: "certificates" },
  { group: "Account", href: "/lms/contracts", label: "My Contract", icon: "contract" },
  { group: "Account", href: "/lms/billing", label: "Payment History", icon: "billing" },
  PROFILE,
];

const TEACHER: PortalNavItem[] = [
  { group: "Menu", href: "/lms", label: "My Classes", icon: "dashboard" },
  { group: "Menu", href: "/lms/calendar", label: "My Calendar", icon: "classes" },
  { group: "Menu", href: "/lms/attendance", label: "E-Attendance", icon: "attendance" },
  { group: "Menu", href: "/lms/grading", label: "Exam Grading", icon: "grading" },
  { group: "Menu", href: "/lms/training-hours", label: "Training Hours", icon: "timer" },
  { group: "Menu", href: "/lms/payouts", label: "Payouts", icon: "billing" },
  // Classroom tools, as in the group's LMS: they open in a new tab.
  { group: "Tools", href: "https://alfredang.github.io/musical-timer-countdown/", label: "Break Timer", icon: "timer", external: true },
  { group: "Tools", href: "https://alfredang.github.io/whiteboard/", label: "Whiteboard", icon: "whiteboard", external: true },
  PROFILE,
];

const OVERSIGHT: PortalNavItem[] = [
  { group: "Menu", href: "/lms", label: "All Classes", icon: "dashboard" },
  { group: "Menu", href: "/lms/calendar", label: "Calendar", icon: "classes" },
  { group: "Menu", href: "/lms/attendance", label: "E-Attendance", icon: "attendance" },
  { group: "Menu", href: "/lms/grading", label: "Exam Grading", icon: "grading" },
  PROFILE,
];

export function portalNav(view: Role | null): PortalNavItem[] {
  if (view === "teacher") return TEACHER;
  if (view === "admin" || view === "principal") return OVERSIGHT;
  return STUDENT;
}

/** Quick links in the top bar, beside the full menu in the sidebar. */
export function portalQuickLinks(view: Role | null): PortalNavItem[] {
  const items = portalNav(view);
  return items.filter((i) => i.href === "/lms" || i.href === "/lms/calendar" || i.external);
}

/** Which menu entry a pathname belongs to. */
export function isNavActive(href: string, pathname: string): boolean {
  if (href === "/lms") return pathname === "/lms" || pathname.startsWith("/lms/classes");
  return pathname === href || pathname.startsWith(`${href}/`);
}

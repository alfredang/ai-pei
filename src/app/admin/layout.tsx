import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { getSiteBrand } from "@/lib/site-settings";
import { getMobileAppLinks } from "@/lib/mobile-app-links";
import { getAdminSession, canAccessRoute } from "@/lib/admin-role";
import { canUsePortal, landingPath, type Role } from "@/lib/roles";
import { PortalHeader, type HeaderLink } from "@/components/portal/PortalHeader";
import { APP_VERSION, BackOfficeFooter } from "@/components/portal/BackOfficeFooter";
import { SidebarShell, type NavItem } from "./_components/SidebarShell";
import { THEME_BOOT_SCRIPT, THEME_COOKIE, parseThemePref } from "@/lib/ui-theme";
import { WORKFLOW_CATEGORIES, workflowsIn } from "@/lib/agentic-workflows";

// Menu per view, grouped by function as in the group's LMS. The active role
// (View As) picks the menu; access is still checked against every role the
// user holds (canAccessRoute).
// Principal: the LMS's configuration and analytics (dashboard, governance, Company Settings).
// Admin: daily operation and maintenance (classes, enrolments, attendance, grading, website, users).
const ALL_NAV: (NavItem & { roles: Role[] })[] = [
  { group: "", href: "/admin", label: "Dashboard", icon: "dashboard", roles: ["admin", "principal", "developer", "marketing"] },
  // Agentic Workflows (as ai-lms-tms): one sub-group per category, each workflow with its emoji.
  { group: "Agentic Workflows", href: "/admin/agentic-workflows", label: "All workflows", icon: "workflows", roles: ["admin", "principal"] },
  ...WORKFLOW_CATEGORIES.flatMap((c) =>
    workflowsIn(c.id).map((w) => ({
      group: "Agentic Workflows",
      subgroup: `${c.icon} ${c.title}`,
      href: `/admin/agentic-workflows/${w.id}`,
      label: w.title,
      icon: "workflows" as const,
      emoji: w.icon,
      roles: ["admin", "principal"] as Role[],
    })),
  ),

  { group: "Class Management", href: "/admin/classes", label: "Classes", icon: "classes", roles: ["admin"] },
  { group: "Class Management", href: "/admin/calendar", label: "Admin Calendar", icon: "calendar", roles: ["admin"] },
  { group: "Class Management", href: "/admin/enrolments", label: "Enrolments", icon: "enrolments", roles: ["admin"] },
  { group: "Class Management", href: "/lms/attendance", label: "E-Attendance", icon: "attendance", roles: ["admin"] },
  { group: "Class Management", href: "/lms/grading", label: "Exam Grading", icon: "grading", roles: ["admin"] },

  { group: "Course Management", href: "/admin/courses", label: "Courses", icon: "courses", roles: ["admin", "developer"] },
  { group: "Course Management", href: "/admin/exams", label: "Exams", icon: "exams", roles: ["admin", "developer"] },
  { group: "Course Management", href: "/admin/media", label: "Media", icon: "media", roles: ["developer"] },

  { group: "Academic Governance", href: "/admin/company/academic-board", label: "Academic Board", icon: "academic", roles: ["admin", "principal"] },
  { group: "Academic Governance", href: "/admin/company/examination-board", label: "Examination Board", icon: "examboard", roles: ["admin", "principal"] },
  { group: "Academic Governance", href: "/admin/company/boards", label: "Board Members", icon: "boards", roles: ["admin", "principal"] },
  { group: "Academic Governance", href: "/admin/company/minutes", label: "Board Minutes", icon: "minutes", roles: ["admin", "principal"] },
  { group: "Academic Governance", href: "/admin/company/exam-briefing", label: "Exam Briefing", icon: "exams", roles: ["admin", "principal"] },

  { group: "Website", href: "/admin/pages", label: "Pages", icon: "pages", roles: ["admin"] },
  { group: "Website", href: "/admin/posts", label: "Posts", icon: "posts", roles: ["admin"] },
  { group: "Website", href: "/admin/categories", label: "Categories", icon: "categories", roles: ["admin"] },
  { group: "Website", href: "/admin/tags", label: "Tags", icon: "tags", roles: ["admin"] },
  { group: "Website", href: "/admin/menus", label: "Menus", icon: "menus", roles: ["admin"] },
  { group: "Website", href: "/admin/media", label: "Media", icon: "media", roles: ["admin"] },

  // Marketing sees only these four: newsletter, blog, affiliates, leads.
  { group: "Marketing", href: "/admin/marketing", label: "Marketing", icon: "marketing", roles: ["admin"] },
  { group: "Marketing", href: "/admin/marketing/newsletter", label: "Newsletter", icon: "marketing", roles: ["marketing"] },
  { group: "Marketing", href: "/admin/posts", label: "Blog (Posts)", icon: "posts", roles: ["marketing"] },
  { group: "Marketing", href: "/admin/affiliates", label: "Affiliates", icon: "affiliates", roles: ["admin", "marketing"] },
  { group: "Marketing", href: "/admin/leads", label: "Leads", icon: "leads", roles: ["admin", "marketing"] },

  // Company Settings and Settings have no tab bars: their pages are listed here.
  // The last four Company Settings pages are Admin pages, shown to a Principal only if also an Admin (canAccessRoute).
  { group: "Company Settings", href: "/admin/company", label: "Principal", icon: "profile", roles: ["admin", "principal"] },
  { group: "Company Settings", href: "/admin/settings/company", label: "Company Details", icon: "company", roles: ["admin", "principal"] },
  { group: "Company Settings", href: "/admin/company/integrations", label: "Integrations", icon: "integrations", roles: ["admin", "principal"] },
  { group: "Company Settings", href: "/admin/company/quickbooks", label: "QuickBooks", icon: "integrations", roles: ["admin"] },
  { group: "Company Settings", href: "/admin/company/email-templates", label: "Email Templates", icon: "email", roles: ["admin", "principal"] },
  { group: "Company Settings", href: "/admin/company/class-emails", label: "Class Emails", icon: "email", roles: ["admin"] },
  { group: "Company Settings", href: "/admin/settings/credentials", label: "Credentials", icon: "credentials", roles: ["admin", "principal"] },

  { group: "Site Settings", href: "/admin/settings", label: "General", icon: "settings", roles: ["admin"] },
  { group: "Site Settings", href: "/admin/settings/homepage", label: "Homepage", icon: "home", roles: ["admin"] },
  { group: "Site Settings", href: "/admin/settings/service-pages", label: "Service Pages", icon: "pages", roles: ["admin"] },
  { group: "Site Settings", href: "/admin/settings/lead-email", label: "Lead Email", icon: "leads", roles: ["admin"] },
  { group: "Site Settings", href: "/admin/settings/blog-schedule", label: "Blog Schedule", icon: "timer", roles: ["admin"] },
  { group: "Site Settings", href: "/admin/settings/db-sync", label: "DB Sync", icon: "sync", roles: ["admin"] },

  { group: "Administration", href: "/admin/users", label: "Users", icon: "users", roles: ["admin", "principal"] },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const h = await headers();
  const pathname = h.get("x-pathname") ?? h.get("next-url") ?? h.get("x-invoke-path") ?? "";

  const [brand, session, appLinks] = await Promise.all([getSiteBrand(), getAdminSession(), getMobileAppLinks()]);
  if (!session) {
    redirect(`/adminlogin?from=${encodeURIComponent(pathname || "/admin")}`);
  }

  if (pathname && !canAccessRoute(session.roles, pathname)) {
    redirect(landingPath(session.role));
  }

  const items: NavItem[] = ALL_NAV.filter(
    (n) => n.roles.includes(session.role) && (n.href.startsWith("/lms") ? canUsePortal(session.roles) : canAccessRoute(session.roles, n.href)),
  ).map(({ group, subgroup, href, label, icon, emoji }) => ({ group, subgroup, href, label, icon, emoji }));

  // Only the Admin role has top-bar links.
  const headerNav: HeaderLink[] = session.role === "admin" ? [
    { href: "/admin/classes", label: "Class Management" },
    { href: "/", label: "View site", external: true },
  ] : [];

  const theme = parseThemePref((await cookies()).get(THEME_COOKIE)?.value);

  return (
    <div
      data-ui="backend"
      data-theme={theme === "dark" ? "dark" : "light"}
      data-theme-pref={theme}
      suppressHydrationWarning
      className="min-h-screen flex flex-col bg-(--color-bg) text-(--color-text)"
    >
      <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
      <PortalHeader
        brand={{ shortName: brand.shortName, logoUrl: brand.logoUrl }}
        homeHref="/admin"
        nav={headerNav}
        mobileNav={items.filter((i) => !i.subgroup).map(({ href, label }) => ({ href, label }))}
        name={session.name}
        photoUrl={session.photoUrl}
        roles={session.roles}
        activeRole={session.role}
        theme={theme}
        profileHref="/admin/profile"
        loginHref="/adminlogin"
        // Admin and Principal also get the apps' store buttons (owner, 16 Dec 2026).
        appLinks={session.role === "admin" || session.role === "principal" ? appLinks : undefined}
      />
      <div className="flex flex-1 min-w-0">
        <SidebarShell items={items} version={APP_VERSION} />
        <div className="flex-1 min-w-0 flex flex-col">
          <main className="flex-1 min-w-0 px-4 py-6 sm:px-8 sm:py-8">{children}</main>
          <BackOfficeFooter company={brand.shortName} />
        </div>
      </div>
    </div>
  );
}

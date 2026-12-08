import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { getSiteBrand } from "@/lib/site-settings";
import { getAdminSession, canAccessRoute } from "@/lib/admin-role";
import { endSession } from "@/lib/session";
import { landingPath, type Role } from "@/lib/roles";
import { SidebarShell, type NavItem } from "./_components/SidebarShell";
import { THEME_BOOT_SCRIPT, THEME_COOKIE, parseThemePref } from "@/lib/ui-theme";

// Menu per view. The active role (role switcher) picks the menu; access is
// still checked against every role the user holds (canAccessRoute).
const ALL_NAV: (NavItem & { roles: Role[] })[] = [
  { href: "/admin", label: "Dashboard", icon: "dashboard", roles: ["admin", "principal", "developer", "marketing"] },
  { href: "/admin/classes", label: "Classes", icon: "classes", roles: ["admin", "principal"] },
  { href: "/admin/enrolments", label: "Enrolments", icon: "enrolments", roles: ["admin", "principal"] },
  { href: "/admin/courses", label: "Courses", icon: "courses", roles: ["admin", "developer"] },
  { href: "/admin/exams", label: "Exams", icon: "exams", roles: ["admin", "principal", "developer"] },
  { href: "/admin/pages", label: "Pages", icon: "pages", roles: ["admin", "marketing"] },
  { href: "/admin/posts", label: "Posts", icon: "posts", roles: ["admin", "marketing"] },
  { href: "/admin/categories", label: "Categories", icon: "categories", roles: ["admin", "marketing"] },
  { href: "/admin/tags", label: "Tags", icon: "tags", roles: ["admin", "marketing"] },
  { href: "/admin/menus", label: "Menus", icon: "menus", roles: ["admin", "marketing"] },
  { href: "/admin/media", label: "Media", icon: "media", roles: ["admin", "developer", "marketing"] },
  { href: "/admin/marketing", label: "Marketing", icon: "marketing", roles: ["admin", "marketing"] },
  { href: "/admin/leads", label: "Leads", icon: "leads", roles: ["admin", "marketing"] },
  { href: "/admin/affiliates", label: "Affiliates", icon: "affiliates", roles: ["admin", "marketing"] },
  { href: "/admin/users", label: "Users", icon: "users", roles: ["admin"] },
  { href: "/admin/company", label: "Company Settings", icon: "company", roles: ["admin", "principal"] },
  { href: "/admin/settings", label: "Settings", icon: "settings", roles: ["admin", "marketing"] },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const h = await headers();
  const pathname = h.get("x-pathname") ?? h.get("next-url") ?? h.get("x-invoke-path") ?? "";

  const [brand, session] = await Promise.all([getSiteBrand(), getAdminSession()]);
  if (!session) {
    redirect(`/adminlogin?from=${encodeURIComponent(pathname || "/admin")}`);
  }

  if (pathname && !canAccessRoute(session.roles, pathname)) {
    redirect(landingPath(session.role));
  }

  const items: NavItem[] = ALL_NAV.filter(
    (n) => n.roles.includes(session.role) && canAccessRoute(session.roles, n.href),
  ).map(({ href, label, icon }) => ({ href, label, icon }));

  async function signOutAction() {
    "use server";
    await endSession();
    redirect("/adminlogin");
  }

  const theme = parseThemePref((await cookies()).get(THEME_COOKIE)?.value);

  return (
    <div
      data-ui="backend"
      data-theme={theme === "dark" ? "dark" : "light"}
      data-theme-pref={theme}
      suppressHydrationWarning
      className="min-h-screen flex bg-(--color-bg) text-(--color-text)"
    >
      <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
      <SidebarShell
        brand={{ shortName: brand.shortName, logoUrl: brand.logoUrl }}
        email={session.email}
        role={session.role}
        roles={session.roles}
        items={items}
        theme={theme}
        signOutAction={signOutAction}
      />
      <main className="flex-1 min-w-0 px-8 py-8">{children}</main>
    </div>
  );
}

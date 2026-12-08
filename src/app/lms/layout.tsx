import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { getSiteBrand } from "@/lib/site-settings";
import { requirePortalUser } from "@/lib/lms";
import { isStaff } from "@/lib/roles";
import { PortalHeader } from "@/components/portal/PortalHeader";
import { portalNav, portalQuickLinks } from "@/lib/portal-nav";
import { APP_VERSION, BackOfficeFooter } from "@/components/portal/BackOfficeFooter";
import { SidebarShell } from "@/app/admin/_components/SidebarShell";
import { THEME_BOOT_SCRIPT, THEME_COOKIE, parseThemePref } from "@/lib/ui-theme";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "LMS",
  robots: { index: false, follow: false },
};

export default async function LmsLayout({ children }: { children: React.ReactNode }) {
  // Deep links (e.g. a scanned check-in QR) come back here after sign-in.
  const path = (await headers()).get("x-pathname");
  const next = path && path.startsWith("/lms") ? path : "/lms";
  const [user, brand] = await Promise.all([requirePortalUser(next), getSiteBrand()]);
  const items = portalNav(user.activeRole);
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
        homeHref="/lms"
        nav={[
          ...portalQuickLinks(user.activeRole).map(({ href, label, external }) => ({ href, label, external })),
          ...(isStaff(user.roles) && user.activeRole !== "teacher" && user.activeRole !== "student" ? [{ href: "/admin", label: "Staff portal" }] : []),
        ]}
        mobileNav={items.map(({ href, label, external }) => ({ href, label, external }))}
        name={user.name}
        photoUrl={user.photoUrl}
        roles={user.roles}
        activeRole={user.activeRole}
        theme={theme}
        profileHref="/lms/profile"
        loginHref="/studentlogin"
      />
      <div className="flex flex-1 min-w-0">
        <SidebarShell items={items} version={APP_VERSION} label="LMS menu" />
        <div className="flex-1 min-w-0 flex flex-col">
          <main className="portal-shell py-6 flex-1">{children}</main>
          <BackOfficeFooter company={brand.shortName} />
        </div>
      </div>
    </div>
  );
}

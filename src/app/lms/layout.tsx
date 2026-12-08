import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { getSiteBrand } from "@/lib/site-settings";
import { requirePortalUser } from "@/lib/lms";
import { isStaff } from "@/lib/roles";
import { PortalHeader } from "@/components/portal/PortalHeader";
import { portalNav } from "@/lib/portal-nav";
import { BackOfficeFooter } from "@/components/portal/BackOfficeFooter";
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
        nav={[...portalNav(user.activeRole), ...(isStaff(user.roles) ? [{ href: "/admin", label: "Staff portal" }] : [])]}
        name={user.name}
        photoUrl={user.photoUrl}
        roles={user.roles}
        activeRole={user.activeRole}
        theme={theme}
        profileHref="/lms/profile"
        loginHref="/learnerlogin"
      />
      <main className="portal-shell py-6 flex-1">{children}</main>
      <BackOfficeFooter company={brand.shortName} showVersion />
    </div>
  );
}

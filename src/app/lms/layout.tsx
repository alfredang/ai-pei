import type { Metadata } from "next";
import { getSiteBrand } from "@/lib/site-settings";
import { requirePortalUser } from "@/lib/lms";
import { isStaff } from "@/lib/roles";
import { PortalHeader } from "@/components/portal/PortalHeader";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "LMS",
  robots: { index: false, follow: false },
};

export default async function LmsLayout({ children }: { children: React.ReactNode }) {
  const [user, brand] = await Promise.all([requirePortalUser(), getSiteBrand()]);
  return (
    <div className="min-h-screen bg-(--color-bg) text-(--color-text)">
      <PortalHeader
        brand={{ shortName: brand.shortName, logoUrl: brand.logoUrl }}
        name={user.name}
        roles={user.roles}
        activeRole={user.activeRole}
        isStaff={isStaff(user.roles)}
      />
      <main className="portal-shell py-6">{children}</main>
    </div>
  );
}

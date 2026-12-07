import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSiteBrand } from "@/lib/site-settings";
import { PortalLogin } from "@/components/portal/PortalLogin";
import { getCurrentUser } from "@/lib/session";
import { isStaff, landingPath, STAFF_ROLES } from "@/lib/roles";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Staff Portal Login",
  description: "Sign in to the Tertiary Infotech Academy staff portal.",
  alternates: { canonical: "/adminlogin" },
  robots: { index: false, follow: true },
};

export default async function AdminLoginPage() {
  const [user, brand] = await Promise.all([getCurrentUser(), getSiteBrand()]);
  if (user && isStaff(user.roles)) {
    const view = user.activeRole && STAFF_ROLES.includes(user.activeRole) ? user.activeRole : null;
    redirect(landingPath(view ?? (user.roles.includes("admin") ? "admin" : user.roles.includes("developer") ? "developer" : "marketing")));
  }
  return (
    <Suspense>
      <PortalLogin portal="admin" brand={{ shortName: brand.shortName, logoUrl: brand.logoUrl }} />
    </Suspense>
  );
}

import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSiteBrand } from "@/lib/site-settings";
import { PortalLogin } from "@/components/portal/PortalLogin";
import { getCurrentUser } from "@/lib/session";
import { landingPath } from "@/lib/roles";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "LMS Login — Students and Teachers",
  description:
    "Sign in to the Tertiary Infotech Academy learning management system for your live online classes, materials, attendance and exams.",
  alternates: { canonical: "/learnerlogin" },
  robots: { index: false, follow: true },
};

export default async function LearnerLoginPage() {
  const [user, brand] = await Promise.all([getCurrentUser(), getSiteBrand()]);
  if (user?.activeRole) redirect(landingPath(user.activeRole));
  return (
    <Suspense>
      <PortalLogin portal="learner" brand={{ shortName: brand.shortName, logoUrl: brand.logoUrl }} />
    </Suspense>
  );
}

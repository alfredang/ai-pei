import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { certificates, classes, courses, users } from "@/db/schema";
import { certificateSignatory } from "@/lib/certificates";
import { certificateViewValid } from "@/lib/mobile-auth";
import { getSiteBrand } from "@/lib/site-settings";
import { CertificateSheet } from "@/components/portal/CertificateSheet";
import { PrintButton } from "@/components/portal/PrintButton";

export const dynamic = "force-dynamic";
export const metadata = { title: "Certificate", robots: { index: false, follow: false } };
// The sheet is drawn at its full width and scaled down to the phone, so it reads as on paper
// (Next adds initial-scale=1 unless one is given, which would keep the phone's own width).
export const viewport = { width: 1100, initialScale: 0.3 };

/** One certificate, opened from the TIA LMS app with a 30-minute signed link (no web sign-in). */
export default async function CertificateViewPage({ params }: { params: Promise<{ id: string; token: string }> }) {
  const { id, token } = await params;
  const certId = Number(id);
  if (!certificateViewValid(certId, decodeURIComponent(token))) notFound();
  const [row] = await db
    .select({ c: certificates, courseTitle: courses.title, holder: users.name })
    .from(certificates)
    .innerJoin(classes, eq(classes.id, certificates.classId))
    .innerJoin(courses, eq(courses.id, classes.courseId))
    .innerJoin(users, eq(users.id, certificates.userId))
    .where(eq(certificates.id, certId))
    .limit(1);
  if (!row) notFound();

  const [brand, signer] = await Promise.all([getSiteBrand(), certificateSignatory()]);
  return (
    <main data-ui="backend" data-theme="light" className="min-h-screen bg-[#eef3fb] p-3 sm:p-6 print:p-0 print:bg-[#fff]">
      <style>{"@page { size: letter landscape; margin: 0 }"}</style>
      <div className="mx-auto mb-3 flex max-w-[1100px] items-center justify-between gap-3 print:hidden">
        <span className="font-mono text-sm text-[#0f1d47]">{row.c.certNo}</span>
        <PrintButton label="Download PDF (print)" />
      </div>
      <CertificateSheet
        cert={{ certNo: row.c.certNo, moduleId: row.c.moduleId, title: row.c.title, issuedAt: row.c.issuedAt, courseTitle: row.courseTitle, holder: row.holder }}
        brandName={brand.fullName}
        signer={signer}
      />
    </main>
  );
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { certificates, classes, courses, users } from "@/db/schema";
import { canTeach, getClassForUser, requirePortalUser } from "@/lib/lms";
import { certificateSignatory } from "@/lib/certificates";
import { CertificateSheet } from "@/components/portal/CertificateSheet";
import { getSiteBrand } from "@/lib/site-settings";
import { PrintButton } from "@/components/portal/PrintButton";
import { AutoPrint } from "@/components/portal/AutoPrint";

export const metadata = { title: "Certificate" };

/** Certificate in the academy's design (sample: Advanced Certificate in Cyber Security). */
export default async function CertificatePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ print?: string }> }) {
  const { id } = await params;
  const { print } = await searchParams;
  const user = await requirePortalUser(`/lms/certificates/${id}`);
  const certId = Number(id);
  if (!Number.isInteger(certId)) notFound();
  const [row] = await db
    .select({ c: certificates, cls: classes, courseTitle: courses.title, holder: users.name })
    .from(certificates)
    .innerJoin(classes, eq(classes.id, certificates.classId))
    .innerJoin(courses, eq(courses.id, classes.courseId))
    .innerJoin(users, eq(users.id, certificates.userId))
    .where(eq(certificates.id, certId))
    .limit(1);
  if (!row) notFound();

  // The holder, the class's teachers, and the admin or principal may open it.
  if (row.c.userId !== user.id) {
    const ctx = await getClassForUser(row.cls.id, user);
    if (!ctx || !canTeach(ctx.view)) notFound();
  }

  const [brand, signer] = await Promise.all([getSiteBrand(), certificateSignatory()]);
  return (
    <div className="grid gap-4">
      <style>{"@page { size: letter landscape; margin: 0 }"}</style>
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <nav className="text-sm text-(--color-muted)" aria-label="Breadcrumb">
          <Link href="/lms/certificates" className="hover:text-(--color-cyan)">Certificates</Link> <span aria-hidden>›</span>{" "}
          <span className="font-mono">{row.c.certNo}</span>
        </nav>
        <div className="flex gap-2">
          <a href={`/api/lms/document/certificate/${row.c.id}`} download className="portal-btn-sm">Download PDF</a>
          <PrintButton label="Print" />
        </div>
      </div>

      <CertificateSheet
        cert={{ certNo: row.c.certNo, moduleId: row.c.moduleId, title: row.c.title, issuedAt: row.c.issuedAt, courseTitle: row.courseTitle, holder: row.holder }}
        brandName={brand.fullName}
        signer={signer}
      />
      {print === "1" && <AutoPrint />}
      {!signer.signatureUrl && (
        <p className="text-sm text-(--color-muted) print:hidden">
          The signature appears once the Principal&apos;s signature image is saved in Company Settings.
        </p>
      )}
    </div>
  );
}

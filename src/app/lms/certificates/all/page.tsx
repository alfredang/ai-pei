import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { certificates, classes, courses } from "@/db/schema";
import { requirePortalUser } from "@/lib/lms";
import { certificateSignatory } from "@/lib/certificates";
import { getSiteBrand } from "@/lib/site-settings";
import { CertificateSheet } from "@/components/portal/CertificateSheet";
import { PrintButton } from "@/components/portal/PrintButton";
import { AutoPrint } from "@/components/portal/AutoPrint";

export const metadata = { title: "All certificates" };

/** Every certificate of the signed-in student, one per page, ready to save as a single PDF. */
export default async function AllCertificatesPage({ searchParams }: { searchParams: Promise<{ print?: string }> }) {
  const user = await requirePortalUser("/lms/certificates/all");
  const { print } = await searchParams;
  const list = await db
    .select({ c: certificates, courseTitle: courses.title })
    .from(certificates)
    .innerJoin(classes, eq(classes.id, certificates.classId))
    .innerJoin(courses, eq(courses.id, classes.courseId))
    .where(eq(certificates.userId, user.id))
    .orderBy(asc(certificates.classId), asc(certificates.issuedAt), asc(certificates.id));
  const [brand, signer] = await Promise.all([getSiteBrand(), certificateSignatory()]);

  return (
    <div className="grid gap-4">
      <style>{"@page { size: letter landscape; margin: 0 }"}</style>
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <nav className="text-sm text-(--color-muted)" aria-label="Breadcrumb">
          <Link href="/lms/certificates" className="hover:text-(--color-cyan)">Certificates</Link> <span aria-hidden>›</span> All certificates
        </nav>
        {list.length > 0 && <PrintButton label="Download all as one PDF (print)" />}
      </div>
      {list.length === 0 ? (
        <p className="portal-panel p-5 text-(--color-muted)">You have no certificates yet.</p>
      ) : (
        list.map(({ c, courseTitle }) => (
          <div key={c.id} className="break-after-page last:break-after-auto">
            <CertificateSheet
              cert={{ certNo: c.certNo, moduleId: c.moduleId, title: c.title, issuedAt: c.issuedAt, courseTitle, holder: user.name }}
              brandName={brand.fullName}
              signer={signer}
            />
          </div>
        ))
      )}
      {print === "1" && list.length > 0 && <AutoPrint />}
    </div>
  );
}

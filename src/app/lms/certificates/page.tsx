import Link from "next/link";
import { asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { certificates, classes, courses } from "@/db/schema";
import { dateRange, memberClassIds, requirePortalUser } from "@/lib/lms";
import { issueEarnedCertificates } from "@/lib/certificates";

export const metadata = { title: "Certificates" };

export default async function CertificatesPage() {
  const user = await requirePortalUser("/lms/certificates");
  // Certificates arrive module by module: issue whatever has been earned since the last visit.
  for (const classId of await memberClassIds(user.id, "student")) await issueEarnedCertificates(classId, user.id);
  const list = await db
    .select({ c: certificates, cls: classes, courseTitle: courses.title })
    .from(certificates)
    .innerJoin(classes, eq(classes.id, certificates.classId))
    .innerJoin(courses, eq(courses.id, classes.courseId))
    .where(eq(certificates.userId, user.id))
    .orderBy(desc(certificates.issuedAt), asc(certificates.moduleId));

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[clamp(1.4rem,2.3vw,1.9rem)] font-bold">Certificates</h1>
          <p className="text-(--color-muted)">
            A certificate of completion for each module, and the final Advanced Certificate once every module is complete. View one, or download it as a PDF.
          </p>
        </div>
        {list.length > 0 && (
          <div className="flex gap-2">
            <Link href="/lms/certificates/all" className="portal-btn-ghost">View all</Link>
            <Link href="/lms/certificates/all?print=1" className="portal-btn-sm">Download all</Link>
          </div>
        )}
      </div>
      <section className="portal-panel overflow-x-auto">
        {list.length === 0 ? (
          <p className="p-5 text-(--color-muted)">No certificates yet. A module certificate appears here once the module has ended and you are Competent in its exam; the final certificate follows the last module.</p>
        ) : (
          <table className="portal-table">
            <thead><tr><th>Certificate</th><th>Type</th><th>Class dates</th><th>Certificate no.</th><th>Issued</th><th className="text-right">Actions</th></tr></thead>
            <tbody>
              {list.map(({ c, cls, courseTitle }) => (
                <tr key={c.id}>
                  <td className="font-semibold max-w-[24rem] truncate">{c.title || cls.title || courseTitle}</td>
                  <td>{c.moduleId === 0 ? "Final certificate" : "Module certificate"}</td>
                  <td>{dateRange(cls.startDate, cls.endDate)}</td>
                  <td className="font-mono">{c.certNo}</td>
                  <td>{c.issuedAt.toLocaleDateString("en-SG", { day: "numeric", month: "short", year: "numeric" })}</td>
                  <td className="text-right">
                    <div className="inline-flex gap-2">
                      <Link href={`/lms/certificates/${c.id}`} className="portal-btn-ghost">View</Link>
                      <Link href={`/lms/certificates/${c.id}?print=1`} className="portal-btn-sm">Download</Link>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}

import Link from "next/link";
import { asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { certificates, classes, courses } from "@/db/schema";
import { dateRange, requirePortalUser } from "@/lib/lms";

export const metadata = { title: "Certificates" };

export default async function CertificatesPage() {
  const user = await requirePortalUser("/lms/certificates");
  const list = await db
    .select({ c: certificates, cls: classes, courseTitle: courses.title })
    .from(certificates)
    .innerJoin(classes, eq(classes.id, certificates.classId))
    .innerJoin(courses, eq(courses.id, classes.courseId))
    .where(eq(certificates.userId, user.id))
    .orderBy(desc(certificates.issuedAt), asc(certificates.moduleId));

  return (
    <div className="grid gap-4">
      <div>
        <h1 className="font-display text-[clamp(1.4rem,2.3vw,1.9rem)] font-bold">Certificates</h1>
        <p className="text-(--color-muted)">Certificates of completion issued for your classes. Open one to print it or save it as a PDF.</p>
      </div>
      <section className="portal-panel overflow-x-auto">
        {list.length === 0 ? (
          <p className="p-5 text-(--color-muted)">No certificates yet. Your teacher issues them at the end of each course.</p>
        ) : (
          <table className="portal-table">
            <thead><tr><th>Certificate</th><th>Type</th><th>Class dates</th><th>Certificate no.</th><th>Issued</th><th className="text-right">Certificate</th></tr></thead>
            <tbody>
              {list.map(({ c, cls, courseTitle }) => (
                <tr key={c.id}>
                  <td className="font-semibold max-w-[24rem] truncate">{c.title || cls.title || courseTitle}</td>
                  <td>{c.moduleId === 0 ? "Final" : "Module"}</td>
                  <td>{dateRange(cls.startDate, cls.endDate)}</td>
                  <td className="font-mono">{c.certNo}</td>
                  <td>{c.issuedAt.toLocaleDateString("en-SG", { day: "numeric", month: "short", year: "numeric" })}</td>
                  <td className="text-right"><Link href={`/lms/certificates/${c.id}`} className="portal-btn-sm">View</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}

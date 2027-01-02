import Link from "next/link";
import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { classes, courses, studentContracts } from "@/db/schema";
import { requirePortalUser } from "@/lib/lms";

export const metadata = { title: "My Contract" };

/** The student's own PEI-Student Contracts (released or signed). */
export default async function MyContractsPage() {
  const user = await requirePortalUser("/lms/contracts");
  const list = await db
    .select({ c: studentContracts, runCode: classes.runCode, courseTitle: courses.title })
    .from(studentContracts)
    .innerJoin(classes, eq(classes.id, studentContracts.classId))
    .innerJoin(courses, eq(courses.id, classes.courseId))
    .where(and(eq(studentContracts.userId, user.id), inArray(studentContracts.status, ["sent", "signed"])))
    .orderBy(desc(studentContracts.createdAt));

  return (
    <div className="grid gap-4">
      <div>
        <h1 className="page-title">My Contract</h1>
        <p className="text-(--color-muted)">Your PEI-Student Contract for each course. Open it to read, sign, print or save it as a PDF.</p>
      </div>
      <section className="portal-panel overflow-x-auto">
        {list.length === 0 ? (
          <p className="p-5 text-(--color-muted)">No contract has been released to you yet. The academy sends it by email once your enrolment is confirmed.</p>
        ) : (
          <table className="portal-table">
            <thead><tr><th>Contract no.</th><th>Course</th><th>Status</th><th>Signed</th><th className="text-right">Contract</th></tr></thead>
            <tbody>
              {list.map(({ c, runCode, courseTitle }) => (
                <tr key={c.id}>
                  <td className="font-mono">{c.contractNo}</td>
                  <td className="max-w-[26rem] truncate"><span className="font-mono">{runCode}</span> · {courseTitle}</td>
                  <td>
                    {c.status === "signed" ? <span className="status-text status-ok">● Signed</span> : <span className="status-text status-warn">◐ Waiting for your signature</span>}
                  </td>
                  <td>{c.signedAt ? c.signedAt.toLocaleDateString("en-SG", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Singapore" }) : ""}</td>
                  <td className="text-right">
                    <div className="inline-flex gap-2">
                      {c.status === "signed" && <a href={`/api/contracts/${c.id}/pdf`} download className="portal-btn-ghost">Download PDF</a>}
                      <Link href={`/lms/contracts/${c.id}`} className="portal-btn-sm">{c.status === "signed" ? "View and print" : "Read and sign"}</Link>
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

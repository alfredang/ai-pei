import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { classMembers, users } from "@/db/schema";
import { canTeach, dateRange, formatDate, getClassForUser, requirePortalUser } from "@/lib/lms";
import { ORG_LEGAL_NAME, ORG_UEN, attendanceSheetData, canSeeIdentity, dayLabel, identityFor, time12 } from "@/lib/attendance-sheet";
import { getSiteBrand } from "@/lib/site-settings";
import { PrintButton } from "@/components/portal/PrintButton";

export const metadata = { title: "Attendance Sheet" };

const DAYS_PER_PAGE = 11; // ten class days and the assessment, as on the PEI sheet

export default async function AttendanceSheetPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const classId = Number(id);
  const user = await requirePortalUser(`/lms/classes/${id}/attendance-sheet`);
  const ctx = await getClassForUser(classId, user);
  if (!ctx || !canTeach(ctx.view)) notFound();
  const { cls, course } = ctx;
  const [{ sessions, students, mark, studentSig, teacherSigs, key }, brand, teachers] = await Promise.all([
    attendanceSheetData(classId),
    getSiteBrand(),
    db
      .select({ name: users.name })
      .from(classMembers)
      .innerJoin(users, eq(users.id, classMembers.userId))
      .where(and(eq(classMembers.classId, classId), eq(classMembers.role, "teacher"), eq(classMembers.status, "enrolled"))),
  ]);
  // NRIC / passport numbers: Admin and Principal only (a teacher's sheet leaves the column out).
  const showId = canSeeIdentity(user.roles);
  const ids = showId ? await identityFor(students.map((s) => s.userId)) : new Map<number, { doc: string; nationality: string }>();
  const fixedCols = showId ? 3 : 2;
  const pages: (typeof sessions)[] = [];
  for (let i = 0; i < Math.max(sessions.length, 1); i += DAYS_PER_PAGE) pages.push(sessions.slice(i, i + DAYS_PER_PAGE));
  const first = sessions[0];
  const downloaded = new Date().toLocaleString("en-SG", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Singapore" });

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href={`/lms/classes/${classId}?tab=attendance`} className="text-sm text-(--color-muted) hover:text-(--color-cyan)">‹ Back to attendance</Link>
        <div className="flex gap-2">
          <a href={`/lms/classes/${classId}/attendance-sheet/export`} className="portal-btn-ghost">Download (.csv)</a>
          <PrintButton label="Print or save as PDF" />
        </div>
      </div>
      <p className="text-sm text-(--color-muted) print:hidden">Tip: print in landscape. Each page holds up to {DAYS_PER_PAGE} class days.</p>

      {pages.map((page, p) => {
        const offset = p * DAYS_PER_PAGE;
        const from = page[0]?.sessionDate ?? cls.startDate;
        const to = page[page.length - 1]?.sessionDate ?? cls.endDate;
        return (
          <article key={p} className="portal-panel p-6 grid gap-4 bg-[#fff] text-black print:shadow-none print:border-0 print:p-0 break-after-page">
            <header className="flex flex-wrap items-start justify-between gap-4 border-b border-black/20 pb-3">
              <div className="flex items-center gap-3">
                {brand.logoUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={brand.logoUrl} alt="" className="h-10 w-auto" />
                )}
                <div>
                  <div className="font-bold">{ORG_LEGAL_NAME}</div>
                  <div className="text-xs">UEN: {ORG_UEN}</div>
                </div>
              </div>
              <div className="text-right">
                <div className="font-display text-lg font-bold">Attendance Sheet</div>
                <div className="text-xs">Page {p + 1} of {pages.length}</div>
              </div>
            </header>
            <dl className="grid grid-cols-[6.5rem_1fr] sm:grid-cols-[6.5rem_1fr_8rem_1fr] gap-x-3 gap-y-1 text-sm">
              <dt className="font-semibold">Course:</dt>
              <dd className="uppercase">{course.title}</dd>
              <dt className="font-semibold">Course Run ID:</dt>
              <dd className="font-mono">{cls.runCode}</dd>
              <dt className="font-semibold">Module:</dt>
              <dd>{cls.title ?? course.title}</dd>
              <dt className="font-semibold">Teacher:</dt>
              <dd>{teachers.map((t) => t.name).join(", ") || "–"}</dd>
              <dt className="font-semibold">Date:</dt>
              <dd>{dateRange(from, to) || "–"}</dd>
              <dt className="font-semibold">Time:</dt>
              <dd>{first?.startTime ? `${time12(first.startTime)} to ${time12(first.endTime)}` : "–"}</dd>
            </dl>
            <h2 className="font-semibold">Students Name and Signature</h2>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs [&_td]:border [&_th]:border [&_td]:border-black/40 [&_th]:border-black/40 [&_td]:p-1 [&_th]:p-1">
                <thead>
                  <tr>
                    <th className="w-10">S/No</th>
                    <th className="text-left min-w-[10rem]">Full Name<br /><span className="font-normal">(as per NRIC / passport)</span></th>
                    {showId && <th className="text-left min-w-[7rem]">NRIC / Passport No.</th>}
                    {page.map((s, i) => (
                      <th key={s.id} className="min-w-[5.5rem]">
                        {dayLabel(s.title, offset + i)}
                        <br />
                        <span className="font-normal">{formatDate(s.sessionDate)}</span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {students.map((st, n) => (
                    <tr key={st.userId}>
                      <td className="text-center">{n + 1}</td>
                      <td>{st.name}</td>
                      {showId && <td className="font-mono">{ids.get(st.userId)?.doc || "–"}</td>}
                      {page.map((s) => {
                        const sig = studentSig.get(key(s.id, st.userId));
                        const m = mark.get(key(s.id, st.userId));
                        return (
                          <td key={s.id} className="text-center h-10">
                            {sig && m?.status !== "absent" ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={sig} alt={`Signature of ${st.name}`} className="mx-auto h-8 w-auto max-w-[5rem]" />
                            ) : m ? (
                              <span>{m.status === "present" ? "Present (no signature)" : m.status[0].toUpperCase() + m.status.slice(1)}{m.reason ? `: ${m.reason}` : ""}</span>
                            ) : null}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                  {students.length === 0 && (
                    <tr><td colSpan={page.length + fixedCols} className="text-center">No students enrolled.</td></tr>
                  )}
                  <tr>
                    <td colSpan={fixedCols} className="font-semibold">Teacher signature</td>
                    {page.map((s) => {
                      const t = teacherSigs.get(s.id) ?? [];
                      return (
                        <td key={s.id} className="text-center h-12">
                          {t.length
                            ? t.map((g, i) => (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img key={i} src={g.image} alt={`Signature of ${g.name}`} title={g.name} className="mx-auto h-8 w-auto max-w-[5rem]" />
                              ))
                            : <span className="text-black/50">(not signed)</span>}
                        </td>
                      );
                    })}
                  </tr>
                </tbody>
              </table>
            </div>
            <footer className="text-[11px] text-black/60">
              Signatures captured at check-in (QR code) or by the teacher in the LMS · Downloaded {downloaded} · {brand.shortName}
            </footer>
          </article>
        );
      })}
    </div>
  );
}

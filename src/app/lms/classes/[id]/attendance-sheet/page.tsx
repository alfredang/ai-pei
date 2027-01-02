import Link from "next/link";
import { notFound } from "next/navigation";
import { canTeach, formatDate, getClassForUser, isPresentMark, requirePortalUser } from "@/lib/lms";
import { ORG_LEGAL_NAME, ORG_UEN, attendanceSheetData, canSeeIdentity, identityFor } from "@/lib/attendance-sheet";
import { shortDay } from "@/lib/session-labels";
import { getSiteBrand } from "@/lib/site-settings";
import { PrintButton } from "@/components/portal/PrintButton";

export const metadata = { title: "Attendance Sheet" };

/** The signed attendance sheet, one page per class day (ai-mms layout); print or save as PDF. */
export default async function AttendanceSheetPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const classId = Number(id);
  const user = await requirePortalUser(`/lms/classes/${id}/attendance-sheet`);
  const ctx = await getClassForUser(classId, user);
  if (!ctx || !canTeach(ctx.view)) notFound();
  const { cls, course } = ctx;
  const [{ sessions, students, mark, studentSig, teacherSigs, key, teachers, labels }, brand] = await Promise.all([
    attendanceSheetData(classId),
    getSiteBrand(),
  ]);
  // NRIC / passport numbers: Admin and Principal only (a teacher's sheet leaves the column out).
  const showId = canSeeIdentity(user.roles);
  const ids = showId ? await identityFor(students.map((s) => s.userId)) : new Map<number, { doc: string; nationality: string }>();
  const days = [...new Set(sessions.map((s) => s.sessionDate))].map((date) => ({ date, sessions: sessions.filter((s) => s.sessionDate === date) }));
  const downloaded = new Date().toLocaleString("en-SG", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Singapore" });
  const meta = [
    ["Course Title", course.title],
    ["Course Code", course.courseCode ?? ""],
    ["Start Date", formatDate(cls.startDate ?? sessions[0]?.sessionDate)],
    ["End Date", formatDate(cls.endDate ?? sessions[sessions.length - 1]?.sessionDate)],
    ["Course Run ID", cls.runCode],
    ["Teacher", teachers.join(", ")],
  ];
  const columns = (n: number) => (showId ? 5 : 4) + n;

  return (
    <div className="grid gap-4">
      <style>{"@page { size: A4 landscape; margin: 10mm; } @media print { html, body, [data-ui=backend] { background: #fff !important; min-height: 0 !important; } }"}</style>
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href={`/lms/classes/${classId}?tab=attendance`} className="text-sm text-(--color-muted) hover:text-(--color-cyan)">‹ Back to attendance</Link>
        <div className="flex gap-2">
          <a href={`/lms/classes/${classId}/attendance-sheet/export`} className="portal-btn-ghost">Download (.xlsx)</a>
          <PrintButton label="Print or save as PDF" />
        </div>
      </div>

      {days.length === 0 && <p className="portal-panel p-5 text-(--color-muted)">This class has no sessions yet.</p>}
      {days.map((day, p) => (
        <article key={day.date} className="portal-panel p-6 grid gap-4 bg-[#fff] text-black print:shadow-none print:border-0 print:p-0 [&:not(:last-of-type)]:break-after-page">
          <header className="flex flex-wrap items-center gap-3 border-b border-black/20 pb-3">
            {brand.logoUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={brand.logoUrl} alt="" className="h-10 w-auto" />
            )}
            <div>
              <div className="font-bold">{ORG_LEGAL_NAME}</div>
              <div className="text-xs">UEN: {ORG_UEN}</div>
            </div>
            <div className="ml-auto font-display text-lg font-bold">Attendance Sheet</div>
          </header>
          <dl className="grid grid-cols-[8rem_1fr] gap-x-3 gap-y-0.5 text-sm">
            {meta.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="font-semibold">{k}</dt>
                <dd>{v || "–"}</dd>
              </div>
            ))}
          </dl>
          <h2 className="font-semibold">Students Attendance · Day {p + 1} · {shortDay(day.date)} {day.date.slice(0, 4)}</h2>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs [&_td]:border [&_th]:border [&_td]:border-black/40 [&_th]:border-black/40 [&_td]:p-1 [&_th]:p-1">
              <thead>
                <tr>
                  <th className="w-8">#</th>
                  <th className="text-left">Name</th>
                  {showId && <th className="text-left">NRIC / Passport No.</th>}
                  <th className="text-left">Email</th>
                  <th className="text-left">Contact</th>
                  {day.sessions.map((s) => (
                    <th key={s.id} className="min-w-[7rem]">
                      {labels.get(s.id)!.part} Signature
                      {day.sessions.filter((x) => labels.get(x.id)!.part === labels.get(s.id)!.part).length > 1 && s.startTime ? ` (${s.startTime})` : ""}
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
                    <td className="break-all">{st.email}</td>
                    <td>{st.phone ?? ""}</td>
                    {day.sessions.map((s) => {
                      const sig = studentSig.get(key(s.id, st.userId));
                      return (
                        <td key={s.id} className="text-center h-12">
                          {sig ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={sig} alt={`Signature of ${st.name}`} className="mx-auto h-9 w-auto max-w-[7rem]" />
                          ) : isPresentMark(mark.get(key(s.id, st.userId))?.status) ? (
                            "Present (no signature)"
                          ) : (
                            "Absent"
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
                {students.length === 0 && (
                  <tr><td colSpan={columns(day.sessions.length)} className="text-center">No students on this class roster.</td></tr>
                )}
              </tbody>
            </table>
          </div>
          <table className="w-full max-w-2xl border-collapse text-xs [&_td]:border [&_th]:border [&_td]:border-black/40 [&_th]:border-black/40 [&_td]:p-1 [&_th]:p-1">
            <tbody>
              <tr>
                <th className="text-left w-40">Teacher Name</th>
                {day.sessions.map((s) => {
                  const signed = teacherSigs.get(s.id) ?? [];
                  return <td key={s.id}>{signed.map((g) => g.name).join(", ") || teachers.join(", ") || "–"}</td>;
                })}
              </tr>
              <tr>
                <th className="text-left">Teacher Signature</th>
                {day.sessions.map((s) => {
                  const signed = teacherSigs.get(s.id) ?? [];
                  return (
                    <td key={s.id} className="h-12">
                      {signed.length
                        ? signed.map((g, i) => (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img key={i} src={g.image} alt={`Signature of ${g.name}`} title={g.name} className="mr-2 inline-block h-9 w-auto max-w-[7rem]" />
                          ))
                        : "(not signed)"}
                    </td>
                  );
                })}
              </tr>
            </tbody>
          </table>
          <footer className="flex justify-between gap-3 text-[11px] text-black/60">
            <span>{brand.shortName} · Signatures captured at check-in (QR form or app) · Downloaded {downloaded}</span>
            <span className="whitespace-nowrap">Page {p + 1} of {days.length}</span>
          </footer>
        </article>
      ))}
    </div>
  );
}

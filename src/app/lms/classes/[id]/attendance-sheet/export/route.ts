import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/session";
import { canUsePortal } from "@/lib/roles";
import { canTeach, formatDate, getClassForUser, isPresentMark } from "@/lib/lms";
import { attendanceSheetData, canSeeIdentity, identityFor } from "@/lib/attendance-sheet";
import { buildXlsx, type Sheet } from "@/lib/xlsx";

export const dynamic = "force-dynamic";

const stamp = (d: Date) =>
  d.toLocaleString("en-SG", { day: "2-digit", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Singapore" });

/**
 * E-Attendance as Excel (as on ai-mms): a Summary sheet and one sheet per
 * session, or with ?session=<id> that session's sheet alone.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user || !canUsePortal(user.roles)) return new NextResponse("Not signed in", { status: 401 });
  const ctx = await getClassForUser(Number(id), user);
  if (!ctx || !canTeach(ctx.view)) return new NextResponse("Not found", { status: 404 });
  const { cls, course } = ctx;
  const { sessions, students, mark, key, teachers, labels } = await attendanceSheetData(cls.id);
  const wanted = new URL(req.url).searchParams.get("session");
  const one = wanted ? sessions.find((s) => String(s.id) === wanted) : undefined;
  if (wanted && !one) return new NextResponse("Not found", { status: 404 });

  const info = (...extra: string[][]) => [
    ["E-Attendance"],
    ["Class", `${cls.runCode} - ${cls.title ?? course.title}`],
    ["Course code", course.courseCode ?? ""],
    ["Dates", `${formatDate(cls.startDate ?? sessions[0]?.sessionDate)} to ${formatDate(cls.endDate ?? sessions[sessions.length - 1]?.sessionDate)}`],
    ["Teacher", teachers.join(", ")],
    ...extra,
    ["Downloaded", stamp(new Date())],
  ];
  const present = (sessionId: number, userId: number) => isPresentMark(mark.get(key(sessionId, userId))?.status);

  const sessionSheet = (s: (typeof sessions)[number]): Sheet => ({
    name: labels.get(s.id)!.label,
    info: info(["Session", labels.get(s.id)!.label], ["Present", `${students.filter((st) => present(s.id, st.userId)).length} of ${students.length}`]),
    header: ["#", "Student", "Email", "Phone", "Attendance", "Reason of Absence", "Walk-in", "Last Updated"],
    rows: students.map((st, i) => {
      const m = mark.get(key(s.id, st.userId));
      const here = present(s.id, st.userId);
      return [i + 1, st.name, st.email, st.phone ?? "", here ? "Present" : "Absent", here ? "" : (m?.reason ?? ""), st.status === "walkin" ? "Yes" : "", m ? stamp(m.markedAt) : ""];
    }),
  });

  let sheets: Sheet[];
  if (one) {
    sheets = [sessionSheet(one)];
  } else {
    // NRIC / passport numbers: Admin and Principal only.
    const ids = canSeeIdentity(user.roles) ? await identityFor(students.map((s) => s.userId)) : null;
    sheets = [
      {
        name: "Summary",
        info: info(["Sessions", String(sessions.length)], ["Students", String(students.length)]),
        header: ["#", "Student", "Email", "Phone", ...sessions.map((s) => labels.get(s.id)!.label), "Sessions Present", "Attendance %", ...(ids ? ["NRIC / Passport No.", "Nationality"] : [])],
        rows: students.map((st, i) => {
          const marks = sessions.map((s) => present(s.id, st.userId));
          const count = marks.filter(Boolean).length;
          return [
            i + 1,
            st.name,
            st.email,
            st.phone ?? "",
            ...marks.map((p) => (p ? "Present" : "Absent")),
            count,
            sessions.length ? Math.round((count / sessions.length) * 100) : 0,
            ...(ids ? [ids.get(st.userId)?.doc ?? "", ids.get(st.userId)?.nationality ?? ""] : []),
          ];
        }),
      },
      ...sessions.map(sessionSheet),
    ];
  }

  const suffix = one ? labels.get(one.id)!.short : "all-sessions";
  const filename = `Attendance_${cls.runCode}_${suffix}.xlsx`.replace(/[^A-Za-z0-9._-]+/g, "_");
  return new NextResponse(new Uint8Array(buildXlsx(sheets)), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}

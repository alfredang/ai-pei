import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/session";
import { canUsePortal } from "@/lib/roles";
import { canTeach, getClassForUser } from "@/lib/lms";
import { attendanceSheetData, canSeeIdentity, dayLabel, identityFor } from "@/lib/attendance-sheet";

export const dynamic = "force-dynamic";

/** Guard spreadsheet formula injection, then quote. */
function cell(v: string | number): string {
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Attendance summary as CSV: one row per student, one column per class day. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user || !canUsePortal(user.roles)) return new NextResponse("Not signed in", { status: 401 });
  const ctx = await getClassForUser(Number(id), user);
  if (!ctx || !canTeach(ctx.view)) return new NextResponse("Not found", { status: 404 });
  const { sessions, students, mark, studentSig, key } = await attendanceSheetData(ctx.cls.id);

  // NRIC / passport numbers: Admin and Principal only.
  const showId = canSeeIdentity(user.roles);
  const ids = showId ? await identityFor(students.map((s) => s.userId)) : null;
  const idHead = ids ? ["NRIC / Passport No.", "Nationality"] : [];
  const header = ["S/No", "Name", ...idHead, "Email", "Phone", ...sessions.map((s, i) => `${dayLabel(s.title, i)} (${s.sessionDate})`), "Sessions present", "Attendance %"];
  const rows = students.map((st, n) => {
    let present = 0;
    const cells = sessions.map((s) => {
      const m = mark.get(key(s.id, st.userId));
      if (m?.status === "present" || m?.status === "late") present++;
      const signed = studentSig.has(key(s.id, st.userId)) ? " (signed)" : "";
      return m ? `${m.status}${m.reason ? `: ${m.reason}` : ""}${signed}` : signed ? "signed" : "";
    });
    const pct = sessions.length ? Math.round((present / sessions.length) * 100) : 0;
    const idCells = ids ? [ids.get(st.userId)?.doc ?? "", ids.get(st.userId)?.nationality ?? ""] : [];
    return [n + 1, st.name, ...idCells, st.email, st.phone ?? "", ...cells, present, `${pct}%`];
  });
  const csv = "﻿" + [header, ...rows].map((r) => r.map(cell).join(",")).join("\r\n");
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="attendance-${ctx.cls.runCode}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}

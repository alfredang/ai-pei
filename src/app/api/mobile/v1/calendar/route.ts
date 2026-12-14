import { and, asc, gte, inArray, lte } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { classSessions } from "@/db/schema";
import { isConfirmedClass, listMyClasses, todaySgt } from "@/lib/lms";
import { mobileUser, unauthorised } from "@/lib/mobile-auth";
import { classProgress } from "@/lib/progress";

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Sessions of the user's confirmed classes (as the Student and Teacher Calendars) between ?from and ?to (YYYY-MM-DD, SGT); default today + 30 days. */
export async function GET(req: Request) {
  const user = await mobileUser(req);
  if (!user) return unauthorised();
  const q = new URL(req.url).searchParams;
  const from = DAY.test(q.get("from") ?? "") ? q.get("from")! : todaySgt();
  const plus30 = new Date(new Date(`${from}T00:00:00Z`).getTime() + 30 * 86400e3).toISOString().slice(0, 10);
  const to = DAY.test(q.get("to") ?? "") ? q.get("to")! : plus30;

  const mine = (await listMyClasses(user)).filter((c) => isConfirmedClass(c.status));
  if (!mine.length) return NextResponse.json({ from, to, sessions: [] });
  const byId = new Map(mine.map((c) => [c.id, c]));
  const rows = await db
    .select()
    .from(classSessions)
    .where(and(inArray(classSessions.classId, [...byId.keys()]), gte(classSessions.sessionDate, from), lte(classSessions.sessionDate, to)))
    .orderBy(asc(classSessions.sessionDate), asc(classSessions.startTime), asc(classSessions.id))
    .limit(500);
  const classIds = [...new Set(rows.map((r) => r.classId))];
  const progress = new Map(await Promise.all(classIds.map(async (id) => [id, await classProgress(id, byId.get(id)!.courseId, null)] as const)));

  return NextResponse.json({
    from,
    to,
    sessions: rows.map((s) => {
      const c = byId.get(s.classId)!;
      const p = progress.get(s.classId)!;
      const moduleNo = p.moduleOfSession.get(s.id) ?? null;
      return {
        id: s.id,
        classId: s.classId,
        classTitle: c.title || c.courseTitle,
        runCode: c.runCode,
        date: s.sessionDate,
        startTime: s.startTime,
        endTime: s.endTime,
        title: s.title,
        moduleNo,
        moduleTitle: p.modules.find((m) => m.no === moduleNo)?.title ?? null,
        meetingUrl: c.meetingUrl,
      };
    }),
  });
}

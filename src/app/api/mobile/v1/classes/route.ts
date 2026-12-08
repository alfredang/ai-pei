import { NextResponse } from "next/server";
import { listMyClasses } from "@/lib/lms";
import { mobileUser, unauthorised } from "@/lib/mobile-auth";
import { classProgress } from "@/lib/progress";

/** The user's classes in their current view, each with its module progress in brief. */
export async function GET(req: Request) {
  const user = await mobileUser(req);
  if (!user) return unauthorised();
  const rows = await listMyClasses(user);
  const classes = await Promise.all(
    rows.map(async (c) => {
      const p = await classProgress(c.id, c.courseId, user.activeRole === "student" ? user.id : null);
      const current = p.modules.find((m) => m.state === "current") ?? null;
      return {
        id: c.id,
        runCode: c.runCode,
        title: c.title || c.courseTitle,
        courseTitle: c.courseTitle,
        status: c.status,
        mode: c.mode,
        startDate: c.startDate,
        endDate: c.endDate,
        schedule: c.schedule,
        meetingUrl: c.meetingUrl,
        percent: p.percent,
        totalSessions: p.totalSessions,
        heldSessions: p.heldSessions,
        modulesDone: p.modules.filter((m) => m.id !== 0 && m.state === "done").length,
        modulesTotal: p.modules.filter((m) => m.id !== 0).length,
        currentModule: current ? { no: current.no, title: current.title } : null,
      };
    }),
  );
  return NextResponse.json({ view: user.activeRole, classes });
}

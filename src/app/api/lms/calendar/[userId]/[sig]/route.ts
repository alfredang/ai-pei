import { and, asc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { classMembers, classSessions, classes, courses, users } from "@/db/schema";
import { calendarFeed, calendarFeedSigValid } from "@/lib/class-links";
import { normaliseRoles, overseesAllClasses } from "@/lib/roles";
import { requestOrigin } from "@/lib/request-origin";
import { isConfirmedClass } from "@/lib/lms";

export const dynamic = "force-dynamic";

/**
 * A member's class sessions as an iCalendar feed, for "Add by URL" in Google
 * Calendar (or Apple / Outlook). The signed path stands in for a sign-in,
 * because calendar apps fetch it without cookies. It carries only session
 * times, class names and the live class link. A student or teacher gets their
 * confirmed classes only, as on the Student and Teacher Calendars.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ userId: string; sig: string }> }) {
  const { userId: rawId, sig: rawSig } = await params;
  const userId = Number(rawId);
  const sig = rawSig.replace(/\.ics$/, "");
  if (!Number.isInteger(userId) || !calendarFeedSigValid(userId, sig)) return new Response("Not found", { status: 404 });
  const [user] = await db.select({ id: users.id, roles: users.roles }).from(users).where(eq(users.id, userId)).limit(1);
  if (!user) return new Response("Not found", { status: 404 });

  const all = overseesAllClasses(normaliseRoles(user.roles));
  const memberOf = all
    ? []
    : await db
        .select({ classId: classMembers.classId })
        .from(classMembers)
        .where(and(eq(classMembers.userId, userId), inArray(classMembers.status, ["enrolled", "completed"])));
  const ids = memberOf.map((m) => m.classId);
  const rows =
    all || ids.length
      ? await db
          .select({ s: classSessions, cls: classes, courseTitle: courses.title })
          .from(classSessions)
          .innerJoin(classes, eq(classes.id, classSessions.classId))
          .innerJoin(courses, eq(courses.id, classes.courseId))
          .where(all ? undefined : inArray(classSessions.classId, ids))
          .orderBy(asc(classSessions.sessionDate), asc(classSessions.startTime))
      : [];

  const body = calendarFeed(
    rows
      .filter((r) => (all ? r.cls.status !== "cancelled" : isConfirmedClass(r.cls.status)))
      .map((r) => ({
        id: r.s.id,
        classId: r.cls.id,
        sessionDate: r.s.sessionDate,
        startTime: r.s.startTime,
        endTime: r.s.endTime,
        title: r.s.title,
        classTitle: r.cls.title ?? r.courseTitle,
        runCode: r.cls.runCode,
        meetingUrl: r.cls.meetingUrl,
      })),
    await requestOrigin(),
    "Tertiary Infotech Academy classes",
  );
  return new Response(body, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="tertiary-infotech-academy-classes.ics"',
      "Cache-Control": "private, max-age=300",
    },
  });
}

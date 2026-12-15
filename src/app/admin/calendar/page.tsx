import { eq, ne } from "drizzle-orm";
import { db } from "@/db";
import { classes, courses } from "@/db/schema";
import { requireStaff } from "@/lib/admin-role";
import { todaySgt } from "@/lib/lms";
import { APP_REVIEW_COURSE_SLUG } from "@/lib/review-login";
import { CalendarSyncLinks } from "@/components/portal/CalendarSyncLinks";
import { ClassCalendar } from "@/components/portal/ClassCalendar";
import { loadCalendar } from "@/lib/calendar";
import { parseDay, parseView, rangeFor } from "@/lib/calendar-dates";

export const metadata = { title: "Admin Calendar" };

/**
 * The Admin Calendar (Admin, Principal), in ai-lms-tms's format: every class,
 * Confirmed, Pending and Cancelled, past, current and upcoming, with each
 * class's details, assigned teachers and students with their Enrolment IDs.
 */
export default async function AdminCalendarPage({ searchParams }: { searchParams: Promise<{ view?: string; d?: string }> }) {
  const user = await requireStaff(["admin", "principal"]);
  const sp = await searchParams;
  const today = todaySgt();
  const view = parseView(sp.view);
  const day = parseDay(sp.d, today);

  // The app-store review demo is not a real class.
  const rows = await db
    .select({
      id: classes.id,
      courseId: classes.courseId,
      runCode: classes.runCode,
      title: classes.title,
      mode: classes.mode,
      venue: classes.venue,
      meetingUrl: classes.meetingUrl,
      status: classes.status,
      courseTitle: courses.title,
      courseCode: courses.courseCode,
    })
    .from(classes)
    .innerJoin(courses, eq(courses.id, classes.courseId))
    .where(ne(courses.slug, APP_REVIEW_COURSE_SLUG));
  const { events, classes: calClasses } = await loadCalendar(rows, rangeFor(view, day), { href: (id) => `/admin/classes/${id}`, people: "admin" });

  return (
    <ClassCalendar
      kind="admin"
      heading="Admin Calendar"
      basePath="/admin/calendar"
      view={view}
      day={day}
      today={today}
      events={events}
      classes={calClasses}
      tools={<CalendarSyncLinks userId={Number(user.id)} />}
      note="Every class, confirmed, pending and cancelled, in Singapore time (SGT). Pending = scheduled, not yet confirmed; confirmed includes ongoing and completed."
    />
  );
}

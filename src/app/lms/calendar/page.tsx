import { redirect } from "next/navigation";
import { isConfirmedClass, listMyClasses, plural, requirePortalUser, todaySgt } from "@/lib/lms";
import { CalendarSyncLinks } from "@/components/portal/CalendarSyncLinks";
import { ClassCalendar } from "@/components/portal/ClassCalendar";
import { loadCalendar } from "@/lib/calendar";
import { parseDay, parseView, rangeFor } from "@/lib/calendar-dates";
import { getCurrentUser } from "@/lib/session";
import { overseesAllClasses } from "@/lib/roles";

export async function generateMetadata() {
  const user = await getCurrentUser();
  return { title: user?.activeRole === "teacher" ? "Teacher Calendar" : "Student Calendar" };
}

/**
 * The Student Calendar and the Teacher Calendar (ai-lms-tms format): the user's
 * own confirmed classes (confirmed, ongoing, completed), past, current and
 * upcoming. The Teacher Calendar also lists each class's students (as the class
 * roster: name, status, email, phone). Admin and Principal use the Admin
 * Calendar, which shows every status.
 */
export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ view?: string; d?: string }> }) {
  const user = await requirePortalUser("/lms/calendar");
  if ((user.activeRole === "admin" || user.activeRole === "principal") && overseesAllClasses(user.roles)) redirect("/admin/calendar");
  const isTeacher = user.activeRole === "teacher";
  const sp = await searchParams;
  const today = todaySgt();
  const view = parseView(sp.view);
  const day = parseDay(sp.d, today);

  const allMine = await listMyClasses(user);
  const mine = allMine.filter((c) => isConfirmedClass(c.status));
  const awaiting = allMine.filter((c) => c.status === "scheduled").length;
  const { events, classes } = await loadCalendar(mine, rangeFor(view, day), { href: (id) => `/lms/classes/${id}`, ...(isTeacher ? { people: "teacher" as const } : {}) });

  const note = [
    `${isTeacher ? "The confirmed classes you teach" : "Your confirmed classes"}, past, current and upcoming, in Singapore time (SGT).`,
    awaiting > 0 ? `${plural(awaiting, "class", "classes")} awaiting confirmation will appear once the school confirms ${awaiting === 1 ? "it" : "them"}.` : "",
  ].join(" ");

  return (
    <div className="grid gap-4">
      <ClassCalendar
        kind={isTeacher ? "teacher" : "personal"}
        heading={isTeacher ? "Teacher Calendar" : "Student Calendar"}
        basePath="/lms/calendar"
        view={view}
        day={day}
        today={today}
        events={events}
        classes={classes}
        note={note.trim()}
        tools={<CalendarSyncLinks userId={user.id} />}
      />
      {mine.length === 0 && <p className="text-(--color-muted)">You have no confirmed classes yet.</p>}
    </div>
  );
}

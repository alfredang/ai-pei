import { redirect } from "next/navigation";
import { isConfirmedClass, listMyClasses, plural, requirePortalUser, todaySgt } from "@/lib/lms";
import { calendarFeedPath } from "@/lib/class-links";
import { requestOrigin } from "@/lib/request-origin";
import { CopyLinkButton } from "@/components/portal/CopyLinkButton";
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

  // Calendar apps fetch the feed without a sign-in, so it is a signed link of the user's own.
  const feedUrl = `${await requestOrigin()}${calendarFeedPath(user.id)}.ics`;
  const webcal = feedUrl.replace(/^https?:/, "webcal:");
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
      />
      {mine.length === 0 && <p className="text-(--color-muted)">You have no confirmed classes yet.</p>}

      <section className="portal-panel p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="max-w-2xl">
          <h2 className="font-display font-semibold">Sync with Google Calendar</h2>
          <p className="text-sm text-(--color-muted)">
            Subscribe once and every session, with its live class link, appears in your own calendar and stays up to date. Keep the link private: it shows your class times.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href={`https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}`} target="_blank" rel="noopener noreferrer" className="portal-btn-sm">Add to Google Calendar</a>
          <a href={webcal} className="portal-btn-ghost">Apple or Outlook</a>
          <CopyLinkButton value={feedUrl} label="Copy calendar link" />
        </div>
      </section>
    </div>
  );
}

import Link from "next/link";
import { and, asc, gte, inArray, lte } from "drizzle-orm";
import { db } from "@/db";
import { classSessions } from "@/db/schema";
import { formatDate, listMyClasses, requirePortalUser, todaySgt } from "@/lib/lms";
import { calendarFeedPath } from "@/lib/class-links";
import { requestOrigin } from "@/lib/request-origin";
import { CopyLinkButton } from "@/components/portal/CopyLinkButton";
import { classProgress } from "@/lib/progress";

export const metadata = { title: "My Calendar" };

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function monthBounds(m: string) {
  const [y, mo] = m.split("-").map(Number);
  const days = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  const pad = (n: number) => String(n).padStart(2, "0");
  return { y, mo, days, first: `${y}-${pad(mo)}-01`, last: `${y}-${pad(mo)}-${pad(days)}` };
}

function shiftMonth(m: string, by: number): string {
  const [y, mo] = m.split("-").map(Number);
  const d = new Date(Date.UTC(y, mo - 1 + by, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const user = await requirePortalUser("/lms/calendar");
  const sp = await searchParams;
  const today = todaySgt();
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.m ?? "") ? sp.m! : today.slice(0, 7);
  const { y, mo, days, first, last } = monthBounds(month);

  const myClasses = await listMyClasses(user);
  const byClass = new Map(myClasses.map((c) => [c.id, c]));
  const sessions = myClasses.length
    ? await db
        .select()
        .from(classSessions)
        .where(
          and(
            inArray(classSessions.classId, myClasses.map((c) => c.id)),
            gte(classSessions.sessionDate, first),
            lte(classSessions.sessionDate, last),
          ),
        )
        .orderBy(asc(classSessions.sessionDate), asc(classSessions.startTime))
    : [];
  // Which module each session belongs to, and the modules that run in this month.
  const progress = new Map(
    await Promise.all(myClasses.map(async (c) => [c.id, await classProgress(c.id, c.courseId, user.activeRole === "student" ? user.id : null)] as const)),
  );
  const moduleNo = (s: { id: number; classId: number }) => progress.get(s.classId)?.moduleOfSession.get(s.id) ?? 0;
  const monthModules = myClasses.flatMap((c) =>
    (progress.get(c.id)?.modules ?? [])
      .filter((m) => m.start && m.end && m.start <= last && m.end >= first)
      .map((m) => ({ classId: c.id, classTitle: c.title ?? c.courseTitle, ...m })),
  );
  const byDay = new Map<string, typeof sessions>();
  for (const s of sessions) byDay.set(s.sessionDate, [...(byDay.get(s.sessionDate) ?? []), s]);

  // Monday-first grid: blanks before the 1st.
  const lead = (new Date(Date.UTC(y, mo - 1, 1)).getUTCDay() + 6) % 7;
  const cells: (string | null)[] = [
    ...Array.from({ length: lead }, () => null),
    ...Array.from({ length: days }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`),
  ];
  while (cells.length % 7) cells.push(null);
  // Calendar apps fetch the feed without a sign-in, so it is a signed link of the user's own.
  const feedUrl = `${await requestOrigin()}${calendarFeedPath(user.id)}.ics`;
  const webcal = feedUrl.replace(/^https?:/, "webcal:");
  const title = new Date(Date.UTC(y, mo - 1, 1)).toLocaleDateString("en-SG", { month: "long", year: "numeric", timeZone: "UTC" });

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-[clamp(1.4rem,2.3vw,1.9rem)] font-bold">My Calendar</h1>
          <p className="text-(--color-muted)">Live sessions of your classes by module, in Singapore time (SGT).</p>
        </div>
        <nav className="flex items-center gap-2" aria-label="Month">
          <Link href={`/lms/calendar?m=${shiftMonth(month, -1)}`} className="portal-btn-ghost" aria-label="Previous month">‹</Link>
          <span className="font-display font-semibold min-w-[10rem] text-center">{title}</span>
          <Link href={`/lms/calendar?m=${shiftMonth(month, 1)}`} className="portal-btn-ghost" aria-label="Next month">›</Link>
          {month !== today.slice(0, 7) && <Link href="/lms/calendar" className="portal-btn-sm">Today</Link>}
        </nav>
      </div>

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

      {monthModules.length > 0 && (
        <section className="portal-panel p-4" aria-label="Modules this month">
          <h2 className="font-display font-semibold">Modules this month</h2>
          <ul className="mt-2 grid gap-1.5 text-sm">
            {monthModules.map((m) => (
              <li key={`${m.classId}-${m.id}`} className="flex flex-wrap items-baseline gap-x-2">
                <span className="module-tag" data-m={m.id === 0 ? 0 : ((m.no - 1) % 5) + 1}>M{m.no}</span>
                <Link href={`/lms/classes/${m.classId}`} className="font-semibold hover:text-(--color-cyan)">{m.title}</Link>
                <span className="text-(--color-muted)">
                  {formatDate(m.start)} to {formatDate(m.end)} · {m.held} of {m.total} sessions held
                  {m.state === "done" ? " · completed" : ""}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Month grid (tablet and up) */}
      <div className="portal-panel overflow-hidden hidden md:block">
        <div className="grid grid-cols-7 border-b border-(--color-border) text-xs font-semibold text-(--color-muted)">
          {WEEKDAYS.map((d) => <div key={d} className="px-2 py-2">{d}</div>)}
        </div>
        <div className="grid grid-cols-7">
          {cells.map((day, i) => (
            <div key={i} className={`min-h-[6.5rem] border-b border-r border-(--color-border) p-1.5 ${day ? "" : "bg-(--color-bg)"}`}>
              {day && (
                <>
                  <div className={`text-xs font-semibold ${day === today ? "text-(--color-cyan)" : "text-(--color-muted)"}`}>
                    {Number(day.slice(8))}{day === today ? " · Today" : ""}
                  </div>
                  <ul className="mt-1 grid gap-1">
                    {(byDay.get(day) ?? []).map((s) => {
                      const c = byClass.get(s.classId);
                      return (
                        <li key={s.id}>
                          <Link href={`/lms/classes/${s.classId}`} className="block rounded px-1.5 py-1 text-xs leading-snug bg-(--color-cyan)/10 hover:bg-(--color-cyan)/20" title={c?.title ?? c?.courseTitle ?? ""}>
                            {moduleNo(s) > 0 && <span className="module-tag mr-1" data-m={((moduleNo(s) - 1) % 5) + 1}>M{moduleNo(s)}</span>}
                            <span className="font-semibold">{s.startTime ?? ""}</span> <span className="line-clamp-2">{s.title ?? c?.title ?? c?.courseTitle}</span>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Agenda (phones, and as a list everywhere) */}
      <section className="portal-panel overflow-hidden md:hidden">
        {sessions.length === 0 ? (
          <p className="p-5 text-(--color-muted)">No sessions this month.</p>
        ) : (
          <ul className="divide-y divide-(--color-border)">
            {sessions.map((s) => {
              const c = byClass.get(s.classId);
              return (
                <li key={s.id} className="p-4">
                  <div className="font-semibold">{formatDate(s.sessionDate)}{s.startTime ? `, ${s.startTime}–${s.endTime ?? ""} SGT` : ""}</div>
                  <Link href={`/lms/classes/${s.classId}`} className="portal-link">{c?.title ?? c?.courseTitle}</Link>
                  {s.title && (
                    <div className="text-sm text-(--color-muted)">
                      {moduleNo(s) > 0 && <span className="module-tag mr-1" data-m={((moduleNo(s) - 1) % 5) + 1}>M{moduleNo(s)}</span>}
                      {s.title}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
      {myClasses.length === 0 && <p className="text-(--color-muted)">You have no classes yet.</p>}
    </div>
  );
}

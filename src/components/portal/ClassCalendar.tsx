"use client";

/**
 * The Student, Teacher and Admin Calendars, in ai-lms-tms's calendar format
 * (MyCalendarView and the Admin Calendar): Prev / Today / Next, Day / Week /
 * Month, a Monday-first month grid with one chip per session coloured by class
 * status, "+N more", and a pop-up with each class's details and a "Go to class"
 * button: clicking a session opens that session, clicking a day opens the day. The Admin
 * Calendar adds the status, teacher and search filters, a day view as a table
 * with each class's students, and the students and assigned teachers in the
 * pop-up. The Teacher Calendar shows each class's students and teachers in the
 * pop-up and the day view, without Enrolment IDs or contracts. Every calendar marks Singapore
 * public holidays (src/lib/public-holidays.ts). Data comes from the page (src/lib/calendar.ts); navigation is by link,
 * so filters stay set while moving between days and months.
 */
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { HiCalendar } from "react-icons/hi2";
import type { CalClass, CalEvent, CalStudent } from "@/lib/calendar";
import type { CalendarStatusGroup } from "@/lib/lms";
import { CAL_VIEWS, longDate, monthGrid, shift, titleFor, weekDays, type CalView } from "@/lib/calendar-dates";
import { publicHoliday } from "@/lib/public-holidays";

const STATUS: Record<CalendarStatusGroup, { label: string; symbol: string; chip: string; badge: string }> = {
  confirmed: {
    label: "Confirmed",
    symbol: "✓",
    chip: "border-(--ui-ok) text-(--ui-ok) bg-(--ui-ok)/10 hover:bg-(--ui-ok)/20",
    badge: "border-(--ui-ok)/40 text-(--ui-ok) bg-(--ui-ok)/10",
  },
  pending: {
    label: "Pending",
    symbol: "○",
    chip: "border-(--ui-warn) text-(--ui-warn) bg-(--ui-warn)/10 hover:bg-(--ui-warn)/20",
    badge: "border-(--ui-warn)/40 text-(--ui-warn) bg-(--ui-warn)/10",
  },
  cancelled: {
    label: "Cancelled",
    symbol: "✕",
    chip: "border-(--ui-bad) text-(--ui-bad) bg-(--ui-bad)/10 hover:bg-(--ui-bad)/20 line-through",
    badge: "border-(--ui-bad)/40 text-(--ui-bad) bg-(--ui-bad)/10",
  },
};
const GROUPS: CalendarStatusGroup[] = ["confirmed", "pending", "cancelled"];
const WEEKDAYS = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];
const NO_TEACHER = "__none";

const modeLabel = (mode: string) => (mode === "online" ? "Live online" : "In person");
const venueLabel = (c: CalClass) => c.venue ?? (c.mode === "online" ? "Online" : "Not set");
const timeLabel = (ev: CalEvent) => (ev.start ? `${ev.start}–${ev.end ?? ""}` : "");

function StatusBadge({ status }: { status: CalendarStatusGroup }) {
  const s = STATUS[status];
  return (
    <span className={`shrink-0 inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${s.badge}`}>
      <span aria-hidden>{s.symbol}</span>
      {s.label}
    </span>
  );
}

/** A public holiday's name, as a small label (calendar cells, day view, pop-up). */
function HolidayTag({ name }: { name: string }) {
  return (
    <span className="inline-flex max-w-full items-center gap-1 truncate rounded border border-(--color-purple)/40 bg-(--color-purple)/10 px-1.5 py-0.5 text-[11px] font-semibold text-(--color-purple)" title={`Public holiday: ${name}`}>
      <span aria-hidden>★</span>
      <span className="truncate">{name}</span>
    </span>
  );
}

function MeetLink({ url }: { url: string | null }) {
  return url ? (
    <a href={url} target="_blank" rel="noopener noreferrer" className="portal-link break-all">{url.replace(/^https?:\/\//, "")}</a>
  ) : (
    <span className="text-(--color-muted)">Not added yet</span>
  );
}

/** Course Run ID, course title and code, mode of teaching, venue and Google Meet link. */
function ClassFacts({ c, ev }: { c: CalClass; ev: CalEvent }) {
  const rows: [string, React.ReactNode][] = [
    ["Course Run ID", <span key="r" className="font-mono">{c.runCode}</span>],
    ["Course title", c.courseTitle],
    ["Course code", <span key="c" className="font-mono">{c.courseCode ?? "—"}</span>],
    ["Mode of teaching", modeLabel(c.mode)],
    ["Venue", venueLabel(c)],
    ["Google Meet", <MeetLink key="m" url={c.meetingUrl} />],
  ];
  return (
    <>
      <p className="mt-1 text-xs text-(--color-muted)">
        Day {ev.dayNumber}/{ev.totalDays}
        {ev.start ? ` · ${timeLabel(ev)} SGT` : ""}
        {ev.moduleNo > 0 ? ` · Module ${ev.moduleNo}` : ""}
        {ev.sessionTitle ? ` · ${ev.sessionTitle}` : ""}
      </p>
      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-(--color-muted)">{k}</dt>
            <dd className="min-w-0 break-words">{v}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}

/** `enrolment` (Admin Calendar only) adds the Enrolment ID and contract columns. */
function StudentsTable({ students, enrolment }: { students: CalStudent[]; enrolment: boolean }) {
  return (
    <div className="overflow-x-auto">
      <table className="admin-table">
        <thead>
          <tr><th>Name</th>{enrolment && <th>Enrolment ID</th>}<th>Status</th>{enrolment && <th>Contract</th>}<th>Email</th><th>Phone</th></tr>
        </thead>
        <tbody>
          {students.length === 0 ? (
            <tr><td colSpan={enrolment ? 6 : 4} className="text-(--color-muted)">No students registered yet.</td></tr>
          ) : (
            students.map((s) => (
              <tr key={s.email}>
                <td className="font-semibold">{s.name}</td>
                {enrolment && (
                  <td className="font-mono">
                    {s.enrolmentHref ? <Link href={s.enrolmentHref} className="portal-link">{s.enrolmentId}</Link> : <span className="text-(--color-muted)">No enrolment record</span>}
                  </td>
                )}
                <td className="capitalize">{s.memberStatus}</td>
                {enrolment && <td className="capitalize">{s.contractStatus ?? "none"}</td>}
                <td><a href={`mailto:${s.email}`} className="hover:text-(--color-cyan)">{s.email}</a></td>
                <td>{s.phone ? <a href={`tel:${s.phone.replace(/\s+/g, "")}`} className="hover:text-(--color-cyan)">{s.phone}</a> : "—"}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

const teacherNames = (c: CalClass) => (c.teachers?.length ? c.teachers.map((t) => t.name).join(", ") : "—");

/** Assigned teachers and the student table, for the Admin and Teacher Calendars. */
function ClassPeople({ c, enrolment }: { c: CalClass; enrolment: boolean }) {
  return (
    <div className="mt-3 grid gap-2">
      <p className="text-sm"><span className="text-(--color-muted)">Assigned teachers: </span>{teacherNames(c)}</p>
      <h4 className="text-sm font-semibold">Students ({c.students?.length ?? 0})</h4>
      <StudentsTable students={c.students ?? []} enrolment={enrolment} />
    </div>
  );
}

export function ClassCalendar({
  kind,
  heading,
  basePath,
  view,
  day,
  today,
  events,
  classes,
  note,
  tools,
}: {
  kind: "personal" | "teacher" | "admin";
  heading: string;
  basePath: string;
  view: CalView;
  day: string;
  today: string;
  events: CalEvent[];
  classes: CalClass[];
  note?: string;
  /** Buttons shown left of Day / Week / Month (the calendar subscribe links). */
  tools?: React.ReactNode;
}) {
  const admin = kind === "admin";
  const withPeople = admin || kind === "teacher";
  const [statuses, setStatuses] = useState<CalendarStatusGroup[]>(GROUPS);
  const [teacher, setTeacher] = useState("");
  const [q, setQ] = useState("");
  // The pop-up: one session (a chip was clicked) or every session of a day.
  const [popup, setPopup] = useState<{ date: string; eventId: number | null } | null>(null);

  useEffect(() => {
    if (!popup) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setPopup(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [popup]);

  const byClass = useMemo(() => new Map(classes.map((c) => [c.id, c])), [classes]);
  const teacherOptions = useMemo(
    () => [...new Map(classes.flatMap((c) => c.teachers ?? []).map((t) => [t.email, t.name])).entries()].sort((a, b) => a[1].localeCompare(b[1])),
    [classes],
  );
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return events.filter((ev) => {
      const c = byClass.get(ev.classId);
      if (!c) return false;
      if (!admin) return true;
      if (!statuses.includes(c.status)) return false;
      if (teacher === NO_TEACHER && c.teachers?.length) return false;
      if (teacher && teacher !== NO_TEACHER && !c.teachers?.some((t) => t.email === teacher)) return false;
      if (needle && !`${c.runCode} ${c.title} ${c.courseTitle} ${c.courseCode ?? ""}`.toLowerCase().includes(needle)) return false;
      return true;
    });
  }, [events, byClass, admin, statuses, teacher, q]);
  const byDate = useMemo(() => {
    const m = new Map<string, CalEvent[]>();
    for (const ev of shown) m.set(ev.date, [...(m.get(ev.date) ?? []), ev]);
    return m;
  }, [shown]);

  const href = (v: CalView, d: string) => `${basePath}?view=${v}&d=${d}`;
  const toggle = (g: CalendarStatusGroup) => setStatuses((s) => (s.includes(g) ? s.filter((x) => x !== g) : [...s, g]));
  const chipLabel = (ev: CalEvent) => {
    const c = byClass.get(ev.classId)!;
    return `${ev.start ? `${ev.start} ` : ""}${c.runCode} · ${c.title}`;
  };

  const Chip = ({ ev }: { ev: CalEvent }) => {
    const c = byClass.get(ev.classId)!;
    return (
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); setPopup({ date: ev.date, eventId: ev.id }); }}
        title={`${STATUS[c.status].label} · ${c.courseCode ?? ""} · ${c.courseTitle}\nRun ${c.runCode} · Day ${ev.dayNumber}/${ev.totalDays}${ev.start ? ` · ${timeLabel(ev)}` : ""}\n${modeLabel(c.mode)} · ${venueLabel(c)}`}
        className={`block w-full truncate rounded border px-1.5 py-0.5 text-left text-xs transition-colors ${STATUS[c.status].chip}`}
      >
        {chipLabel(ev)}
      </button>
    );
  };

  // ── Month ─────────────────────────────────────────────────────────────────
  // The week is the same grid with one row of taller cells and every session shown.
  const week = view === "week";
  const grid = week ? weekDays(day) : monthGrid(day);
  const month = day.slice(0, 7);
  const inView = (d: string) => week || d.startsWith(month);
  const renderGrid = () => (
    <>
      <div className="hidden md:block overflow-hidden rounded-lg border-2 border-(--color-border) bg-(--color-bg-elevated)">
        <div className="grid grid-cols-7">
          {WEEKDAYS.map((w) => (
            <div key={w} className="border border-(--color-border) bg-(--color-bg) px-2 py-2 text-xs font-semibold tracking-wide text-(--color-muted)">{w}</div>
          ))}
          {grid.map((d) => {
            const list = byDate.get(d) ?? [];
            const inMonth = inView(d);
            const holiday = publicHoliday(d);
            return (
              <div
                key={d}
                onClick={() => (list.length > 0 || holiday) && setPopup({ date: d, eventId: null })}
                className={`${week ? "min-h-[320px]" : "min-h-[104px]"} border border-(--color-border) px-1.5 py-1.5 ${holiday ? "bg-(--color-purple)/5" : inMonth ? "" : "bg-(--color-bg)"} ${list.length || holiday ? "cursor-pointer hover:bg-(--ui-row-hover)" : ""}`}
              >
                <span
                  className={`mb-1 inline-flex items-center justify-center text-sm ${
                    d === today ? "h-6 w-6 rounded-full bg-(--ui-btn) font-bold text-(--ui-btn-fg)" : inMonth ? "" : "text-(--color-muted)"
                  }`}
                >
                  {Number(d.slice(8))}
                </span>
                {holiday && <div className={`mb-1 ${inMonth ? "" : "opacity-60"}`}><HolidayTag name={holiday} /></div>}
                <div className="grid gap-1">
                  {(week ? list : list.slice(0, 3)).map((ev) => <Chip key={ev.id} ev={ev} />)}
                  {!week && list.length > 3 && (
                    <button type="button" onClick={(e) => { e.stopPropagation(); setPopup({ date: d, eventId: null }); }} className="px-1.5 text-left text-xs portal-link">
                      +{list.length - 3} more
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      {/* Phones: the month or week as a list of days */}
      <div className="md:hidden overflow-hidden rounded-lg border-2 border-(--color-border) bg-(--color-bg-elevated)">
        {grid.filter((d) => inView(d) && (byDate.has(d) || publicHoliday(d))).length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-(--color-muted)">No classes this {week ? "week" : "month"}.</p>
        ) : (
          <ul className="divide-y divide-(--color-border)">
            {grid.filter((d) => inView(d) && (byDate.has(d) || publicHoliday(d))).map((d) => (
              <li key={d} className="p-3">
                <button type="button" onClick={() => setPopup({ date: d, eventId: null })} className={`text-sm font-semibold ${d === today ? "text-(--color-cyan)" : ""}`}>
                  {longDate(d)}{d === today ? " · Today" : ""}
                </button>
                {publicHoliday(d) && <div className="mt-1"><HolidayTag name={publicHoliday(d)!} /></div>}
                <div className="mt-1.5 grid gap-1">{(byDate.get(d) ?? []).map((ev) => <Chip key={ev.id} ev={ev} />)}</div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );

  // ── Day ───────────────────────────────────────────────────────────────────
  const dayHoliday = publicHoliday(day);
  const renderDay = () => {
    const list = byDate.get(day) ?? [];
    if (list.length === 0) {
      return <div className="rounded-lg border-2 border-(--color-border) bg-(--color-bg-elevated) px-4 py-10 text-center text-sm text-(--color-muted)">{dayHoliday ? `Public holiday: ${dayHoliday}. No classes on this day.` : "No classes on this day."}</div>;
    }
    if (admin) {
      return (
        <div className="overflow-x-auto rounded-lg border-2 border-(--color-border) bg-(--color-bg-elevated)">
          <table className="admin-table text-[0.82rem] [&_td]:px-2.5 [&_th]:px-2.5">
            <thead>
              <tr>
                <th>Time</th><th>Course Run ID</th><th>Course title</th><th>Course code</th><th>Mode of teaching</th><th>Venue</th><th>Google Meet</th><th>Assigned teachers</th>
              </tr>
            </thead>
            <tbody>
              {list.map((ev) => {
                const c = byClass.get(ev.classId)!;
                return [
                  <tr key={ev.id}>
                    <td className="whitespace-nowrap">{timeLabel(ev) || "—"}</td>
                    <td>
                      <Link href={c.href} className="portal-link font-mono">{c.runCode}</Link>
                      <div className="mt-1"><StatusBadge status={c.status} /></div>
                    </td>
                    <td className="whitespace-normal min-w-[11rem]">
                      <div className="font-semibold">{c.title}</div>
                      {c.title !== c.courseTitle && <div className="text-xs text-(--color-muted)">{c.courseTitle}</div>}
                      <div className="text-xs text-(--color-muted)">Day {ev.dayNumber}/{ev.totalDays}{ev.sessionTitle ? ` · ${ev.sessionTitle}` : ""}</div>
                    </td>
                    <td className="font-mono">{c.courseCode ?? "—"}</td>
                    <td className="whitespace-normal">{modeLabel(c.mode)}</td>
                    <td className="whitespace-normal">{venueLabel(c)}</td>
                    <td>
                      {c.meetingUrl ? (
                        <a href={c.meetingUrl} target="_blank" rel="noopener noreferrer" className="portal-link" title={c.meetingUrl}>Join Meet</a>
                      ) : (
                        <span className="text-(--color-muted)">Not added yet</span>
                      )}
                    </td>
                    <td className="whitespace-normal">{teacherNames(c)}</td>
                  </tr>,
                  <tr key={`${ev.id}-students`}>
                    <td colSpan={8} className="py-2">
                      <details>
                        <summary className="cursor-pointer text-sm text-(--color-muted)">Students ({c.students?.length ?? 0}) — {c.runCode}</summary>
                        <div className="mt-2"><StudentsTable students={c.students ?? []} enrolment /></div>
                      </details>
                    </td>
                  </tr>,
                ];
              })}
            </tbody>
          </table>
        </div>
      );
    }
    return (
      <div className="overflow-hidden rounded-lg border-2 border-(--color-border) bg-(--color-bg-elevated)">
        <ul className="divide-y divide-(--color-border)">
          {list.map((ev) => {
            const c = byClass.get(ev.classId)!;
            return (
              <li key={ev.id} className="px-4 py-3">
                <div className="flex items-start justify-between gap-3">
                  <Link href={c.href} className="font-semibold hover:text-(--color-cyan)">{c.courseCode ? `${c.courseCode} · ` : ""}{c.title}</Link>
                  <StatusBadge status={c.status} />
                </div>
                <ClassFacts c={c} ev={ev} />
                {withPeople && <ClassPeople c={c} enrolment={false} />}
              </li>
            );
          })}
        </ul>
      </div>
    );
  };

  const popupEvents = popup ? (byDate.get(popup.date) ?? []).filter((ev) => popup.eventId === null || ev.id === popup.eventId) : [];

  return (
    <div className="grid gap-4">
      <div className="flex items-center gap-2">
        <HiCalendar aria-hidden className="size-6 text-(--color-cyan)" />
        <h1 className="page-title">{heading}</h1>
      </div>
      {note && <p className="-mt-2 text-sm text-(--color-muted)">{note}</p>}

      {/* Toolbar: Prev / Today / Next · title · Day / Week / Month */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Link href={href(view, shift(view, day, -1))} className="portal-btn-ghost">← Prev</Link>
          <Link href={href(view, today)} className="portal-btn-ghost">Today</Link>
          <Link href={href(view, shift(view, day, 1))} className="portal-btn-ghost">Next →</Link>
          <h2 className="ml-2 font-display text-lg font-bold">{titleFor(view, day)}</h2>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {tools && <div className="flex flex-wrap items-center gap-1.5">{tools}</div>}
          <div className="flex items-center gap-1.5" role="group" aria-label="View">
            {CAL_VIEWS.map((v) => (
              <Link key={v} href={href(v, day)} aria-current={v === view ? "page" : undefined} className={v === view ? "portal-btn-sm" : "portal-btn-ghost"}>
                {v[0].toUpperCase() + v.slice(1)}
              </Link>
            ))}
          </div>
        </div>
      </div>

      {admin ? (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-(--color-muted)">Status:</span>
          {GROUPS.map((g) => (
            <button
              key={g}
              type="button"
              aria-pressed={statuses.includes(g)}
              onClick={() => toggle(g)}
              className={`rounded border px-2.5 py-1 text-xs font-semibold uppercase tracking-wide ${statuses.includes(g) ? STATUS[g].badge : "border-(--color-border) text-(--color-muted)"}`}
            >
              {STATUS[g].symbol} {STATUS[g].label}
            </button>
          ))}
          <select value={teacher} onChange={(e) => setTeacher(e.target.value)} className="portal-input ml-auto min-h-[36px] w-auto" aria-label="Teacher">
            <option value="">All teachers</option>
            {teacherOptions.map(([email, name]) => <option key={email} value={email}>{name}</option>)}
            <option value={NO_TEACHER}>No teacher assigned</option>
          </select>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search title / run ID / code…" className="portal-input min-h-[36px] w-full sm:w-64" aria-label="Search classes" />
          <span className="basis-full"><HolidayTag name="Singapore public holiday" /></span>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2 text-xs" aria-label="Legend">
          <StatusBadge status="confirmed" />
          <span className="text-(--color-muted)">Only confirmed classes are shown.</span>
          <HolidayTag name="Singapore public holiday" />
        </div>
      )}

      {view === "day" && dayHoliday && (byDate.get(day)?.length ?? 0) > 0 && (
        <p className="flex flex-wrap items-center gap-2 text-sm"><HolidayTag name={dayHoliday} /><span className="text-(--color-muted)">Public holiday, with classes scheduled.</span></p>
      )}
      {view !== "day" && renderGrid()}
      {view === "day" && renderDay()}

      {popup && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setPopup(null)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label={longDate(popup.date)}
            className={`max-h-[85vh] w-full overflow-auto rounded-lg border-2 border-(--color-border) bg-(--color-bg-elevated) shadow-xl ${admin ? "max-w-4xl" : withPeople ? "max-w-3xl" : "max-w-lg"}`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 flex items-center justify-between gap-3 border-b border-(--color-border) bg-(--color-bg-elevated) px-4 py-3">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <h3 className="font-semibold">{longDate(popup.date)}</h3>
                {publicHoliday(popup.date) && <HolidayTag name={publicHoliday(popup.date)!} />}
              </div>
              <div className="flex items-center gap-2">
                <Link href={href("day", popup.date)} className="portal-btn-ghost" onClick={() => setPopup(null)}>Open day</Link>
                <button type="button" onClick={() => setPopup(null)} className="px-1 text-xl leading-none text-(--color-muted) hover:text-(--color-text)" aria-label="Close">×</button>
              </div>
            </div>
            {popupEvents.length === 0 && <p className="px-4 py-6 text-sm text-(--color-muted)">Public holiday. No classes on this day.</p>}
            <ul className="divide-y divide-(--color-border)">
              {popupEvents.map((ev) => {
                const c = byClass.get(ev.classId)!;
                return (
                  <li key={ev.id} className="px-4 py-3">
                    <div className="flex items-start justify-between gap-3">
                      <Link href={c.href} className="font-semibold hover:text-(--color-cyan)">{c.courseCode ? `${c.courseCode} · ` : ""}{c.title}</Link>
                      <StatusBadge status={c.status} />
                    </div>
                    <ClassFacts c={c} ev={ev} />
                    {withPeople && <ClassPeople c={c} enrolment={admin} />}
                    <div className="mt-3 flex justify-end">
                      <Link href={c.href} className="portal-btn-sm" onClick={() => setPopup(null)}>Go to class →</Link>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}

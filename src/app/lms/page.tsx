import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { HiArrowLeft, HiArrowRight, HiOutlineListBullet, HiOutlineSquares2X2 } from "react-icons/hi2";
import { classProgress } from "@/lib/progress";
import { issueEarnedCertificates } from "@/lib/certificates";
import { and, asc, eq, gte, inArray, lte } from "drizzle-orm";
import { db } from "@/db";
import { classMembers, classSessions, users } from "@/db/schema";
import { dateRange, formatDate, listMyClasses, requirePortalUser, todaySgt } from "@/lib/lms";
import { ROLE_LABELS } from "@/lib/roles";
import { ClassStatus } from "@/components/portal/StatusText";
import { ProcessSteps } from "@/components/portal/ProcessSteps";
import { studentEnrolmentSteps } from "@/lib/enrolment-steps";
import { COVER_VERSION } from "@/components/admin/CardParts";

type Row = Awaited<ReturnType<typeof listMyClasses>>[number];
type Phase = "current" | "upcoming" | "past";
const VIEWS = [
  { key: "all", label: "All Classes" },
  { key: "current", label: "Current Classes" },
  { key: "upcoming", label: "Upcoming Classes" },
  { key: "past", label: "Past Classes" },
] as const;
type View = (typeof VIEWS)[number]["key"];
type Layout = "grid" | "list";
/**
 * One card on My Classes. A course with modules runs as one class per module
 * (three modules, three classes), each with its own sessions, dates and phase;
 * a course without modules stays one card.
 */
type Unit = Row & {
  key: string;
  /** Names of the class's enrolled teachers. */
  teachers: string[];
  phase: Phase;
  moduleNo: number | null;
  moduleCount: number;
  moduleTitle: string | null;
  from: string | null;
  to: string | null;
  sessions: number;
  /** Sessions held so far (up to today, SGT). */
  held: number;
  /** The student's sessions attended (present or late); null for a teacher or oversight view. */
  attended: number | null;
};

/** Enrolled teachers' names per class. */
async function classTeachers(classIds: number[]): Promise<Map<number, string[]>> {
  const map = new Map<number, string[]>();
  if (classIds.length === 0) return map;
  const rows = await db
    .select({ classId: classMembers.classId, name: users.name })
    .from(classMembers)
    .innerJoin(users, eq(users.id, classMembers.userId))
    .where(and(inArray(classMembers.classId, classIds), eq(classMembers.role, "teacher"), eq(classMembers.status, "enrolled")))
    .orderBy(asc(classMembers.id));
  for (const r of rows) map.set(r.classId, [...(map.get(r.classId) ?? []), r.name ?? ""].filter(Boolean));
  return map;
}

/** Current, upcoming or past by the class dates in SGT, as in ai-lms-tms; completed and cancelled classes are past. */
function phaseOf(c: Row, today: string): Phase {
  if (c.status === "completed" || c.status === "cancelled") return "past";
  if (c.endDate && c.endDate < today) return "past";
  if (c.startDate && c.startDate > today) return "upcoming";
  if (!c.startDate) return c.status === "ongoing" ? "current" : "upcoming";
  return "current";
}

export default async function MyClassesPage({ searchParams }: { searchParams: Promise<{ view?: string; q?: string; layout?: string; course?: string }> }) {
  const user = await requirePortalUser("/lms");
  const sp = await searchParams;
  const list = await listMyClasses(user);
  const today = todaySgt();
  const teachersOf = await classTeachers(list.map((c) => c.id));
  const phased = list.map((c) => ({ ...c, phase: phaseOf(c, today), teachers: teachersOf.get(c.id) ?? [] }));
  const asStudent = user.activeRole === "student";
  const progressOf = new Map(await Promise.all(list.map(async (c) => [c.id, await classProgress(c.id, c.courseId, asStudent ? user.id : null)] as const)));
  const units: Unit[] = phased.flatMap((c): Unit[] => {
    const p = progressOf.get(c.id)!;
    const mods = p.modules.filter((m) => m.id !== 0 || m.total > 0);
    if (mods.length === 0) {
      return [{ ...c, key: `${c.id}`, moduleNo: null, moduleCount: 0, moduleTitle: null, from: c.startDate, to: c.endDate, sessions: p.totalSessions, held: p.heldSessions, attended: asStudent ? p.modules.reduce((t, m) => t + m.attended, 0) : null }];
    }
    return mods.map((m) => ({
      ...c,
      key: `${c.id}-${m.no}`,
      // A finished or cancelled class closes every module; otherwise the module's own sessions decide.
      phase: (c.phase === "past" || m.total === 0 ? c.phase : m.state === "done" ? "past" : m.state) as Phase,
      moduleNo: m.no,
      moduleCount: p.moduleCount,
      moduleTitle: m.title,
      from: m.start,
      to: m.end,
      sessions: m.total,
      held: m.held,
      attended: asStudent ? m.attended : null,
    }));
  });
  const counts = { current: 0, upcoming: 0, past: 0 };
  for (const u of units) counts[u.phase]++;
  // Classes still running or still to come: they feed the next-session card, the week and the timelines.
  const current = phased.filter((c) => c.phase !== "past");
  const view: View = VIEWS.some((v) => v.key === sp.view) ? (sp.view as View) : "all";
  const q = (sp.q ?? "").trim().toLowerCase();
  const shown = units
    .filter((c) => view === "all" || c.phase === view)
    .filter((c) => !q || [c.title, c.courseTitle, c.runCode, c.moduleTitle].some((f) => f?.toLowerCase().includes(q)));
  // Upcoming classes read soonest first; every other view keeps the newest class first, its modules in order.
  if (view === "upcoming") shown.sort((a, b) => (a.from ?? "9999").localeCompare(b.from ?? "9999"));
  const layout: Layout = sp.layout === "list" ? "list" : "grid";
  // My Classes opens on the certificate courses the user studies or teaches;
  // `?course=<slug>` opens one course's module classes.
  const course = units.find((u) => u.courseSlug === sp.course) ?? null;
  const courseUnits = course ? shown.filter((u) => u.courseSlug === course.courseSlug) : [];
  const courseCards = course ? [] : groupByCourse(shown, units);
  const tabHref = (v: View, l: Layout = layout, slug: string | null = course?.courseSlug ?? null) => {
    const p = new URLSearchParams();
    if (slug) p.set("course", slug);
    if (v !== "all") p.set("view", v);
    if (q) p.set("q", sp.q!.trim());
    if (l === "list") p.set("layout", "list");
    const s = p.toString();
    return s ? `/lms?${s}` : "/lms";
  };

  const [nextSession] = current.length
    ? await db
        .select()
        .from(classSessions)
        .where(and(inArray(classSessions.classId, current.map((c) => c.id)), gte(classSessions.sessionDate, todaySgt())))
        .orderBy(asc(classSessions.sessionDate), asc(classSessions.startTime))
        .limit(1)
    : [];
  // The week ahead, as a timetable: today and the next six days.
  const weekEnd = new Date(Date.parse(`${todaySgt()}T00:00:00Z`) + 6 * 86400000).toISOString().slice(0, 10);
  const week = current.length
    ? await db
        .select()
        .from(classSessions)
        .where(
          and(
            inArray(classSessions.classId, current.map((c) => c.id)),
            gte(classSessions.sessionDate, todaySgt()),
            lte(classSessions.sessionDate, weekEnd),
          ),
        )
        .orderBy(asc(classSessions.sessionDate), asc(classSessions.startTime))
    : [];
  const nextClass = nextSession ? current.find((c) => c.id === nextSession.classId) : null;
  const viewLabel = user.activeRole ? ROLE_LABELS[user.activeRole] : "";
  const enrolment = user.activeRole === "student" ? await studentEnrolmentSteps(Number(user.id)) : null;
  // Certificates a student has earned so far are issued on the way (progress shows on each card).
  if (asStudent) await Promise.all(current.map((c) => issueEarnedCertificates(c.id, user.id)));
  // Greet by title and first name ("Dr. Alfred"), never by the title alone.
  const parts = user.name.trim().split(/\s+/);
  const firstName = /^(dr|mr|mrs|ms|mdm|prof)\.?$/i.test(parts[0]) && parts[1] ? `${parts[0]} ${parts[1]}` : parts[0];

  return (
    <div className="grid gap-5">
      <div className="grid gap-4 lg:grid-cols-[1fr_minmax(20rem,26rem)] items-stretch">
        <div className="portal-panel p-5 flex flex-col justify-center">
          <h1 className="page-title">Welcome back, {firstName}</h1>
          <p className="mt-2 text-(--color-muted)">
            {list.length === 0
              ? "You have no classes yet. If you have a Course Run ID, register for the class on the LMS login page."
              : `${counts.current} current and ${counts.upcoming} upcoming ${counts.current + counts.upcoming === 1 ? "class" : "classes"} as ${viewLabel}. All classes are live online, in Singapore time (SGT).`}
          </p>
        </div>
        <div data-theme="dark" className="portal-panel p-5 bg-(--color-bg-elevated) relative overflow-hidden">
          <div className="portal-login-glow" aria-hidden />
          <div className="relative">
            <div className="text-sm text-(--color-muted)">Next live session</div>
            {nextSession && nextClass ? (
              <>
                <div className="mt-1 font-display text-xl font-bold">
                  {formatDate(nextSession.sessionDate)}
                  {nextSession.startTime ? `, ${nextSession.startTime}–${nextSession.endTime ?? ""} SGT` : ""}
                </div>
                <div className="mt-1 truncate">{nextClass.title ?? nextClass.courseTitle}</div>
                <div className="mt-4 flex flex-wrap gap-2">
                  {nextClass.meetingUrl && (
                    <a href={nextClass.meetingUrl} target="_blank" rel="noopener noreferrer" className="portal-btn inline-flex items-center px-4">
                      Join live class
                    </a>
                  )}
                  <Link href={`/lms/classes/${nextClass.id}`} className="portal-btn-ghost">Open class</Link>
                </div>
              </>
            ) : (
              <div className="mt-1 text-(--color-muted)">No upcoming sessions are scheduled.</div>
            )}
          </div>
        </div>
      </div>

      {enrolment && (
        <section className="portal-panel p-5" aria-labelledby="enrolment-steps">
          <h2 id="enrolment-steps" className="font-display text-lg font-semibold">Your enrolment</h2>
          <p className="mt-1 mb-4 text-sm text-(--color-muted)">{enrolment.course}</p>
          <ProcessSteps label="Your enrolment steps" steps={enrolment.steps} />
        </section>
      )}

      {current.length > 0 && (
        <section className="portal-panel overflow-hidden" aria-labelledby="this-week">
          <div className="px-5 py-3 border-b border-(--color-border) flex items-center justify-between">
            <h2 id="this-week" className="font-display text-lg font-semibold">This week</h2>
            <Link href="/lms/calendar" className="portal-link text-sm">Open calendar</Link>
          </div>
          {week.length === 0 ? (
            <p className="px-5 py-5 text-(--color-muted)">No live sessions in the next 7 days.</p>
          ) : (
            <ul className="divide-y divide-(--color-border)">
              {week.map((s) => {
                const c = current.find((x) => x.id === s.classId);
                return (
                  <li key={s.id} className="px-5 py-3 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-semibold">
                        {s.sessionDate === todaySgt() ? "Today" : new Date(`${s.sessionDate}T00:00:00Z`).toLocaleDateString("en-SG", { weekday: "long", timeZone: "UTC" })}
                        , {formatDate(s.sessionDate)}
                        {s.startTime ? ` · ${s.startTime}–${s.endTime ?? ""} SGT` : ""}
                      </div>
                      <div className="text-sm text-(--color-muted) truncate">{s.title ? `${s.title} · ` : ""}{c?.title ?? c?.courseTitle}</div>
                    </div>
                    <div className="flex gap-2">
                      {c?.meetingUrl && <a href={c.meetingUrl} target="_blank" rel="noopener noreferrer" className="portal-btn-sm">Join live class</a>}
                      <Link href={`/lms/classes/${s.classId}`} className="portal-btn-ghost">Open class</Link>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      <section aria-labelledby="my-classes" className="grid gap-4">
        <h2 id="my-classes" className="font-display text-xl font-semibold">{course ? "My Classes" : "My Courses"}</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          {(["current", "upcoming", "past"] as const).map((k) => (
            <Link
              key={k}
              href={tabHref(k)}
              aria-current={view === k ? "page" : undefined}
              className={`portal-panel p-5 text-center hover:border-(--color-cyan) ${view === k ? "border-(--color-cyan)" : ""}`}
            >
              <div className={`font-display text-4xl font-bold ${k === "past" ? "text-(--color-muted)" : "text-(--color-cyan)"}`}>{counts[k]}</div>
              <div className="mt-1 text-(--color-muted)">{VIEWS.find((v) => v.key === k)!.label}</div>
            </Link>
          ))}
        </div>

        {course && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <Link href={tabHref(view, layout, null)} className="portal-link inline-flex items-center gap-1.5 text-sm font-semibold">
                <HiArrowLeft aria-hidden className="h-4 w-4" /> All my courses
              </Link>
              <h3 className="mt-1 font-display text-lg font-bold leading-snug">{course.courseTitle}</h3>
            </div>
          </div>
        )}

        <ClassTable
          rows={courseUnits}
          courses={course ? null : courseCards}
          courseHref={(slug) => tabHref(view, layout, slug)}
          layout={layout}
          header={
            <div className="px-5 pt-2 border-b border-(--color-border) flex flex-wrap items-end justify-between gap-3">
              <nav className="portal-tabs border-b-0" aria-label="Filter classes">
                {VIEWS.map((v) => (
                  <Link key={v.key} href={tabHref(v.key)} aria-current={view === v.key ? "page" : undefined}>
                    {v.label}
                  </Link>
                ))}
              </nav>
              <form action="/lms" className="flex flex-wrap items-center gap-2 pb-2">
                {course && <input type="hidden" name="course" value={course.courseSlug} />}
                {view !== "all" && <input type="hidden" name="view" value={view} />}
                {layout === "list" && <input type="hidden" name="layout" value="list" />}
                <label htmlFor="class-search" className="sr-only">Search classes</label>
                <input id="class-search" name="q" type="search" defaultValue={sp.q ?? ""} placeholder="Search course, module or Course Run ID" className="portal-input w-64" />
                <button type="submit" className="portal-btn-sm">Search</button>
                <span className="inline-flex rounded-md border border-(--color-border) p-0.5" role="group" aria-label="Layout">
                  <Link href={tabHref(view, "grid")} aria-current={layout === "grid" ? "true" : undefined} aria-label="Card view" title="Card view" className={`p-1.5 rounded ${layout === "grid" ? "bg-(--color-bg-elevated) text-(--color-cyan)" : "text-(--color-muted)"}`}>
                    <HiOutlineSquares2X2 aria-hidden className="h-5 w-5" />
                  </Link>
                  <Link href={tabHref(view, "list")} aria-current={layout === "list" ? "true" : undefined} aria-label="List view" title="List view" className={`p-1.5 rounded ${layout === "list" ? "bg-(--color-bg-elevated) text-(--color-cyan)" : "text-(--color-muted)"}`}>
                    <HiOutlineListBullet aria-hidden className="h-5 w-5" />
                  </Link>
                </span>
              </form>
            </div>
          }
          empty={
            q
              ? `No ${course ? "classes" : "courses"} match your search.`
              : view === "all"
                ? course ? "No classes in this course yet." : "No courses yet."
                : `No ${VIEWS.find((v) => v.key === view)!.label.toLowerCase()}${course ? " in this course" : ""}.`
          }
        />
      </section>
    </div>
  );
}

/** One certificate course on My Courses: the user's module classes of that course, under the filters. */
type CourseCard = {
  slug: string;
  title: string;
  moduleCount: number;
  classes: number;
  shownClasses: number;
  runCodes: string[];
  phase: Phase;
  /** Every upcoming class of the course is confirmed. */
  confirmed: boolean;
  /** Mode of Training of the course's classes. */
  mode: string;
  teachers: string[];
  from: string | null;
  to: string | null;
  sessions: number;
  held: number;
  attended: number | null;
};

/**
 * The courses of the filtered classes, newest first as the classes are. A
 * course's figures cover all of the user's classes in it; `shownClasses` is
 * how many of them pass the current tab and search.
 */
function groupByCourse(shown: Unit[], all: Unit[]): CourseCard[] {
  const slugs = [...new Set(shown.map((u) => u.courseSlug))];
  return slugs.map((slug) => {
    const mine = all.filter((u) => u.courseSlug === slug);
    const froms = mine.map((u) => u.from).filter((d): d is string => !!d).sort();
    const tos = mine.map((u) => u.to).filter((d): d is string => !!d).sort();
    return {
      slug,
      title: mine[0].courseTitle,
      moduleCount: Math.max(...mine.map((u) => u.moduleCount)),
      classes: mine.length,
      shownClasses: shown.filter((u) => u.courseSlug === slug).length,
      runCodes: [...new Set(mine.map((u) => u.runCode))],
      phase: mine.some((u) => u.phase === "current") ? "current" : mine.some((u) => u.phase === "upcoming") ? "upcoming" : "past",
      confirmed: mine.filter((u) => u.phase === "upcoming").every((u) => u.status === "confirmed"),
      mode: [...new Set(mine.map((u) => trainingMode(u.mode)))].join(", "),
      teachers: [...new Set(mine.flatMap((u) => u.teachers))],
      from: froms[0] ?? null,
      to: tos[tos.length - 1] ?? null,
      sessions: mine.reduce((t, u) => t + u.sessions, 0),
      held: mine.reduce((t, u) => t + u.held, 0),
      attended: mine.some((u) => u.attended !== null) ? mine.reduce((t, u) => t + (u.attended ?? 0), 0) : null,
    };
  });
}

const COURSE_STATUS: Record<Phase, string> = { current: "ongoing", upcoming: "scheduled", past: "completed" };

/** An upcoming class shows Confirmed once an admin has confirmed it, else Scheduled. */
const upcomingStatus = (status: string) => (status === "confirmed" ? "confirmed" : "scheduled");

/** Mode of Training as shown to students: a live online class is Virtual. */
const trainingMode = (mode: string) => (mode === "online" ? "Virtual" : "In person");

function ClassTable({
  rows,
  courses,
  courseHref,
  layout,
  header,
  empty,
}: {
  rows: Unit[];
  courses: CourseCard[] | null;
  courseHref: (slug: string) => string;
  layout: Layout;
  header: ReactNode;
  empty: string;
}) {
  if (courses) {
    return (
      <section className="portal-panel overflow-hidden lms-card-row">
        {header}
        {courses.length === 0 ? (
          <p className="px-5 py-6 text-(--color-muted)">{empty}</p>
        ) : layout === "grid" ? (
          <ul className="p-5 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {courses.map((c) => (
              <CourseCardItem key={c.slug} c={c} href={courseHref(c.slug)} />
            ))}
          </ul>
        ) : (
          <div className="overflow-x-auto">
            <table className="portal-table">
              <thead>
                <tr>
                  <th>Course</th>
                  <th>Status</th>
                  <th>Modules</th>
                  <th>Dates</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {courses.map((c) => (
                  <tr key={c.slug}>
                    <td className="max-w-[28rem] truncate">
                      <Link href={courseHref(c.slug)} className="font-semibold hover:text-(--color-cyan)">{c.title}</Link>
                    </td>
                    <td><ClassStatus status={c.phase === "upcoming" && c.confirmed ? "confirmed" : COURSE_STATUS[c.phase]} /></td>
                    <td>{moduleLabel(c)}</td>
                    <td>{dateRange(c.from, c.to) || "To be confirmed"}</td>
                    <td className="text-right">
                      <Link href={courseHref(c.slug)} className="portal-btn-sm">View modules</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    );
  }
  return (
    <section className="portal-panel overflow-hidden lms-card-row">
      {header}
      {rows.length === 0 ? (
        <p className="px-5 py-6 text-(--color-muted)">{empty}</p>
      ) : layout === "grid" ? (
        <ul className="p-5 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map((c) => (
            <ClassCard key={c.key} c={c} />
          ))}
        </ul>
      ) : (
        <div className="overflow-x-auto">
          <table className="portal-table">
            <thead>
              <tr>
                <th>Class</th>
                <th>Status</th>
                <th>Course Run ID</th>
                <th>Dates</th>
                <th>Schedule</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.key}>
                  <td className="max-w-[28rem] truncate">
                    <Link href={unitHref(c)} className="font-semibold hover:text-(--color-cyan)">
                      {c.moduleTitle ?? c.title ?? c.courseTitle}
                    </Link>
                    {c.moduleTitle && <div className="text-xs text-(--color-muted) truncate">{c.title ?? c.courseTitle}</div>}
                  </td>
                  <td><ClassStatus status={unitStatus(c)} /></td>
                  <td className="font-mono">{c.runCode}</td>
                  <td>{dateRange(c.from, c.to) || "To be confirmed"}</td>
                  <td className="max-w-[16rem] truncate">{c.schedule ?? ""}</td>
                  <td className="text-right">
                    <div className="inline-flex gap-2">
                      {c.meetingUrl && c.phase !== "past" && (
                        <a href={c.meetingUrl} target="_blank" rel="noopener noreferrer" className="portal-btn-ghost">Join</a>
                      )}
                      <Link href={unitHref(c)} className="portal-btn-sm">Open class</Link>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

/** "2 of 5" modules: the user's module classes of the course against the course's modules. */
function moduleLabel(c: CourseCard): string {
  return c.moduleCount ? `${c.classes} of ${c.moduleCount}` : `${c.classes} ${c.classes === 1 ? "class" : "classes"}`;
}

/** One certificate course as a card with its course cover; it opens the course's module classes. */
function CourseCardItem({ c, href }: { c: CourseCard; href: string }) {
  const rows: [string, ReactNode][] = [
    ["Modules", moduleLabel(c)],
    ["Course Run ID", <span key="r" className="font-mono">{c.runCodes.length > 2 ? `${c.runCodes.slice(0, 2).join(", ")} +${c.runCodes.length - 2}` : c.runCodes.join(", ")}</span>],
    ["Live sessions", c.sessions || "To be scheduled"],
    ["Mode of Training", c.mode],
    [c.teachers.length > 1 ? "Teachers" : "Teacher", c.teachers.join(", ") || "To be assigned"],
    ["Status", <ClassStatus key="s" status={c.phase === "upcoming" && c.confirmed ? "confirmed" : COURSE_STATUS[c.phase]} />],
    ["Start date", c.from ? formatDate(c.from) : "To be confirmed"],
    ["End date", c.to ? formatDate(c.to) : "To be confirmed"],
  ];
  return (
    <li className="rounded-xl border border-(--color-border) bg-(--color-bg-elevated) overflow-hidden flex flex-col hover:border-(--color-cyan) transition-colors">
      <Link href={href} tabIndex={-1} aria-hidden className="block">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/api/course-cover/${encodeURIComponent(c.slug)}?style=midnight&v=${COVER_VERSION}`} alt="" width={1200} height={630} loading="lazy" className="w-full h-auto block" />
      </Link>
      <div className="p-5 flex-1 grid content-start gap-3">
        <Link href={href} className="font-display text-lg font-semibold leading-snug text-(--color-cyan) hover:underline">
          {c.title}
        </Link>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm items-center">
          {rows.map(([k, v]) => (
            <Fragment key={k}>
              <dt className="text-(--color-muted)">{k}</dt>
              <dd className="text-right font-semibold">{v}</dd>
            </Fragment>
          ))}
        </dl>
        <CardProgress sessions={c.sessions} held={c.held} attended={c.attended} label="Course progress" />
      </div>
      <div className="px-5 py-3 border-t border-(--color-border) flex items-center justify-between gap-2">
        <Link href={href} className="portal-link font-semibold">
          View modules{c.shownClasses !== c.classes ? ` (${c.shownClasses} shown)` : ""}
        </Link>
        <Link href={href} aria-label={`Open ${c.title}`} className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-(--color-cyan) text-[#fff]">
          <HiArrowRight aria-hidden className="h-5 w-5" />
        </Link>
      </div>
    </li>
  );
}

/** The progress bar on a course or module card: sessions held against the timetable (and the student's attendance). */
function CardProgress({ sessions, held, attended, label }: { sessions: number; held: number; attended: number | null; label: string }) {
  if (!sessions) return null;
  const pct = Math.round((Math.min(held, sessions) / sessions) * 100);
  return (
    <div className="grid gap-1.5 pt-3 border-t border-(--color-border)">
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span className="text-(--color-muted)">{label}</span>
        <span className="font-semibold tabular-nums">{held} of {sessions} sessions · {pct}%</span>
      </div>
      <div className="progress-track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={label}>
        <span style={{ width: `${pct}%` }} />
      </div>
      {attended !== null && held > 0 && <div className="text-xs text-(--color-muted)">You attended {attended} of {held} {held === 1 ? "session" : "sessions"} held</div>}
    </div>
  );
}

/** The class page of a card: a module's card opens the class scoped to that module. */
function unitHref(c: Unit): string {
  return `/lms/classes/${c.id}${c.moduleNo != null ? `?module=${c.moduleNo}` : ""}`;
}

/** A module's status from its own phase; a cancelled class stays cancelled. */
function unitStatus(c: Unit): string {
  if (c.moduleNo == null || c.status === "cancelled") return c.status;
  return c.phase === "past" ? "completed" : c.phase === "current" ? "ongoing" : upcomingStatus(c.status);
}

/** One class (or one module of a class) as a card with its course cover, as on the ai-mms My Classes page. */
function ClassCard({ c }: { c: Unit }) {
  const href = unitHref(c);
  const rows: [string, ReactNode][] = [
    ["Course Run ID", <span key="r" className="font-mono">{c.runCode}</span>],
    ["Live sessions", c.sessions || "To be scheduled"],
    ["Mode of Training", trainingMode(c.mode)],
    [c.teachers.length > 1 ? "Teachers" : "Teacher", c.teachers.join(", ") || "To be assigned"],
    ["Class status", <ClassStatus key="s" status={unitStatus(c)} />],
    ["Start date", c.from ? formatDate(c.from) : "To be confirmed"],
    ["End date", c.to ? formatDate(c.to) : "To be confirmed"],
  ];
  return (
    <li className="rounded-xl border border-(--color-border) bg-(--color-bg-elevated) overflow-hidden flex flex-col hover:border-(--color-cyan) transition-colors">
      <Link href={href} tabIndex={-1} aria-hidden className="relative block">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/api/course-cover/${encodeURIComponent(c.courseSlug)}?style=midnight${c.moduleNo != null ? `&module=${c.moduleNo}` : ""}&v=${COVER_VERSION}`} alt="" width={1200} height={630} loading="lazy" className="w-full h-auto block" />
        {c.moduleNo != null && (
          <span className="absolute right-3 top-3 rounded-full bg-[#fff] px-3 py-1 text-xs font-bold text-[#0f1d47] shadow">
            Module {c.moduleNo} of {c.moduleCount}
          </span>
        )}
      </Link>
      <div className="p-5 flex-1 grid content-start gap-3">
        <Link href={href} className="font-display text-lg font-semibold leading-snug text-(--color-cyan) hover:underline">
          {c.moduleTitle ?? c.title ?? c.courseTitle}
        </Link>
        {c.moduleTitle && <p className="text-sm font-medium -mt-1">{c.title ?? c.courseTitle}</p>}
        {c.schedule && <p className="text-sm text-(--color-muted)">{c.schedule}</p>}
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm items-center">
          {rows.map(([k, v]) => (
            <Fragment key={k}>
              <dt className="text-(--color-muted)">{k}</dt>
              <dd className="text-right font-semibold">{v}</dd>
            </Fragment>
          ))}
        </dl>
        <CardProgress sessions={c.sessions} held={c.held} attended={c.attended} label={c.moduleNo != null ? "Module progress" : "Class progress"} />
      </div>
      <div className="px-5 py-3 border-t border-(--color-border) flex items-center justify-between gap-2">
        <span className="flex items-center gap-4">
          <Link href={href} className="portal-link font-semibold">Open class</Link>
          <Link href={`${href}#lessons-card`} className="portal-link font-semibold">Lessons</Link>
        </span>
        <div className="flex items-center gap-2">
          {c.meetingUrl && (c.moduleNo == null ? c.phase !== "past" : c.phase === "current") && (
            <a href={c.meetingUrl} target="_blank" rel="noopener noreferrer" className="portal-btn-sm">Join</a>
          )}
          <Link href={href} aria-label={`Open ${c.moduleTitle ?? c.title ?? c.courseTitle}`} className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-(--color-cyan) text-[#fff]">
            <HiArrowRight aria-hidden className="h-5 w-5" />
          </Link>
        </div>
      </div>
    </li>
  );
}

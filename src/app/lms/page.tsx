import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { HiArrowRight, HiOutlineListBullet, HiOutlineSquares2X2 } from "react-icons/hi2";
import { ModuleTimeline } from "@/components/portal/ModuleTimeline";
import { classProgress } from "@/lib/progress";
import { issueEarnedCertificates } from "@/lib/certificates";
import { and, asc, gte, inArray, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { classSessions } from "@/db/schema";
import { dateRange, formatDate, listMyClasses, requirePortalUser, todaySgt } from "@/lib/lms";
import { ROLE_LABELS } from "@/lib/roles";
import { ClassStatus } from "@/components/portal/StatusText";
import { ProcessSteps } from "@/components/portal/ProcessSteps";
import { studentEnrolmentSteps } from "@/lib/enrolment-steps";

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

/** Current, upcoming or past by the class dates in SGT, as in ai-lms-tms; completed and cancelled classes are past. */
function phaseOf(c: Row, today: string): Phase {
  if (c.status === "completed" || c.status === "cancelled") return "past";
  if (c.endDate && c.endDate < today) return "past";
  if (c.startDate && c.startDate > today) return "upcoming";
  if (!c.startDate) return c.status === "ongoing" ? "current" : "upcoming";
  return "current";
}

export default async function MyClassesPage({ searchParams }: { searchParams: Promise<{ view?: string; q?: string; layout?: string }> }) {
  const user = await requirePortalUser("/lms");
  const sp = await searchParams;
  const list = await listMyClasses(user);
  const today = todaySgt();
  const phased = list.map((c) => ({ ...c, phase: phaseOf(c, today) }));
  const counts = { current: 0, upcoming: 0, past: 0 };
  for (const c of phased) counts[c.phase]++;
  // Classes still running or still to come: they feed the next-session card, the week and the timelines.
  const current = phased.filter((c) => c.phase !== "past");
  const view: View = VIEWS.some((v) => v.key === sp.view) ? (sp.view as View) : "all";
  const q = (sp.q ?? "").trim().toLowerCase();
  const shown = phased
    .filter((c) => view === "all" || c.phase === view)
    .filter((c) => !q || [c.title, c.courseTitle, c.runCode].some((f) => f?.toLowerCase().includes(q)));
  // Upcoming classes read soonest first; every other view keeps the newest first.
  if (view === "upcoming") shown.sort((a, b) => (a.startDate ?? "9999").localeCompare(b.startDate ?? "9999"));
  const layout: Layout = sp.layout === "list" ? "list" : "grid";
  const tabHref = (v: View, l: Layout = layout) => {
    const p = new URLSearchParams();
    if (v !== "all") p.set("view", v);
    if (q) p.set("q", sp.q!.trim());
    if (l === "list") p.set("layout", "list");
    const s = p.toString();
    return s ? `/lms?${s}` : "/lms";
  };

  const sessionCounts = new Map(
    shown.length
      ? (
          await db
            .select({ classId: classSessions.classId, n: sql<number>`count(*)::int` })
            .from(classSessions)
            .where(inArray(classSessions.classId, shown.map((c) => c.id)))
            .groupBy(classSessions.classId)
        ).map((r) => [r.classId, r.n])
      : [],
  );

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
  // The student's module timeline for each current class (certificates earned so far are issued on the way).
  const timelines =
    user.activeRole === "student"
      ? await Promise.all(
          current.map(async (c) => {
            await issueEarnedCertificates(c.id, user.id);
            return { id: c.id, title: c.title ?? c.courseTitle, progress: await classProgress(c.id, c.courseId, user.id) };
          }),
        )
      : [];
  // Greet by title and first name ("Dr. Alfred"), never by the title alone.
  const parts = user.name.trim().split(/\s+/);
  const firstName = /^(dr|mr|mrs|ms|mdm|prof)\.?$/i.test(parts[0]) && parts[1] ? `${parts[0]} ${parts[1]}` : parts[0];

  return (
    <div className="grid gap-5">
      <div className="grid gap-4 lg:grid-cols-[1fr_minmax(20rem,26rem)] items-stretch">
        <div className="portal-panel p-5 flex flex-col justify-center">
          <h1 className="font-display text-[clamp(1.5rem,2.4vw,2rem)] font-bold">Welcome back, {firstName}</h1>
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

      {timelines.map((t) => (
        <ModuleTimeline key={t.id} title={t.title} href={`/lms/classes/${t.id}`} progress={t.progress} student today={todaySgt()} />
      ))}

      <section aria-labelledby="my-classes" className="grid gap-4">
        <h2 id="my-classes" className="font-display text-xl font-semibold">My Classes</h2>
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

        <ClassTable
          rows={shown}
          layout={layout}
          sessionCounts={sessionCounts}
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
                {view !== "all" && <input type="hidden" name="view" value={view} />}
                {layout === "list" && <input type="hidden" name="layout" value="list" />}
                <label htmlFor="class-search" className="sr-only">Search classes</label>
                <input id="class-search" name="q" type="search" defaultValue={sp.q ?? ""} placeholder="Search title or Course Run ID" className="portal-input w-64" />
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
              ? "No classes match your search."
              : view === "all"
                ? "No classes yet."
                : `No ${VIEWS.find((v) => v.key === view)!.label.toLowerCase()}.`
          }
        />
      </section>
    </div>
  );
}

function ClassTable({
  rows,
  layout,
  sessionCounts,
  header,
  empty,
}: {
  rows: (Row & { phase: Phase })[];
  layout: Layout;
  sessionCounts: Map<number, number>;
  header: ReactNode;
  empty: string;
}) {
  return (
    <section className="portal-panel overflow-hidden lms-card-row">
      {header}
      {rows.length === 0 ? (
        <p className="px-5 py-6 text-(--color-muted)">{empty}</p>
      ) : layout === "grid" ? (
        <ul className="p-5 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map((c) => (
            <ClassCard key={c.id} c={c} sessions={sessionCounts.get(c.id) ?? 0} />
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
                <tr key={c.id}>
                  <td className="max-w-[28rem] truncate">
                    <Link href={`/lms/classes/${c.id}`} className="font-semibold hover:text-(--color-cyan)">
                      {c.title ?? c.courseTitle}
                    </Link>
                  </td>
                  <td><ClassStatus status={c.status} /></td>
                  <td className="font-mono">{c.runCode}</td>
                  <td>{dateRange(c.startDate, c.endDate) || "To be confirmed"}</td>
                  <td className="max-w-[16rem] truncate">{c.schedule ?? ""}</td>
                  <td className="text-right">
                    <div className="inline-flex gap-2">
                      {c.meetingUrl && c.phase !== "past" && (
                        <a href={c.meetingUrl} target="_blank" rel="noopener noreferrer" className="portal-btn-ghost">Join</a>
                      )}
                      <Link href={`/lms/classes/${c.id}`} className="portal-btn-sm">Open class</Link>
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

/** One class as a card with its course cover, as on the ai-mms My Classes page. */
function ClassCard({ c, sessions }: { c: Row & { phase: Phase }; sessions: number }) {
  const href = `/lms/classes/${c.id}`;
  const rows: [string, ReactNode][] = [
    ["Course Run ID", <span key="r" className="font-mono">{c.runCode}</span>],
    ["Live sessions", sessions || "To be scheduled"],
    ["Delivery", c.mode === "online" ? "Live online (SGT)" : "In person"],
    ["Class status", <ClassStatus key="s" status={c.status} />],
    ["Start date", c.startDate ? formatDate(c.startDate) : "To be confirmed"],
    ["End date", c.endDate ? formatDate(c.endDate) : "To be confirmed"],
  ];
  return (
    <li className="rounded-xl border border-(--color-border) bg-(--color-bg-elevated) overflow-hidden flex flex-col hover:border-(--color-cyan) transition-colors">
      <Link href={href} tabIndex={-1} aria-hidden>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/api/course-cover/${encodeURIComponent(c.courseSlug)}?style=midnight`} alt="" width={1200} height={630} loading="lazy" className="w-full h-auto block" />
      </Link>
      <div className="p-5 flex-1 grid content-start gap-3">
        <Link href={href} className="font-display text-lg font-semibold leading-snug text-(--color-cyan) hover:underline">
          {c.title ?? c.courseTitle}
        </Link>
        {c.schedule && <p className="text-sm text-(--color-muted)">{c.schedule}</p>}
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm items-center">
          {rows.map(([k, v]) => (
            <Fragment key={k}>
              <dt className="text-(--color-muted)">{k}</dt>
              <dd className="text-right font-semibold">{v}</dd>
            </Fragment>
          ))}
        </dl>
      </div>
      <div className="px-5 py-3 border-t border-(--color-border) flex items-center justify-between gap-2">
        <Link href={href} className="portal-link font-semibold">Open class</Link>
        <div className="flex items-center gap-2">
          {c.meetingUrl && c.phase !== "past" && (
            <a href={c.meetingUrl} target="_blank" rel="noopener noreferrer" className="portal-btn-sm">Join</a>
          )}
          <Link href={href} aria-label={`Open ${c.title ?? c.courseTitle}`} className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-(--color-cyan) text-[#fff]">
            <HiArrowRight aria-hidden className="h-5 w-5" />
          </Link>
        </div>
      </div>
    </li>
  );
}

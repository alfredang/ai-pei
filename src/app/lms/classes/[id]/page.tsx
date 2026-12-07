import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, asc, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  announcements,
  attendance,
  classExams,
  classMembers,
  classSessions,
  classes,
  courseLessons,
  courseMaterials,
  examSubmissions,
  exams,
  users,
} from "@/db/schema";
import {
  ATTENDANCE_STATUSES,
  canTeach,
  classRoster,
  dateRange,
  formatDate,
  getClassForUser,
  requirePortalUser,
  todaySgt,
  plural,
} from "@/lib/lms";
import { AttendanceStatus, ClassStatus, ExamResult, MemberStatus } from "@/components/portal/StatusText";

const TABS = [
  { key: "overview", label: "Overview" },
  { key: "announcements", label: "Announcements" },
  { key: "lessons", label: "Lessons" },
  { key: "materials", label: "Materials" },
  { key: "attendance", label: "Attendance" },
  { key: "exams", label: "Exams" },
  { key: "students", label: "Students", teacherOnly: true },
] as const;
type TabKey = (typeof TABS)[number]["key"];

/** Re-check on every server action: the caller must teach this class. */
async function teacherContext(classId: number) {
  const user = await requirePortalUser();
  const ctx = await getClassForUser(classId, user);
  if (!ctx || !canTeach(ctx.view)) throw new Error("Not allowed");
  return { user, ctx };
}

function isHttpUrl(v: string) {
  try {
    const u = new URL(v);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

export default async function ClassPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string; session?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const classId = Number(id);
  const user = await requirePortalUser(`/lms/classes/${id}`);
  const ctx = await getClassForUser(classId, user);
  if (!ctx) notFound();
  const { cls, course, view } = ctx;
  const teaching = canTeach(view);
  const tabs = TABS.filter((t) => !("teacherOnly" in t) || teaching);
  const tab: TabKey = (tabs.find((t) => t.key === sp.tab)?.key ?? "overview") as TabKey;
  const base = `/lms/classes/${classId}`;

  // ── server actions (teacher) ─────────────────────────────────────────
  async function saveMeetingUrl(formData: FormData) {
    "use server";
    await teacherContext(classId);
    const url = String(formData.get("meetingUrl") ?? "").trim();
    if (url && !isHttpUrl(url)) redirect(`${base}?tab=overview&err=url`);
    await db.update(classes).set({ meetingUrl: url || null }).where(eq(classes.id, classId));
    revalidatePath(base);
  }

  async function postAnnouncement(formData: FormData) {
    "use server";
    const { user } = await teacherContext(classId);
    const title = String(formData.get("title") ?? "").trim().slice(0, 255);
    const body = String(formData.get("body") ?? "").trim().slice(0, 5000);
    const link = String(formData.get("linkUrl") ?? "").trim();
    if (!title || !body) return;
    await db.insert(announcements).values({
      classId,
      authorId: user.id,
      title,
      body,
      linkUrl: link && isHttpUrl(link) ? link : null,
    });
    revalidatePath(base);
  }

  async function deleteAnnouncement(formData: FormData) {
    "use server";
    await teacherContext(classId);
    const aid = Number(formData.get("id"));
    await db.delete(announcements).where(and(eq(announcements.id, aid), eq(announcements.classId, classId)));
    revalidatePath(base);
  }

  async function addSession(formData: FormData) {
    "use server";
    await teacherContext(classId);
    const date = String(formData.get("sessionDate") ?? "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
    const time = (v: FormDataEntryValue | null) => (/^\d{2}:\d{2}$/.test(String(v ?? "")) ? String(v) : null);
    const [s] = await db
      .insert(classSessions)
      .values({
        classId,
        sessionDate: date,
        startTime: time(formData.get("startTime")),
        endTime: time(formData.get("endTime")),
        title: String(formData.get("title") ?? "").trim().slice(0, 255) || null,
      })
      .returning();
    revalidatePath(base);
    redirect(`${base}?tab=attendance&session=${s.id}`);
  }

  async function saveAttendance(formData: FormData) {
    "use server";
    const { user } = await teacherContext(classId);
    const sessionId = Number(formData.get("sessionId"));
    const [s] = await db
      .select()
      .from(classSessions)
      .where(and(eq(classSessions.id, sessionId), eq(classSessions.classId, classId)))
      .limit(1);
    if (!s) return;
    const roster = await classRoster(classId);
    const studentIds = new Set(roster.filter((r) => r.role === "student").map((r) => r.userId));
    for (const [key, value] of formData.entries()) {
      if (!key.startsWith("att_")) continue;
      const uid = Number(key.slice(4));
      const status = String(value);
      if (!studentIds.has(uid) || !(ATTENDANCE_STATUSES as readonly string[]).includes(status)) continue;
      await db
        .insert(attendance)
        .values({ sessionId, userId: uid, status, markedById: user.id })
        .onConflictDoUpdate({
          target: [attendance.sessionId, attendance.userId],
          set: { status, markedById: user.id, markedAt: new Date() },
        });
    }
    revalidatePath(base);
    redirect(`${base}?tab=attendance&session=${sessionId}&saved=1`);
  }

  async function toggleExam(formData: FormData) {
    "use server";
    await teacherContext(classId);
    const examId = Number(formData.get("examId"));
    const open = formData.get("open") === "1";
    const [exam] = await db
      .select()
      .from(exams)
      .where(and(eq(exams.id, examId), eq(exams.courseId, course.id), eq(exams.status, "published")))
      .limit(1);
    if (!exam) return;
    await db
      .insert(classExams)
      .values({ classId, examId, isOpen: open, openedAt: open ? new Date() : null })
      .onConflictDoUpdate({
        target: [classExams.classId, classExams.examId],
        set: { isOpen: open, ...(open ? { openedAt: new Date() } : {}) },
      });
    revalidatePath(base);
  }

  return (
    <div className="grid gap-4">
      <nav className="text-sm text-(--color-muted)" aria-label="Breadcrumb">
        <Link href="/lms" className="hover:text-(--color-cyan)">My Classes</Link> <span aria-hidden>›</span>{" "}
        <span className="font-mono">{cls.runCode}</span>
      </nav>

      <header className="portal-panel p-5 grid gap-4 lg:grid-cols-[1fr_auto] items-center">
        <div className="min-w-0">
          <h1 className="font-display text-[clamp(1.4rem,2.3vw,1.9rem)] font-bold leading-tight">
            {cls.title ?? course.title}
          </h1>
          <p className="mt-2 text-(--color-muted) meta-line">
            <span className="font-mono">{cls.runCode}</span>
            <span>{dateRange(cls.startDate, cls.endDate) || "Dates to be confirmed"}</span>
            {cls.schedule && <span>{cls.schedule}</span>}
            <span>{cls.mode === "online" ? "Live online" : cls.venue ?? "In person"}</span>
            <span>Viewing as {view === "student" ? "Student" : view === "teacher" ? "Teacher" : "Admin"}</span>
          </p>
        </div>
        <div className="flex items-center gap-3">
          <ClassStatus status={cls.status} />
          {cls.meetingUrl && cls.status !== "completed" && cls.status !== "cancelled" && (
            <a href={cls.meetingUrl} target="_blank" rel="noopener noreferrer" className="portal-btn inline-flex items-center px-5">
              Join live class
            </a>
          )}
        </div>
      </header>

      <nav className="portal-tabs" aria-label="Class sections">
        {tabs.map((t) => (
          <Link key={t.key} href={`${base}?tab=${t.key}`} aria-current={t.key === tab ? "page" : undefined}>
            {t.label}
          </Link>
        ))}
      </nav>

      {tab === "overview" && (
        <Overview classId={classId} courseId={course.id} courseSummary={course.summary ?? course.overview} meetingUrl={cls.meetingUrl} teaching={teaching} saveMeetingUrl={saveMeetingUrl} base={base} />
      )}
      {tab === "announcements" && (
        <Announcements classId={classId} teaching={teaching} post={postAnnouncement} remove={deleteAnnouncement} />
      )}
      {tab === "lessons" && <Lessons courseId={course.id} />}
      {tab === "materials" && <Materials courseId={course.id} teaching={teaching} />}
      {tab === "attendance" &&
        (teaching ? (
          <TeacherAttendance classId={classId} base={base} sessionParam={sp.session} addSession={addSession} save={saveAttendance} />
        ) : (
          <StudentAttendance classId={classId} userId={user.id} />
        ))}
      {tab === "exams" && (
        <Exams classId={classId} courseId={course.id} userId={user.id} teaching={teaching} base={base} toggle={toggleExam} />
      )}
      {tab === "students" && teaching && <Students classId={classId} />}
    </div>
  );
}

/* ─── Overview ─────────────────────────────────────────────────────────── */

async function Overview({
  classId,
  courseId,
  courseSummary,
  meetingUrl,
  teaching,
  saveMeetingUrl,
  base,
}: {
  classId: number;
  courseId: number;
  courseSummary: string | null;
  meetingUrl: string | null;
  teaching: boolean;
  saveMeetingUrl: (f: FormData) => Promise<void>;
  base: string;
}) {
  const [upcoming, teachers, [latest], lessonCount] = await Promise.all([
    db
      .select()
      .from(classSessions)
      .where(and(eq(classSessions.classId, classId), gte(classSessions.sessionDate, todaySgt())))
      .orderBy(asc(classSessions.sessionDate), asc(classSessions.startTime))
      .limit(5),
    db
      .select({ name: users.name })
      .from(classMembers)
      .innerJoin(users, eq(users.id, classMembers.userId))
      .where(and(eq(classMembers.classId, classId), eq(classMembers.role, "teacher"), eq(classMembers.status, "enrolled"))),
    db.select().from(announcements).where(eq(announcements.classId, classId)).orderBy(desc(announcements.createdAt)).limit(1),
    db.select({ n: sql<number>`count(*)::int` }).from(courseLessons).where(eq(courseLessons.courseId, courseId)),
  ]);

  return (
    <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
      <section className="portal-panel p-5">
        <h2 className="font-display text-lg font-semibold">Upcoming sessions</h2>
        {upcoming.length === 0 ? (
          <p className="mt-2 text-(--color-muted)">No upcoming sessions are scheduled yet.</p>
        ) : (
          <ul className="mt-3 divide-y divide-(--color-border)">
            {upcoming.map((s) => (
              <li key={s.id} className="py-2 flex flex-wrap justify-between gap-2">
                <span className="font-semibold">{formatDate(s.sessionDate)}</span>
                <span className="text-(--color-muted)">
                  {s.startTime ? `${s.startTime}–${s.endTime ?? ""} SGT` : "Time to be confirmed"}
                  {s.title ? ` · ${s.title}` : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
        {courseSummary && (
          <>
            <h2 className="mt-5 font-display text-lg font-semibold">About this course</h2>
            <p className="mt-2 text-(--color-muted) whitespace-pre-line">{courseSummary}</p>
          </>
        )}
      </section>
      <section className="grid gap-4 content-start">
        <div className="portal-panel p-5">
          <h2 className="font-display text-lg font-semibold">Your class</h2>
          <dl className="mt-2 grid grid-cols-[8rem_1fr] gap-y-1.5 text-sm">
            <dt className="text-(--color-muted)">{teachers.length > 1 ? "Teachers" : "Teacher"}</dt>
            <dd>{teachers.map((t) => t.name).join(", ") || "To be assigned"}</dd>
            <dt className="text-(--color-muted)">Lessons</dt>
            <dd><Link href={`${base}?tab=lessons`} className="portal-link">{plural(lessonCount[0]?.n ?? 0, "lesson")}</Link></dd>
            <dt className="text-(--color-muted)">Live class link</dt>
            <dd className="truncate">
              {meetingUrl ? (
                <a href={meetingUrl} target="_blank" rel="noopener noreferrer" className="portal-link">Join meeting</a>
              ) : (
                "Shared before the first session"
              )}
            </dd>
          </dl>
          {teaching && (
            <form action={saveMeetingUrl} className="mt-4 grid gap-2">
              <label htmlFor="meetingUrl" className="portal-label">Live class link (Zoom, Teams or Meet)</label>
              <div className="flex gap-2">
                <input id="meetingUrl" name="meetingUrl" type="url" defaultValue={meetingUrl ?? ""} placeholder="https://zoom.us/j/…" className="portal-input" />
                <button className="portal-btn-sm">Save</button>
              </div>
            </form>
          )}
        </div>
        <div className="portal-panel p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold">Latest announcement</h2>
            <Link href={`${base}?tab=announcements`} className="portal-link text-sm">All</Link>
          </div>
          {latest ? (
            <div className="mt-2">
              <div className="font-semibold">{latest.title}</div>
              <p className="mt-1 text-sm text-(--color-muted) line-clamp-3 whitespace-pre-line">{latest.body}</p>
            </div>
          ) : (
            <p className="mt-2 text-(--color-muted)">No announcements yet.</p>
          )}
        </div>
      </section>
    </div>
  );
}

/* ─── Announcements ────────────────────────────────────────────────────── */

async function Announcements({
  classId,
  teaching,
  post,
  remove,
}: {
  classId: number;
  teaching: boolean;
  post: (f: FormData) => Promise<void>;
  remove: (f: FormData) => Promise<void>;
}) {
  const list = await db
    .select({ a: announcements, author: users.name })
    .from(announcements)
    .leftJoin(users, eq(users.id, announcements.authorId))
    .where(eq(announcements.classId, classId))
    .orderBy(desc(announcements.createdAt));

  return (
    <div className={`grid gap-4 ${teaching ? "lg:grid-cols-[1fr_24rem]" : ""} items-start`}>
      <section className="portal-panel divide-y divide-(--color-border)">
        {list.length === 0 && <p className="p-5 text-(--color-muted)">No announcements yet.</p>}
        {list.map(({ a, author }) => (
          <article key={a.id} className="p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-semibold text-lg">{a.title}</h2>
              <span className="text-sm text-(--color-muted)">
                {author ?? "Academy"} · {a.createdAt.toLocaleDateString("en-SG", { day: "numeric", month: "short", year: "numeric" })}
              </span>
            </div>
            <p className="mt-2 whitespace-pre-line">{a.body}</p>
            <div className="mt-2 flex gap-3">
              {a.linkUrl && (
                <a href={a.linkUrl} target="_blank" rel="noopener noreferrer" className="portal-link text-sm">Open link</a>
              )}
              {teaching && (
                <form action={remove}>
                  <input type="hidden" name="id" value={a.id} />
                  <button className="text-sm text-(--color-muted) hover:text-red-600 underline">Delete</button>
                </form>
              )}
            </div>
          </article>
        ))}
      </section>
      {teaching && (
        <form action={post} className="portal-panel p-5 grid gap-3">
          <h2 className="font-display text-lg font-semibold">Post an announcement</h2>
          <div>
            <label htmlFor="ann-title" className="portal-label">Title</label>
            <input id="ann-title" name="title" required maxLength={255} className="portal-input" />
          </div>
          <div>
            <label htmlFor="ann-body" className="portal-label">Message</label>
            <textarea id="ann-body" name="body" required rows={5} maxLength={5000} className="portal-input" />
          </div>
          <div>
            <label htmlFor="ann-link" className="portal-label">Link (optional)</label>
            <input id="ann-link" name="linkUrl" type="url" className="portal-input" />
          </div>
          <button className="portal-btn">Post to class</button>
        </form>
      )}
    </div>
  );
}

/* ─── Lessons and materials ────────────────────────────────────────────── */

async function Lessons({ courseId }: { courseId: number }) {
  const list = await db.select().from(courseLessons).where(eq(courseLessons.courseId, courseId)).orderBy(asc(courseLessons.sortOrder), asc(courseLessons.id));
  if (list.length === 0) {
    return <p className="portal-panel p-5 text-(--color-muted)">Lessons for this course will appear here.</p>;
  }
  return (
    <ol className="portal-panel divide-y divide-(--color-border)">
      {list.map((l, i) => (
        <li key={l.id}>
          <details className="group" open={i === 0}>
            <summary className="cursor-pointer list-none p-4 flex items-center gap-3 hover:bg-(--color-bg)">
              <span className="font-mono text-sm text-(--color-cyan) w-8">{String(i + 1).padStart(2, "0")}</span>
              <span className="font-semibold flex-1">{l.title}</span>
              {l.durationMinutes ? <span className="text-sm text-(--color-muted)">{l.durationMinutes} min</span> : null}
              <span aria-hidden className="transition group-open:rotate-90">›</span>
            </summary>
            <div className="px-4 pb-4 pl-15 grid gap-2">
              {l.body && <p className="whitespace-pre-line">{l.body}</p>}
              {l.videoUrl && (
                <a href={l.videoUrl} target="_blank" rel="noopener noreferrer" className="portal-link text-sm">Watch the lesson video</a>
              )}
            </div>
          </details>
        </li>
      ))}
    </ol>
  );
}

async function Materials({ courseId, teaching }: { courseId: number; teaching: boolean }) {
  const list = await db
    .select()
    .from(courseMaterials)
    .where(teaching ? eq(courseMaterials.courseId, courseId) : and(eq(courseMaterials.courseId, courseId), eq(courseMaterials.audience, "all")))
    .orderBy(asc(courseMaterials.sortOrder), asc(courseMaterials.id));
  if (list.length === 0) return <p className="portal-panel p-5 text-(--color-muted)">Course materials will appear here.</p>;
  return (
    <div className="portal-panel overflow-x-auto">
      <table className="portal-table">
        <thead>
          <tr><th>Material</th>{teaching && <th>Who can see it</th>}<th className="text-right">Open</th></tr>
        </thead>
        <tbody>
          {list.map((m) => (
            <tr key={m.id}>
              <td className="font-semibold">{m.title}</td>
              {teaching && <td className="text-(--color-muted)">{m.audience === "teacher" ? "Teachers only" : "Students and teachers"}</td>}
              <td className="text-right">
                <a href={m.url} target="_blank" rel="noopener noreferrer" className="portal-btn-ghost">Open</a>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ─── Attendance ───────────────────────────────────────────────────────── */

async function StudentAttendance({ classId, userId }: { classId: number; userId: number }) {
  const sessions = await db.select().from(classSessions).where(eq(classSessions.classId, classId)).orderBy(asc(classSessions.sessionDate), asc(classSessions.startTime));
  const marks = sessions.length
    ? await db.select().from(attendance).where(and(eq(attendance.userId, userId), inArray(attendance.sessionId, sessions.map((s) => s.id))))
    : [];
  const bySession = new Map(marks.map((m) => [m.sessionId, m.status]));
  const attended = marks.filter((m) => m.status === "present" || m.status === "late").length;
  const marked = marks.length;

  return (
    <section className="portal-panel overflow-hidden">
      <div className="px-5 py-3 border-b border-(--color-border) flex flex-wrap justify-between gap-2">
        <h2 className="font-display text-lg font-semibold">My attendance</h2>
        <span className="text-sm text-(--color-muted)">
          {marked ? `Attended ${attended} of ${marked} marked sessions (${Math.round((attended / marked) * 100)}%)` : "No sessions marked yet"}
        </span>
      </div>
      {sessions.length === 0 ? (
        <p className="p-5 text-(--color-muted)">Sessions will appear here once scheduled.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="portal-table">
            <thead><tr><th>Date</th><th>Time (SGT)</th><th>Session</th><th>Attendance</th></tr></thead>
            <tbody>
              {sessions.map((s) => (
                <tr key={s.id}>
                  <td>{formatDate(s.sessionDate)}</td>
                  <td>{s.startTime ? `${s.startTime}–${s.endTime ?? ""}` : ""}</td>
                  <td className="max-w-[24rem] truncate">{s.title ?? ""}</td>
                  <td>{bySession.has(s.id) ? <AttendanceStatus status={bySession.get(s.id)!} /> : <span className="status-text status-muted">Not marked</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

async function TeacherAttendance({
  classId,
  base,
  sessionParam,
  addSession,
  save,
}: {
  classId: number;
  base: string;
  sessionParam?: string;
  addSession: (f: FormData) => Promise<void>;
  save: (f: FormData) => Promise<void>;
}) {
  const sessions = await db.select().from(classSessions).where(eq(classSessions.classId, classId)).orderBy(asc(classSessions.sessionDate), asc(classSessions.startTime));
  const today = todaySgt();
  const selected =
    sessions.find((s) => String(s.id) === sessionParam) ??
    sessions.find((s) => s.sessionDate === today) ??
    [...sessions].reverse().find((s) => s.sessionDate <= today) ??
    sessions[0];
  const roster = (await classRoster(classId)).filter((r) => r.role === "student" && r.status !== "withdrawn");
  const marks = selected ? await db.select().from(attendance).where(eq(attendance.sessionId, selected.id)) : [];
  const byUser = new Map(marks.map((m) => [m.userId, m.status]));

  return (
    <div className="grid gap-4 lg:grid-cols-[20rem_1fr] items-start">
      <aside className="portal-panel overflow-hidden">
        <h2 className="px-4 py-3 border-b border-(--color-border) font-display font-semibold">Sessions</h2>
        <ul className="max-h-[22rem] overflow-y-auto">
          {sessions.map((s) => (
            <li key={s.id}>
              <Link
                href={`${base}?tab=attendance&session=${s.id}`}
                aria-current={selected?.id === s.id ? "page" : undefined}
                className={`block px-4 py-2 text-sm hover:bg-(--color-bg) ${selected?.id === s.id ? "text-(--color-cyan) font-semibold" : ""}`}
              >
                {formatDate(s.sessionDate)} {s.startTime ? `· ${s.startTime}` : ""}
              </Link>
            </li>
          ))}
          {sessions.length === 0 && <li className="px-4 py-3 text-sm text-(--color-muted)">No sessions yet.</li>}
        </ul>
        <form action={addSession} className="p-4 border-t border-(--color-border) grid gap-2">
          <div className="font-semibold text-sm">Add a session</div>
          <label className="sr-only" htmlFor="s-date">Date</label>
          <input id="s-date" name="sessionDate" type="date" required defaultValue={today} className="portal-input" />
          <div className="grid grid-cols-2 gap-2">
            <div className="min-w-0">
              <label className="text-xs text-(--color-muted)" htmlFor="s-start">Starts (SGT)</label>
              <input id="s-start" name="startTime" type="time" defaultValue="19:00" className="portal-input" />
            </div>
            <div className="min-w-0">
              <label className="text-xs text-(--color-muted)" htmlFor="s-end">Ends (SGT)</label>
              <input id="s-end" name="endTime" type="time" defaultValue="22:00" className="portal-input" />
            </div>
          </div>
          <label className="sr-only" htmlFor="s-title">Topic</label>
          <input id="s-title" name="title" placeholder="Topic (optional)" className="portal-input" />
          <button className="portal-btn-sm justify-center">Add session</button>
        </form>
      </aside>
      <section className="portal-panel overflow-hidden">
        {!selected ? (
          <p className="p-5 text-(--color-muted)">Add the first session to start taking attendance.</p>
        ) : roster.length === 0 ? (
          <p className="p-5 text-(--color-muted)">No students are enrolled in this class yet.</p>
        ) : (
          <form action={save}>
            <input type="hidden" name="sessionId" value={selected.id} />
            <div className="px-5 py-3 border-b border-(--color-border) flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-lg font-semibold">
                {formatDate(selected.sessionDate)} {selected.startTime ? `· ${selected.startTime}–${selected.endTime ?? ""} SGT` : ""}
              </h2>
              <button className="portal-btn-sm">Save attendance</button>
            </div>
            <div className="overflow-x-auto">
              <table className="portal-table">
                <thead><tr><th>Student</th>{ATTENDANCE_STATUSES.map((s) => <th key={s} className="capitalize">{s}</th>)}</tr></thead>
                <tbody>
                  {roster.map((r) => {
                    const current = byUser.get(r.userId) ?? "present";
                    return (
                      <tr key={r.userId}>
                        <td>
                          <div className="font-semibold">{r.name}</div>
                          <div className="text-xs text-(--color-muted)">{r.email}</div>
                        </td>
                        {ATTENDANCE_STATUSES.map((s) => (
                          <td key={s}>
                            <label className="inline-flex items-center gap-2 min-h-[36px] cursor-pointer">
                              <input type="radio" name={`att_${r.userId}`} value={s} defaultChecked={current === s} className="w-4 h-4 accent-[#047857]" />
                              <span className="sr-only">{`${r.name}: ${s}`}</span>
                            </label>
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {marks.length === 0 && <p className="px-5 py-3 text-sm text-(--color-muted)">Not saved yet: everyone starts as present.</p>}
          </form>
        )}
      </section>
    </div>
  );
}

/* ─── Exams ────────────────────────────────────────────────────────────── */

async function Exams({
  classId,
  courseId,
  userId,
  teaching,
  base,
  toggle,
}: {
  classId: number;
  courseId: number;
  userId: number;
  teaching: boolean;
  base: string;
  toggle: (f: FormData) => Promise<void>;
}) {
  const published = await db.select().from(exams).where(and(eq(exams.courseId, courseId), eq(exams.status, "published"))).orderBy(asc(exams.id));
  const states = await db.select().from(classExams).where(eq(classExams.classId, classId));
  const isOpen = new Map(states.map((s) => [s.examId, s.isOpen]));

  if (teaching) {
    const counts = await db
      .select({
        examId: examSubmissions.examId,
        total: sql<number>`count(*)::int`,
        graded: sql<number>`count(${examSubmissions.result})::int`,
      })
      .from(examSubmissions)
      .where(eq(examSubmissions.classId, classId))
      .groupBy(examSubmissions.examId);
    const byExam = new Map(counts.map((c) => [c.examId, c]));
    return (
      <section className="portal-panel overflow-x-auto">
        {published.length === 0 ? (
          <p className="p-5 text-(--color-muted)">No published exams for this course yet. Developers write exams in the staff portal.</p>
        ) : (
          <table className="portal-table">
            <thead><tr><th>Exam</th><th>For students</th><th>Submitted</th><th>Graded</th><th className="text-right">Actions</th></tr></thead>
            <tbody>
              {published.map((e) => {
                const open = isOpen.get(e.id) ?? false;
                const c = byExam.get(e.id);
                return (
                  <tr key={e.id}>
                    <td className="font-semibold max-w-[28rem] truncate">{e.title}</td>
                    <td><span className={`status-text ${open ? "status-ok" : "status-muted"}`}>{open ? "● Open" : "○ Closed"}</span></td>
                    <td>{c?.total ?? 0}</td>
                    <td>{c?.graded ?? 0}</td>
                    <td className="text-right">
                      <div className="inline-flex gap-2">
                        <form action={toggle}>
                          <input type="hidden" name="examId" value={e.id} />
                          <input type="hidden" name="open" value={open ? "0" : "1"} />
                          <button className="portal-btn-ghost">{open ? "Close exam" : "Open exam"}</button>
                        </form>
                        <Link href={`${base}/exams/${e.id}`} className="portal-btn-sm">Grade</Link>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>
    );
  }

  const visible = published.filter((e) => isOpen.has(e.id));
  const subs = visible.length
    ? await db
        .select()
        .from(examSubmissions)
        .where(and(eq(examSubmissions.classId, classId), eq(examSubmissions.userId, userId), inArray(examSubmissions.examId, visible.map((e) => e.id))))
    : [];
  const subByExam = new Map(subs.map((s) => [s.examId, s]));
  return (
    <section className="portal-panel overflow-x-auto">
      {visible.length === 0 ? (
        <p className="p-5 text-(--color-muted)">Your teacher will open the exam here when it is time.</p>
      ) : (
        <table className="portal-table">
          <thead><tr><th>Exam</th><th>Result</th><th>Duration</th><th className="text-right">Action</th></tr></thead>
          <tbody>
            {visible.map((e) => {
              const sub = subByExam.get(e.id);
              const open = isOpen.get(e.id);
              return (
                <tr key={e.id}>
                  <td className="font-semibold max-w-[28rem] truncate">{e.title}</td>
                  <td>{sub ? <ExamResult result={sub.result} /> : <span className="status-text status-muted">Not started</span>}</td>
                  <td>{e.durationMinutes ? `${e.durationMinutes} min` : "No time limit"}</td>
                  <td className="text-right">
                    {sub ? (
                      <Link href={`${base}/exams/${e.id}`} className="portal-btn-ghost">View</Link>
                    ) : open ? (
                      <Link href={`${base}/exams/${e.id}`} className="portal-btn-sm">Start exam</Link>
                    ) : (
                      <span className="text-sm text-(--color-muted)">Closed</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </section>
  );
}

/* ─── Students (teacher view) ──────────────────────────────────────────── */

async function Students({ classId }: { classId: number }) {
  const roster = await classRoster(classId);
  return (
    <section className="portal-panel overflow-x-auto">
      <table className="portal-table">
        <thead><tr><th>Name</th><th>Status</th><th>Role</th><th>Email</th><th>Phone</th></tr></thead>
        <tbody>
          {roster.map((r) => (
            <tr key={`${r.userId}-${r.role}`}>
              <td className="font-semibold">{r.name}</td>
              <td><MemberStatus status={r.status} /></td>
              <td className="capitalize">{r.role}</td>
              <td><a href={`mailto:${r.email}`} className="portal-link">{r.email}</a></td>
              <td>{r.phone ? <a href={`tel:${r.phone.replace(/\s+/g, "")}`} className="portal-link">{r.phone}</a> : ""}</td>
            </tr>
          ))}
          {roster.length === 0 && (
            <tr><td colSpan={5} className="text-(--color-muted)">No one has joined this class yet.</td></tr>
          )}
        </tbody>
      </table>
    </section>
  );
}

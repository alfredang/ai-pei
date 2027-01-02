import crypto from "node:crypto";
import { resolveEscalation } from "@/lib/escalations";
import Link from "next/link";
import bcrypt from "bcryptjs";
import { notFound, redirect } from "next/navigation";
import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { and, asc, eq, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { generateCertificates } from "@/lib/certificates";
import { attendance, attendanceSignatures, classes, classMembers, classSessions, courseLessons, courseModules, courses, studentContracts, users } from "@/db/schema";
import { normaliseWhatsappUrl } from "@/lib/class-links";
import { ensureContract } from "@/lib/contracts";
import { calendarSyncOn, syncClassCalendar } from "@/lib/google-calendar";
import { sendCancellationEmails, sendRescheduleEmails, sendTeacherAssignedEmail, sendWithdrawalEmail } from "@/lib/lifecycle-emails";
import { requestOrigin } from "@/lib/request-origin";
import { requireStaff } from "@/lib/admin-role";
import { CLASS_STATUSES, MEMBER_STATUSES, classRoster, plural } from "@/lib/lms";
import { legacyRoleFor, normaliseRoles } from "@/lib/roles";
import { ClassStatus, MemberStatus } from "@/components/portal/StatusText";
import { SavedToast } from "@/app/admin/_components/SavedToast";
import { ClassBilling } from "./ClassBilling";

export const dynamic = "force-dynamic";

const ERRORS: Record<string, string> = {
  invoice: "Check the invoice: pick a student, a description and an amount (and a full https:// link if you add one).",
  "invoice-no": "That invoice number is already used.",
  payout: "Check the payout: pick a teacher, a description and an amount.",
  email: "Enter a valid email address.",
  name: "Enter the person’s name to create their account.",
  url: "The live class link must start with https://.",
  whatsapp: "The WhatsApp group link must be an invite link such as https://chat.whatsapp.com/AbCdEfGh123456.",
  sessions: "This class already has sessions. Add or change single sessions on the class page (Attendance tab).",
  timetable: "Choose a start date, at least one weekday and the session times.",
  nolessons: "The course has no lessons yet. Add them under Courses → Lessons first.",
  calendar: "Google Calendar did not accept the sync. Check the Gmail OAuth account (its token needs the Calendar scope) and the calendar under Settings → Credentials; the reason is in the server log.",
  "calendar-off": "Google Calendar sync is off. Choose a calendar under Settings → Credentials → Google Calendar.",
  move: "Choose the session, a new date and an end time after the start time.",
  "move-marked": "Attendance is already recorded for that session, so it cannot be moved.",
  inuse: "This class has students or exam results; withdraw them before deleting, or mark the class cancelled.",
};

/** Bring the class's Google Calendar events up to date once the response is sent. */
async function calendarLater(classId: number) {
  const origin = await requestOrigin();
  after(async () => {
    await syncClassCalendar(classId, origin);
  });
}

/** Send a lifecycle email once the response is sent. */
async function emailLater(work: (origin: string) => Promise<void>) {
  const origin = await requestOrigin();
  after(() => work(origin));
}

/** "Mon 4 Jan 2027, 19:00–22:00 SGT" */
function sessionText(date: string, start: string | null, end: string | null) {
  const day = new Date(`${date}T00:00:00Z`).toLocaleDateString("en-SG", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  return start ? `${day}, ${start}${end ? `–${end}` : ""} SGT` : day;
}

/** Give a user a role (when an admin enrols or approves them). */
async function grantRole(userId: number, role: "student" | "teacher") {
  const [u] = await db.select({ roles: users.roles }).from(users).where(eq(users.id, userId)).limit(1);
  if (!u) return;
  const roles = normaliseRoles([...normaliseRoles(u.roles), role]);
  await db.update(users).set({ roles, role: legacyRoleFor(roles) }).where(eq(users.id, userId));
}

export default async function ClassAdminPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ err?: string; cal?: string }>;
}) {
  const staff = await requireStaff(["admin", "principal"]);
  const { id } = await params;
  const sp = await searchParams;
  const classId = Number(id);
  const [row] = Number.isFinite(classId)
    ? await db
        .select({ c: classes, courseTitle: courses.title, moduleTitle: courseModules.title })
        .from(classes)
        .innerJoin(courses, eq(courses.id, classes.courseId))
        .leftJoin(courseModules, eq(courseModules.id, classes.moduleId))
        .where(eq(classes.id, classId))
        .limit(1)
    : [];
  if (!row) notFound();
  const { c } = row;
  const roster = await classRoster(classId, { walkins: true });
  const courseList = await db.select({ id: courses.id, title: courses.title }).from(courses).orderBy(asc(courses.title));
  const self = `/admin/classes/${classId}`;

  async function saveClass(formData: FormData) {
    "use server";
    const staff = await requireStaff(["admin", "principal"]);
    const date = (k: string) => (/^\d{4}-\d{2}-\d{2}$/.test(String(formData.get(k) ?? "")) ? String(formData.get(k)) : null);
    const url = String(formData.get("meetingUrl") ?? "").trim();
    if (url && !/^https?:\/\//i.test(url)) redirect(`${self}?err=url`);
    const wa = String(formData.get("whatsappUrl") ?? "").trim();
    const whatsappUrl = wa ? normaliseWhatsappUrl(wa) : null;
    if (wa && !whatsappUrl) redirect(`${self}?err=whatsapp`);
    const status = String(formData.get("status"));
    await db
      .update(classes)
      .set({
        courseId: Number(formData.get("courseId")) || c.courseId,
        // A module belongs to one course: moving the class to another course clears it.
        ...((Number(formData.get("courseId")) || c.courseId) !== c.courseId ? { moduleId: null } : {}),
        title: String(formData.get("title") ?? "").trim().slice(0, 500) || null,
        startDate: date("startDate"),
        endDate: date("endDate"),
        schedule: String(formData.get("schedule") ?? "").trim().slice(0, 255) || null,
        mode: formData.get("mode") === "physical" ? "physical" : "online",
        venue: String(formData.get("venue") ?? "").trim().slice(0, 255) || null,
        meetingUrl: url || null,
        whatsappUrl,
        status: (CLASS_STATUSES as readonly string[]).includes(status) ? status : c.status,
      })
      .where(eq(classes.id, classId));
    // Completing a class issues every module certificate and the final one.
    if (status === "completed" && c.status !== "completed") await generateCertificates(classId, Number(staff.id) || null);
    await calendarLater(classId);
    if (status === "cancelled" && c.status !== "cancelled") await emailLater((origin) => sendCancellationEmails(classId, origin));
    revalidatePath(self);
    redirect(`${self}?saved=1`);
  }

  async function addMember(formData: FormData) {
    "use server";
    await requireStaff(["admin", "principal"]);
    const email = String(formData.get("email") ?? "").trim().toLowerCase();
    const name = String(formData.get("name") ?? "").trim().slice(0, 255);
    const role = formData.get("role") === "teacher" ? "teacher" : "student";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) redirect(`${self}?err=email`);
    let [u] = await db.select().from(users).where(eq(users.email, email)).limit(1);
    if (!u) {
      if (name.length < 2) redirect(`${self}?err=name`);
      const passwordHash = await bcrypt.hash(crypto.randomBytes(32).toString("hex"), 10);
      [u] = await db.insert(users).values({ email, name, passwordHash, roles: [role], role: "author" }).returning();
    }
    await grantRole(u.id, role);
    const [before] = await db.select({ status: classMembers.status }).from(classMembers).where(and(eq(classMembers.classId, classId), eq(classMembers.userId, u.id), eq(classMembers.role, role))).limit(1);
    await db
      .insert(classMembers)
      .values({ classId, userId: u.id, role, status: "enrolled" })
      .onConflictDoUpdate({ target: [classMembers.classId, classMembers.userId, classMembers.role], set: { status: "enrolled" } });
    await calendarLater(classId);
    if (role === "teacher" && before?.status !== "enrolled") await emailLater((origin) => sendTeacherAssignedEmail(classId, u.id, origin));
    revalidatePath(self);
    redirect(`${self}?saved=1`);
  }

  async function generateTimetable(formData: FormData) {
    "use server";
    await requireStaff(["admin", "principal"]);
    const start = String(formData.get("from") ?? "");
    const days = formData.getAll("day").map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6);
    const time = (k: string) => (/^\d{2}:\d{2}$/.test(String(formData.get(k) ?? "")) ? String(formData.get(k)) : null);
    const startTime = time("startTime");
    const endTime = time("endTime");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || days.length === 0 || !startTime || !endTime) redirect(`${self}?err=timetable`);
    const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(classSessions).where(eq(classSessions.classId, classId));
    if (n > 0) redirect(`${self}?err=sessions`);
    const [lessons, mods] = await Promise.all([
      db
        .select({ id: courseLessons.id, title: courseLessons.title, minutes: courseLessons.durationMinutes, moduleId: courseLessons.moduleId })
        .from(courseLessons)
        // A class of one module is timetabled from that module's lessons only.
        .where(c.moduleId ? and(eq(courseLessons.courseId, c.courseId), eq(courseLessons.moduleId, c.moduleId)) : eq(courseLessons.courseId, c.courseId))
        .orderBy(asc(courseLessons.sortOrder), asc(courseLessons.id)),
      db.select().from(courseModules).where(eq(courseModules.courseId, c.courseId)).orderBy(asc(courseModules.sortOrder), asc(courseModules.id)),
    ]);
    if (lessons.length === 0) redirect(`${self}?err=nolessons`);
    // A lesson (a topic) runs over as many sessions as its hours fill, on the chosen weekdays from the start date.
    const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
    const sessionMinutes = Math.max(1, toMin(endTime) - toMin(startTime));
    const fill = (minutes: number | null) => Math.max(1, Math.round((minutes ?? 0) / sessionMinutes));
    // Each module: its topics, then its exam sessions (the "+ N assessment" of the module's sessions, else one).
    // Lessons in no module come last.
    const plan: { lessonId: number | null; moduleId: number | null; name: string; n: number }[] = [];
    for (const m of mods) {
      const mine = lessons.filter((l) => l.moduleId === m.id);
      if (mine.length === 0) continue;
      const short = m.title.replace(/^(Module\s+\w+).*$/i, "$1");
      for (const l of mine) plan.push({ lessonId: l.id, moduleId: null, name: `${short} · ${l.title}`, n: fill(l.minutes) });
      const examSessions = Number(/(\d+)\s*assessment/i.exec(m.sessions ?? "")?.[1] ?? 1);
      if (examSessions > 0) plan.push({ lessonId: null, moduleId: m.id, name: `${short} · Exam`, n: examSessions });
    }
    for (const l of lessons.filter((l) => !mods.some((m) => m.id === l.moduleId))) plan.push({ lessonId: l.id, moduleId: null, name: l.title, n: fill(l.minutes) });
    const d = new Date(`${start}T00:00:00Z`);
    const rows = plan.flatMap((p) =>
      Array.from({ length: p.n }, (_, j) => {
        while (!days.includes(d.getUTCDay())) d.setUTCDate(d.getUTCDate() + 1);
        const sessionDate = d.toISOString().slice(0, 10);
        d.setUTCDate(d.getUTCDate() + 1);
        return { classId, sessionDate, startTime, endTime, lessonId: p.lessonId, moduleId: p.moduleId, title: `${p.name}${p.n > 1 ? ` (${j + 1} of ${p.n})` : ""}`.slice(0, 255) };
      }),
    );
    await db.insert(classSessions).values(rows);
    const names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    await db
      .update(classes)
      .set({
        startDate: rows[0].sessionDate,
        endDate: rows[rows.length - 1].sessionDate,
        schedule: c.schedule ?? `${[...days].sort().map((x) => names[x]).join(", ")} ${startTime}–${endTime} SGT`,
      })
      .where(eq(classes.id, classId));
    await calendarLater(classId);
    revalidatePath(self);
    redirect(`${self}?saved=1`);
  }

  async function moveSession(formData: FormData) {
    "use server";
    await requireStaff(["admin", "principal"]);
    const sessionId = Number(formData.get("sessionId"));
    const date = String(formData.get("date") ?? "");
    const time = (k: string) => (/^\d{2}:\d{2}$/.test(String(formData.get(k) ?? "")) ? String(formData.get(k)) : null);
    const startTime = time("startTime");
    const endTime = time("endTime");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !startTime || !endTime || endTime <= startTime) redirect(`${self}?err=move`);
    const [s] = await db.select().from(classSessions).where(and(eq(classSessions.id, sessionId), eq(classSessions.classId, classId))).limit(1);
    if (!s) redirect(`${self}?err=move`);
    const [marked] = await db.select({ id: attendance.id }).from(attendance).where(eq(attendance.sessionId, sessionId)).limit(1);
    const [signed] = await db.select({ id: attendanceSignatures.id }).from(attendanceSignatures).where(eq(attendanceSignatures.sessionId, sessionId)).limit(1);
    if (marked || signed) redirect(`${self}?err=move-marked`);
    await db.update(classSessions).set({ sessionDate: date, startTime, endTime }).where(eq(classSessions.id, sessionId));
    const [range] = await db.select({ first: sql<string>`min(${classSessions.sessionDate})`, last: sql<string>`max(${classSessions.sessionDate})` }).from(classSessions).where(eq(classSessions.classId, classId));
    await db.update(classes).set({ startDate: range.first, endDate: range.last }).where(eq(classes.id, classId));
    await calendarLater(classId);
    const change = { old: sessionText(s.sessionDate, s.startTime, s.endTime), next: sessionText(date, startTime, endTime) };
    if (change.old !== change.next) await emailLater((origin) => sendRescheduleEmails(classId, sessionId, change, origin));
    revalidatePath(self);
    redirect(`${self}?saved=1`);
  }

  async function syncCalendar() {
    "use server";
    await requireStaff(["admin", "principal"]);
    const result = await syncClassCalendar(classId, await requestOrigin());
    if (result.status === "off") redirect(`${self}?err=calendar-off`);
    if (result.status === "error") redirect(`${self}?err=calendar`);
    redirect(`${self}?cal=${result.saved}`);
  }

  async function openContract(formData: FormData) {
    "use server";
    const staff = await requireStaff(["admin", "principal"]);
    const userId = Number(formData.get("userId"));
    const [m] = await db
      .select({ id: classMembers.id })
      .from(classMembers)
      .where(and(eq(classMembers.classId, classId), eq(classMembers.userId, userId), eq(classMembers.role, "student"), ne(classMembers.status, "walkin")))
      .limit(1);
    const contract = m ? await ensureContract(classId, userId, Number(staff.id) || null) : null;
    if (!contract) redirect(self);
    redirect(`/admin/enrolments/${contract.id}`);
  }

  async function setMemberStatus(formData: FormData) {
    "use server";
    const session = await requireStaff(["admin", "principal"]);
    const memberId = Number(formData.get("memberId"));
    const status = String(formData.get("status"));
    if (!(MEMBER_STATUSES as readonly string[]).includes(status)) return;
    const [before] = await db.select({ status: classMembers.status }).from(classMembers).where(and(eq(classMembers.id, memberId), eq(classMembers.classId, classId))).limit(1);
    const [m] = await db
      .update(classMembers)
      .set({ status })
      .where(and(eq(classMembers.id, memberId), eq(classMembers.classId, classId)))
      .returning();
    // Approving a teacher (pending → enrolled) gives them the Teacher role.
    if (m && status === "enrolled") await grantRole(m.userId, m.role === "teacher" ? "teacher" : "student");
    // A teacher no longer pending closes their "waiting for approval" item (Self-Registration, Agentic Workflows).
    if (m && m.role === "teacher" && status !== "pending") await resolveEscalation("teacher_pending", `class:${classId}:user:${m.userId}`, session.email);
    await calendarLater(classId);
    if (m && m.role === "teacher" && status === "enrolled" && before?.status !== "enrolled") await emailLater((origin) => sendTeacherAssignedEmail(classId, m.userId, origin));
    // Declining a pending registration is not a withdrawal.
    if (m && m.role === "student" && status === "withdrawn" && before?.status === "enrolled") await emailLater((origin) => sendWithdrawalEmail(classId, m.userId, origin));
    revalidatePath(self);
    redirect(`${self}?saved=1`);
  }

  async function removeMember(formData: FormData) {
    "use server";
    const session = await requireStaff(["admin", "principal"]);
    const memberId = Number(formData.get("memberId"));
    const [gone] = await db
      .delete(classMembers)
      .where(and(eq(classMembers.id, memberId), eq(classMembers.classId, classId)))
      .returning({ userId: classMembers.userId, role: classMembers.role });
    if (gone?.role === "teacher") await resolveEscalation("teacher_pending", `class:${classId}:user:${gone.userId}`, session.email);
    await calendarLater(classId);
    revalidatePath(self);
    redirect(`${self}?saved=1`);
  }

  async function deleteClass() {
    "use server";
    await requireStaff(["admin"]);
    const members = await db.select({ id: classMembers.id }).from(classMembers).where(and(eq(classMembers.classId, classId), eq(classMembers.role, "student"))).limit(1);
    if (members.length) redirect(`${self}?err=inuse`);
    await db.delete(classes).where(eq(classes.id, classId));
    await calendarLater(classId); // its sessions are gone, so their calendar events go too
    revalidatePath("/admin/classes");
    redirect("/admin/classes");
  }

  const pending = roster.filter((r) => r.status === "pending");
  const timetable = await db.select().from(classSessions).where(eq(classSessions.classId, classId)).orderBy(asc(classSessions.sessionDate), asc(classSessions.startTime));
  const calendarOn = await calendarSyncOn();
  const [{ sessionCount }] = await db.select({ sessionCount: sql<number>`count(*)::int` }).from(classSessions).where(eq(classSessions.classId, classId));
  const contracts = new Map(
    (await db.select({ userId: studentContracts.userId, status: studentContracts.status }).from(studentContracts).where(eq(studentContracts.classId, classId))).map((x) => [x.userId, x.status]),
  );

  return (
    <div className="grid gap-5">
      <SavedToast />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <Link href="/admin/classes" className="text-sm text-(--color-muted) hover:text-(--color-cyan)">← Classes</Link>
          <h1 className="page-title truncate">{row.moduleTitle ?? c.title ?? row.courseTitle}</h1>
          <p className="mt-1 text-(--color-muted) meta-line">
            <span className="font-mono">{c.runCode}</span>
            {row.moduleTitle && c.title && <span>{c.title}</span>}
            <span>{row.courseTitle}</span>
            <ClassStatus status={c.status} />
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={`/admin/enrolments?class=${classId}`} className="admin-btn">Enrol a student</Link>
          <Link href={`/lms/classes/${classId}`} className="admin-btn-ghost">Open class page</Link>
        </div>
      </div>

      {sp.err && ERRORS[sp.err] && <p role="alert" className="text-red-300">{ERRORS[sp.err]}</p>}
      {sp.cal && /^\d+$/.test(sp.cal) && (
        <p role="status" className="text-(--color-green)">Google Calendar is up to date: {plural(Number(sp.cal), "session")} on the calendar.</p>
      )}

      {pending.length > 0 && (
        <section className="glass p-5 border border-amber-400/30">
          <h2 className="font-display text-lg font-semibold">Waiting for approval ({pending.length})</h2>
          <ul className="mt-3 divide-y divide-white/5">
            {pending.map((r) => (
              <li key={r.memberId} className="py-2 flex flex-wrap items-center gap-3">
                <span className="font-semibold">{r.name}</span>
                <span className="text-(--color-muted)">{r.email}</span>
                <span className="capitalize text-(--color-muted)">as {r.role}</span>
                <form action={setMemberStatus} className="ml-auto flex gap-2">
                  <input type="hidden" name="memberId" value={r.memberId} />
                  <button name="status" value="enrolled" className="admin-btn">Approve</button>
                  <button name="status" value="withdrawn" className="admin-btn-danger">Decline</button>
                </form>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="grid gap-5 2xl:grid-cols-[1fr_26rem] items-start">
        <section className="glass rounded-xl overflow-x-auto">
          <div className="px-5 py-3 border-b border-(--color-border) flex justify-between">
            <h2 className="font-display text-lg font-semibold">Members</h2>
            <span className="text-sm text-(--color-muted)">
              {plural(roster.filter((r) => r.role === "student" && r.status !== "walkin").length, "student")} · {plural(roster.filter((r) => r.role === "teacher").length, "teacher")}
              {roster.some((r) => r.status === "walkin") && ` · ${plural(roster.filter((r) => r.status === "walkin").length, "walk-in")}`}
            </span>
          </div>
          <table className="admin-table">
            <thead><tr><th>Name</th><th>Status</th><th>Role</th><th>Email</th><th className="text-right">Actions</th></tr></thead>
            <tbody>
              {roster.map((r) => (
                <tr key={r.memberId}>
                  <td className="font-semibold max-w-[14rem] truncate">{r.name}</td>
                  <td><MemberStatus status={r.status} /></td>
                  <td className="capitalize">{r.role}</td>
                  <td className="max-w-[16rem] truncate"><a href={`mailto:${r.email}`} className="hover:text-(--color-cyan)">{r.email}</a></td>
                  <td className="text-right">
                    <div className="inline-flex gap-2">
                      {r.role === "student" && r.status !== "walkin" && (
                        <form action={openContract}>
                          <input type="hidden" name="userId" value={r.userId} />
                          <button className="admin-btn-ghost" title="PEI-Student Contract">
                            {contracts.has(r.userId) ? `Contract: ${contracts.get(r.userId)}` : "Draft contract"}
                          </button>
                        </form>
                      )}
                      <form action={setMemberStatus} className="inline-flex gap-1">
                        <input type="hidden" name="memberId" value={r.memberId} />
                        <label htmlFor={`st-${r.memberId}`} className="sr-only">Status for {r.name}</label>
                        <select id={`st-${r.memberId}`} name="status" defaultValue={r.status} className="admin-input !min-h-[34px] !py-1 w-32">
                          {r.status === "walkin" && <option value="walkin">walk-in</option>}
                          {MEMBER_STATUSES.map((s) => <option key={s} value={s} className="capitalize">{s}</option>)}
                        </select>
                        <button className="admin-btn-ghost">Set</button>
                      </form>
                      <form action={removeMember}>
                        <input type="hidden" name="memberId" value={r.memberId} />
                        <button className="admin-btn-danger" aria-label={`Remove ${r.name}`}>Remove</button>
                      </form>
                    </div>
                  </td>
                </tr>
              ))}
              {roster.length === 0 && <tr><td colSpan={5} className="text-center text-(--color-muted) py-6">No members yet. Add them here, or share the Course Run ID {c.runCode} for self-registration.</td></tr>}
            </tbody>
          </table>
          <form action={addMember} className="p-5 border-t border-(--color-border) grid gap-3 md:grid-cols-[1fr_1fr_9rem_auto] items-end">
            <div>
              <label htmlFor="m-email" className="admin-label">Email</label>
              <input id="m-email" name="email" type="email" required className="admin-input" />
            </div>
            <div>
              <label htmlFor="m-name" className="admin-label">Name (new accounts)</label>
              <input id="m-name" name="name" className="admin-input" />
            </div>
            <div>
              <label htmlFor="m-role" className="admin-label">As</label>
              <select id="m-role" name="role" className="admin-input">
                <option value="student">Student</option>
                <option value="teacher">Teacher</option>
              </select>
            </div>
            <button className="admin-btn">Add to class</button>
          </form>
        </section>

        <section className="glass p-5">
          <h2 className="font-display text-lg font-semibold">Class details</h2>
          <form action={saveClass} className="mt-3 grid gap-3">
            <div>
              <label htmlFor="courseId" className="admin-label">Course</label>
              <select id="courseId" name="courseId" defaultValue={c.courseId} className="admin-input">
                {courseList.map((co) => <option key={co.id} value={co.id}>{co.title}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="title" className="admin-label">Class name</label>
              <input id="title" name="title" defaultValue={c.title ?? ""} className="admin-input" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="startDate" className="admin-label">Start date</label>
                <input id="startDate" name="startDate" type="date" defaultValue={c.startDate ?? ""} className="admin-input" />
              </div>
              <div>
                <label htmlFor="endDate" className="admin-label">End date</label>
                <input id="endDate" name="endDate" type="date" defaultValue={c.endDate ?? ""} className="admin-input" />
              </div>
            </div>
            <div>
              <label htmlFor="schedule" className="admin-label">Schedule</label>
              <input id="schedule" name="schedule" defaultValue={c.schedule ?? ""} className="admin-input" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="mode" className="admin-label">Mode</label>
                <select id="mode" name="mode" defaultValue={c.mode} className="admin-input">
                  <option value="online">Live online</option>
                  <option value="physical">In person</option>
                </select>
              </div>
              <div>
                <label htmlFor="status" className="admin-label">Status</label>
                <select id="status" name="status" defaultValue={c.status} className="admin-input">
                  {CLASS_STATUSES.map((s) => <option key={s} value={s} className="capitalize">{s}</option>)}
                </select>
              </div>
            </div>
            <div>
              <label htmlFor="meetingUrl" className="admin-label">Live class link</label>
              <input id="meetingUrl" name="meetingUrl" type="url" defaultValue={c.meetingUrl ?? ""} placeholder="https://zoom.us/j/…" className="admin-input" />
              <p className="mt-1 text-xs text-(--color-muted)">Leave empty for a live online class and the Google Calendar sync creates one Google Meet link for all its sessions.</p>
            </div>
            <div>
              <label htmlFor="whatsappUrl" className="admin-label">WhatsApp group invite link</label>
              <input id="whatsappUrl" name="whatsappUrl" defaultValue={c.whatsappUrl ?? ""} placeholder="https://chat.whatsapp.com/…" className="admin-input" />
            </div>
            <div>
              <label htmlFor="venue" className="admin-label">Venue (in-person classes)</label>
              <input id="venue" name="venue" defaultValue={c.venue ?? ""} className="admin-input" />
            </div>
            <button className="admin-btn">Save class</button>
          </form>
          <form action={deleteClass} className="mt-4 pt-4 border-t border-(--color-border) flex items-center justify-between gap-3">
            <span className="text-sm text-(--color-muted)">Delete only a class created by mistake.</span>
            <button className="admin-btn-danger">Delete class</button>
          </form>
        </section>
      </div>
      <section className="glass p-5 grid gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold">Timetable</h2>
          <p className="text-sm text-(--color-muted)">
            {sessionCount > 0
              ? `${plural(sessionCount, "session")} scheduled. Students see them on the class page and in their calendar; teachers add or correct single sessions on the class page (Attendance tab).`
              : "Create one session for every lesson of the course, on the weekdays the class meets. Check-in QR, attendance and the calendar all use these sessions."}
          </p>
        </div>
        {sessionCount > 0 && (
          <form action={syncCalendar} className="flex flex-wrap items-center gap-3">
            <button className="admin-btn-ghost" disabled={!calendarOn}>Sync to Google Calendar</button>
            <span className="text-sm text-(--color-muted)">
              {calendarOn
                ? "Sessions are written to the academy’s Google Calendar whenever the class changes; use this to do it now."
                : "Google Calendar sync is off. Choose a calendar under Settings → Credentials → Google Calendar."}
            </span>
          </form>
        )}
        {sessionCount > 0 && (
          <form action={moveSession} className="grid gap-3 md:grid-cols-[1fr_11rem_8rem_8rem_auto] items-end">
            <div>
              <label className="admin-label" htmlFor="mv-session">Move a session (students and teachers are emailed)</label>
              <select id="mv-session" name="sessionId" required className="admin-input">
                {timetable.map((s) => (
                  <option key={s.id} value={s.id}>{sessionText(s.sessionDate, s.startTime, s.endTime)}{s.title ? ` · ${s.title}` : ""}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="admin-label" htmlFor="mv-date">New date</label>
              <input id="mv-date" name="date" type="date" required className="admin-input" />
            </div>
            <div>
              <label className="admin-label" htmlFor="mv-start">Start</label>
              <input id="mv-start" name="startTime" type="time" required defaultValue="19:00" className="admin-input" />
            </div>
            <div>
              <label className="admin-label" htmlFor="mv-end">End</label>
              <input id="mv-end" name="endTime" type="time" required defaultValue="22:00" className="admin-input" />
            </div>
            <button className="admin-btn">Move session</button>
          </form>
        )}
        {sessionCount === 0 && (
          <form action={generateTimetable} className="grid gap-3 md:grid-cols-[11rem_1fr_8rem_8rem_auto] items-end">
            <div>
              <label htmlFor="tt-from" className="admin-label">First session</label>
              <input id="tt-from" name="from" type="date" required defaultValue={c.startDate ?? ""} className="admin-input" />
            </div>
            <fieldset>
              <legend className="admin-label">Class days</legend>
              <div className="flex flex-wrap gap-x-3 gap-y-1">
                {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d, i) => (
                  <label key={d} className="inline-flex items-center gap-1.5 min-h-[40px] cursor-pointer">
                    <input type="checkbox" name="day" value={(i + 1) % 7} className="w-4 h-4 accent-[#10B981]" />
                    <span>{d}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <div>
              <label htmlFor="tt-start" className="admin-label">Starts (SGT)</label>
              <input id="tt-start" name="startTime" type="time" required defaultValue="19:00" className="admin-input" />
            </div>
            <div>
              <label htmlFor="tt-end" className="admin-label">Ends (SGT)</label>
              <input id="tt-end" name="endTime" type="time" required defaultValue="22:00" className="admin-input" />
            </div>
            <button className="admin-btn">Generate timetable</button>
          </form>
        )}
      </section>
      {staff.roles.includes("admin") && <ClassBilling classId={classId} />}
    </div>
  );
}

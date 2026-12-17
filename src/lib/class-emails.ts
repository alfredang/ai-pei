/**
 * Scheduled class emails, set up as in ai-lms-tms (owner, 13 Dec 2026):
 *
 * - Class confirmation, `days` (7) before the class starts, from `time` (10:00 SGT):
 *   one email per class, To and CC from the template, every student in Bcc.
 * - Welcome to TIA PEI LMS, `days` (3) before the class starts, from 10:00 SGT: the same addressing.
 * - Module congratulations and certificate, from 18:30 SGT once a module's sessions are
 *   over and the student is Competent in its exams: one email per student per module,
 *   To the student, CC from the template, the Certificate of Achievement attached as a PDF.
 *
 * Students are the class's enrolled students whose PEI-Student Contract for the class has
 * been released to them (sent) or signed (owner, 16 Dec 2026: an unsigned student still gets
 * the confirmation and welcome); the certificate email waits for a signed contract; teachers and the To/CC addresses are never in Bcc. A student who joins (or signs)
 * after a class email went out gets it on a later run, in a message that Bccs only the
 * newcomers: the confirmation until the day before the class starts, the welcome until the
 * class ends. Every send is claimed first in `class_email_log` (unique per job, class,
 * student and module), so a run never sends twice, even with two servers up during a deploy.
 *
 * Each job is off until Admin switches it on (Company Settings → Class Emails). Mail goes
 * through sendSystemEmail: the Gmail OAuth mailbox (sales@tertiarycourses.com.sg), else SMTP.
 * The app-review demo course never gets class emails.
 */
import { and, asc, eq, inArray, lt, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { certificates, classMembers, classSessions, classes, courseModules, courses, studentContracts, users } from "@/db/schema";
import { classEmailLog } from "@/db/staff-schema";
import { FINAL, issueEarnedCertificates } from "@/lib/certificates";
import { renderCertificatePdf } from "@/lib/certificate-pdf";
import { sendSystemEmail } from "@/lib/email";
import { escalate, resolveEscalation } from "@/lib/escalations";
import { getTemplateAddressing, parseAddressList, renderEmailTemplate } from "@/lib/email-templates";
import { SITE_ORIGIN } from "@/lib/html-url";
import { formatDate, todaySgt } from "@/lib/lms";
import { classProgress } from "@/lib/progress";
import { APP_REVIEW_COURSE_SLUG } from "@/lib/review-login";
import { readSettings, writeSettings } from "@/lib/staff-settings";

export type ClassEmailKind = "confirmation" | "welcome" | "certificate";
export const CLASS_EMAIL_KINDS: ClassEmailKind[] = ["confirmation", "welcome", "certificate"];

export const CLASS_EMAIL_JOBS: Record<ClassEmailKind, { label: string; template: string; days: number; time: string; when: string }> = {
  confirmation: { label: "Class confirmation", template: "class_confirmation", days: 7, time: "10:00", when: "days before the class starts" },
  welcome: { label: "Welcome to TIA PEI LMS", template: "class_welcome", days: 3, time: "10:00", when: "days before the class starts" },
  certificate: { label: "Module congratulations and certificate", template: "module_certificate", days: 0, time: "18:30", when: "after each module is over" },
};

export type JobConfig = { on: boolean; days: number; time: string };
const SETTING = "class_email_jobs";
const BCC_BATCH = 50;

export async function getJobConfigs(): Promise<Record<ClassEmailKind, JobConfig>> {
  let saved: Partial<Record<ClassEmailKind, Partial<JobConfig>>> = {};
  try {
    saved = JSON.parse((await readSettings([SETTING]))[SETTING] || "{}");
  } catch {
    saved = {};
  }
  const out = {} as Record<ClassEmailKind, JobConfig>;
  for (const k of CLASS_EMAIL_KINDS) {
    const s = saved[k] ?? {};
    const days = Number.isInteger(s.days) && (s.days as number) >= 0 && (s.days as number) <= 60 ? (s.days as number) : CLASS_EMAIL_JOBS[k].days;
    const time = typeof s.time === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(s.time) ? s.time : CLASS_EMAIL_JOBS[k].time;
    out[k] = { on: s.on === true, days, time };
  }
  return out;
}

export async function saveJobConfigs(cfg: Record<ClassEmailKind, JobConfig>): Promise<void> {
  await writeSettings({ [SETTING]: JSON.stringify(cfg) });
}

// ── dates (all SGT) ─────────────────────────────────────────────────────────

function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function nowSgtTime(): string {
  return new Date().toLocaleTimeString("en-GB", { timeZone: "Asia/Singapore", hour: "2-digit", minute: "2-digit", hour12: false });
}

function time12(hhmm: string | null): string {
  if (!hhmm) return "";
  const [h, m] = hhmm.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

function weekday(iso: string): string {
  return new Date(`${iso}T00:00:00+08:00`).toLocaleDateString("en-SG", { weekday: "long", timeZone: "Asia/Singapore" });
}

// ── recipients and values ───────────────────────────────────────────────────

type ClassRow = { id: number; runCode: string; title: string | null; startDate: string | null; endDate: string | null; schedule: string | null; meetingUrl: string | null; courseTitle: string };

/** Enrolled students of the class whose contract for it is signed, or also only sent when `sentOk`. */
async function contractedStudents(classId: number, sentOk = false) {
  return db
    .select({ userId: users.id, name: users.name, email: users.email })
    .from(classMembers)
    .innerJoin(users, eq(users.id, classMembers.userId))
    .innerJoin(studentContracts, and(eq(studentContracts.classId, classMembers.classId), eq(studentContracts.userId, classMembers.userId)))
    .where(
      and(
        eq(classMembers.classId, classId),
        eq(classMembers.role, "student"),
        eq(classMembers.status, "enrolled"),
        eq(users.active, true),
        sentOk ? inArray(studentContracts.status, ["sent", "signed"]) : eq(studentContracts.status, "signed"),
      ),
    )
    .orderBy(asc(users.name));
}

async function teachersOf(classId: number) {
  return db
    .select({ name: users.name, email: users.email })
    .from(classMembers)
    .innerJoin(users, eq(users.id, classMembers.userId))
    .where(and(eq(classMembers.classId, classId), eq(classMembers.role, "teacher"), eq(classMembers.status, "enrolled")))
    .orderBy(asc(users.id));
}

async function classValues(c: ClassRow): Promise<Record<string, string>> {
  const sessions = await db
    .select({ date: classSessions.sessionDate, start: classSessions.startTime, end: classSessions.endTime })
    .from(classSessions)
    .where(eq(classSessions.classId, c.id))
    .orderBy(asc(classSessions.sessionDate), asc(classSessions.startTime));
  const first = sessions[0];
  const teachers = await teachersOf(c.id);
  return {
    COURSE: c.title ?? c.courseTitle,
    CLASS: c.runCode,
    START_DATE: formatDate(first?.date ?? c.startDate),
    END_DATE: formatDate(sessions[sessions.length - 1]?.date ?? c.endDate),
    SCHEDULE: c.schedule ?? "",
    FIRST_SESSION: first
      ? `${weekday(first.date)}, ${formatDate(first.date)}${first.start ? `, ${time12(first.start)}${first.end ? ` – ${time12(first.end)}` : ""} SGT` : ""}`
      : formatDate(c.startDate),
    SESSIONS: String(sessions.length),
    TEACHERS: teachers.map((t) => t.name).join(", "),
    // Always a link: the LMS, where the class link is posted, until the class has one.
    MEETING_URL: c.meetingUrl?.trim() || `${SITE_ORIGIN}/studentlogin`,
    LMS_URL: `${SITE_ORIGIN}/studentlogin`,
  };
}

/** Sample values for the template editor's preview and test email. */
export const SAMPLE_CLASS_VALUES: Record<string, string> = {
  COURSE: "Advanced Certificate in AI Security and Governance Management",
  CLASS: "TGS-2026065022-01-2027",
  START_DATE: "4 Jan 2027",
  END_DATE: "9 Apr 2027",
  SCHEDULE: "Mon, Wed, Fri 7–10 PM SGT",
  FIRST_SESSION: "Monday, 4 Jan 2027, 7:00 PM – 10:00 PM SGT",
  SESSIONS: "39",
  TEACHERS: "Dr. Alfred Ang, Dr Muhammed Siraj",
  MEETING_URL: "https://meet.google.com/abc-defg-hij",
  LMS_URL: `${SITE_ORIGIN}/studentlogin`,
  MODULE: "AI Governance Foundations",
  MODULE_NO: "1",
  CERT_NO: "TGS-2026065022-01-2027-M1-7",
  CERT_URL: `${SITE_ORIGIN}/lms/certificates`,
};

// ── the log (claims) ────────────────────────────────────────────────────────

async function sentTo(kind: ClassEmailKind, classId: number): Promise<Set<string>> {
  const rows = await db
    .select({ userId: classEmailLog.userId, moduleId: classEmailLog.moduleId })
    .from(classEmailLog)
    .where(and(eq(classEmailLog.job, kind), eq(classEmailLog.classId, classId), inArray(classEmailLog.status, ["sending", "sent"])));
  return new Set(rows.map((r) => `${r.userId}:${r.moduleId}`));
}

/** Claim (job, class, student, module) for sending; returns the user ids this run won. */
async function claim(kind: ClassEmailKind, classId: number, userIds: number[], moduleId = -1): Promise<number[]> {
  if (!userIds.length) return [];
  const rows = await db
    .insert(classEmailLog)
    .values(userIds.map((userId) => ({ job: kind, classId, userId, moduleId, status: "sending" })))
    .onConflictDoNothing({ target: [classEmailLog.job, classEmailLog.classId, classEmailLog.userId, classEmailLog.moduleId], where: sql`user_id IS NOT NULL` })
    .returning({ userId: classEmailLog.userId });
  return rows.map((r) => r.userId!).filter(Boolean);
}

async function settle(kind: ClassEmailKind, classId: number, userIds: number[], moduleId: number, error: string | null) {
  const mine = and(eq(classEmailLog.job, kind), eq(classEmailLog.classId, classId), eq(classEmailLog.moduleId, moduleId), inArray(classEmailLog.userId, userIds), eq(classEmailLog.status, "sending"));
  if (!error) {
    await db.update(classEmailLog).set({ status: "sent" }).where(mine);
    return;
  }
  // Release the claims so the next run tries again, and keep the error.
  await db.delete(classEmailLog).where(mine);
  await db.insert(classEmailLog).values({ job: kind, classId, userId: null, moduleId, status: "error", detail: error.slice(0, 2000) });
}

// ── runs ────────────────────────────────────────────────────────────────────

export type ClassEmailResult = {
  classId: number;
  runCode: string;
  status: "sent" | "nothing_new" | "would_send" | "error";
  recipients: string[]; // names (and module, for certificates) emailed or due
  error?: string;
};

export type RunSummary = { kind: ClassEmailKind; dryRun: boolean; to: string[]; cc: string[]; classes: ClassEmailResult[]; sent: number; errors: number };

async function liveClasses(): Promise<ClassRow[]> {
  return db
    .select({
      id: classes.id,
      runCode: classes.runCode,
      title: classes.title,
      startDate: classes.startDate,
      endDate: classes.endDate,
      schedule: classes.schedule,
      meetingUrl: classes.meetingUrl,
      courseTitle: courses.title,
    })
    .from(classes)
    .innerJoin(courses, eq(courses.id, classes.courseId))
    .where(and(ne(classes.status, "cancelled"), ne(courses.slug, APP_REVIEW_COURSE_SLUG)))
    .orderBy(asc(classes.startDate));
}

/** Is the class in this job's window today? */
function inWindow(kind: "confirmation" | "welcome", c: ClassRow, days: number, today: string): boolean {
  if (!c.startDate) return false;
  if (today < addDays(c.startDate, -days)) return false;
  if (kind === "confirmation") return today < c.startDate;
  return today <= (c.endDate ?? c.startDate);
}

async function runClassJob(kind: "confirmation" | "welcome", cfg: JobConfig, dryRun: boolean, onlyClassId?: number): Promise<RunSummary> {
  const job = CLASS_EMAIL_JOBS[kind];
  const addr = await getTemplateAddressing(job.template);
  const to = parseAddressList(addr.to).valid;
  const cc = parseAddressList(addr.cc).valid.filter((e) => !to.includes(e));
  const summary: RunSummary = { kind, dryRun, to, cc, classes: [], sent: 0, errors: 0 };
  if (!to.length) throw new Error(`The "${job.label}" template has no To address`);
  const today = todaySgt();

  for (const c of await liveClasses()) {
    if (onlyClassId ? c.id !== onlyClassId : !inWindow(kind, c, cfg.days, today)) continue;
    const result: ClassEmailResult = { classId: c.id, runCode: c.runCode, status: "nothing_new", recipients: [] };
    summary.classes.push(result);
    try {
      const skip = new Set([...to, ...cc, ...(await teachersOf(c.id)).map((t) => t.email.toLowerCase())]);
      const done = await sentTo(kind, c.id);
      const due = (await contractedStudents(c.id, true)).filter((s) => !skip.has(s.email.toLowerCase()) && !done.has(`${s.userId}:-1`));
      result.recipients = due.map((s) => s.name);
      if (!due.length) continue;
      if (dryRun) {
        result.status = "would_send";
        continue;
      }
      const { subject, html } = await renderEmailTemplate(job.template, await classValues(c));
      for (let i = 0; i < due.length; i += BCC_BATCH) {
        const batch = due.slice(i, i + BCC_BATCH);
        const won = await claim(kind, c.id, batch.map((s) => s.userId));
        const bcc = batch.filter((s) => won.includes(s.userId));
        if (!bcc.length) continue;
        try {
          await sendSystemEmail({ to: to.join(", "), cc, bcc: bcc.map((s) => s.email), subject, html });
          await settle(kind, c.id, won, -1, null);
          summary.sent += bcc.length;
          result.status = "sent";
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          await settle(kind, c.id, won, -1, msg);
          result.status = "error";
          result.error = msg;
          summary.errors++;
        }
      }
    } catch (err) {
      result.status = "error";
      result.error = err instanceof Error ? err.message : String(err);
      summary.errors++;
    }
  }
  return summary;
}

async function runCertificateJob(dryRun: boolean, onlyClassId?: number): Promise<RunSummary> {
  const job = CLASS_EMAIL_JOBS.certificate;
  const cc = parseAddressList((await getTemplateAddressing(job.template)).cc).valid;
  const summary: RunSummary = { kind: "certificate", dryRun, to: [], cc, classes: [], sent: 0, errors: 0 };
  const today = todaySgt();

  for (const c of await liveClasses()) {
    if (onlyClassId && c.id !== onlyClassId) continue;
    // Only classes with a module already over can have a module certificate due.
    if (!c.startDate || c.startDate >= today) continue;
    const [cls] = await db.select({ courseId: classes.courseId }).from(classes).where(eq(classes.id, c.id)).limit(1);
    const students = await contractedStudents(c.id);
    if (!students.length) continue;
    const result: ClassEmailResult = { classId: c.id, runCode: c.runCode, status: "nothing_new", recipients: [] };
    try {
      const done = await sentTo("certificate", c.id);
      const titles = new Map(
        (await db.select({ id: courseModules.id, title: courseModules.title }).from(courseModules).where(eq(courseModules.courseId, cls.courseId))).map((m) => [m.id, m.title]),
      );
      for (const s of students) {
        // Issue what the student has earned (module over, Competent in its exams); never on a dry run.
        if (!dryRun) await issueEarnedCertificates(c.id, s.userId);
        const p = await classProgress(c.id, cls.courseId, s.userId);
        const over = new Map(p.modules.filter((m) => m.id !== FINAL && m.state === "done" && m.competent).map((m) => [m.id, m.no]));
        const certs = (
          await db
            .select()
            .from(certificates)
            .where(and(eq(certificates.classId, c.id), eq(certificates.userId, s.userId), ne(certificates.moduleId, FINAL)))
        ).filter((x) => over.has(x.moduleId) && !done.has(`${s.userId}:${x.moduleId}`));
        // A dry run also lists the modules that are over and Competent but whose certificate is not issued yet.
        const pending = dryRun ? [...over.keys()].filter((m) => !certs.some((x) => x.moduleId === m) && !done.has(`${s.userId}:${m}`)) : [];
        for (const cert of certs) result.recipients.push(`${s.name} (Module ${over.get(cert.moduleId)})`);
        for (const m of pending) result.recipients.push(`${s.name} (Module ${over.get(m)})`);
        if (dryRun) continue;

        for (const cert of certs) {
          const won = await claim("certificate", c.id, [s.userId], cert.moduleId);
          if (!won.length) continue;
          try {
            const pdf = await renderCertificatePdf(cert.id);
            const { subject, html } = await renderEmailTemplate(job.template, {
              NAME: s.name,
              COURSE: c.title ?? c.courseTitle,
              CLASS: c.runCode,
              // Stored titles may already start "Module 1: …"; the template adds the number itself.
              MODULE: (titles.get(cert.moduleId) ?? cert.title).replace(/^Module\s+\d+\s*[:·.\-–]\s*/i, ""),
              MODULE_NO: String(over.get(cert.moduleId)),
              CERT_NO: cert.certNo,
              CERT_URL: `${SITE_ORIGIN}/lms/certificates/${cert.id}`,
            });
            await sendSystemEmail({
              to: s.email,
              cc: cc.filter((e) => e !== s.email.toLowerCase()),
              subject,
              html,
              attachments: [{ filename: `${cert.certNo} - ${s.name}.pdf`.replace(/[\\/:*?"<>|]/g, "-"), content: pdf, contentType: "application/pdf" }],
            });
            await settle("certificate", c.id, won, cert.moduleId, null);
            summary.sent++;
            result.status = "sent";
          } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            await settle("certificate", c.id, won, cert.moduleId, msg);
            result.status = "error";
            result.error = msg;
            summary.errors++;
          }
        }
      }
      if (dryRun && result.recipients.length) result.status = "would_send";
    } catch (err) {
      result.status = "error";
      result.error = err instanceof Error ? err.message : String(err);
      summary.errors++;
    }
    if (result.recipients.length || result.status === "error") summary.classes.push(result);
  }
  return summary;
}

/**
 * Run one job now. A dry run sends nothing and issues nothing; it reports who is due.
 * `onlyClassId` sends that class's email whatever the date window (Class Emails page).
 */
export async function runClassEmails(kind: ClassEmailKind, opts: { dryRun?: boolean; onlyClassId?: number } = {}): Promise<RunSummary> {
  const cfg = (await getJobConfigs())[kind];
  let summary: RunSummary;
  try {
    summary = kind === "certificate" ? await runCertificateJob(!!opts.dryRun, opts.onlyClassId) : await runClassJob(kind, cfg, !!opts.dryRun, opts.onlyClassId);
  } catch (err) {
    // The only job-wide stop: a confirmation or welcome template with no To address.
    const message = err instanceof Error ? err.message : String(err);
    if (!opts.dryRun && /no To address/.test(message)) {
      await escalate("class_email_no_to", `job:${kind}`, `${message}. Nothing is sent until it has one.`, `/admin/company/email-templates/${CLASS_EMAIL_JOBS[kind].template}`);
    }
    throw err;
  }
  if (opts.dryRun) return summary;
  if (kind !== "certificate") await resolveEscalation("class_email_no_to", `job:${kind}`);
  // Each class's result opens or closes its checkpoint (Agentic Workflows → Email Alerts).
  const point = kind === "certificate" ? "certificate_email_failed" : "class_email_failed";
  for (const r of summary.classes) {
    const ref = `${kind}:class:${r.classId}`;
    if (r.status === "error") await escalate(point, ref, `${CLASS_EMAIL_JOBS[kind].label}, ${r.runCode}: ${r.error ?? "send failed"}`, "/admin/company/class-emails");
    else if (r.status === "sent") await resolveEscalation(point, ref);
  }
  if (summary.sent || summary.errors) {
    console.log(`[class-emails] ${kind}: ${summary.sent} sent, ${summary.errors} error(s)`);
  }
  return summary;
}

/** Recent log rows for the Class Emails page. */
export async function recentClassEmailLog(limit = 60) {
  return db
    .select({
      id: classEmailLog.id,
      job: classEmailLog.job,
      runCode: classes.runCode,
      student: users.name,
      moduleId: classEmailLog.moduleId,
      status: classEmailLog.status,
      detail: classEmailLog.detail,
      createdAt: classEmailLog.createdAt,
    })
    .from(classEmailLog)
    .leftJoin(classes, eq(classes.id, classEmailLog.classId))
    .leftJoin(users, eq(users.id, classEmailLog.userId))
    .orderBy(sql`${classEmailLog.id} desc`)
    .limit(limit);
}

// ── the clock ───────────────────────────────────────────────────────────────

const g = globalThis as typeof globalThis & { __classEmailTicker?: NodeJS.Timeout; __classEmailBusy?: boolean };

/** Every job that is on runs on each tick from its time of day (SGT); the log keeps it to one send each. */
async function tick() {
  if (g.__classEmailBusy) return;
  g.__classEmailBusy = true;
  try {
    // A claim left "sending" for an hour belongs to a run that died mid-send: let it be retried.
    await db.delete(classEmailLog).where(and(eq(classEmailLog.status, "sending"), lt(classEmailLog.createdAt, new Date(Date.now() - 60 * 60 * 1000))));
    const cfg = await getJobConfigs();
    const now = nowSgtTime();
    for (const kind of CLASS_EMAIL_KINDS) {
      if (!cfg[kind].on || now < cfg[kind].time) continue;
      try {
        await runClassEmails(kind);
      } catch (err) {
        console.error(`[class-emails] ${kind} failed:`, err instanceof Error ? err.message : err);
      }
    }
  } catch (err) {
    console.error("[class-emails] tick failed:", err instanceof Error ? err.message : err);
  } finally {
    g.__classEmailBusy = false;
  }
}

/** Started once per server from instrumentation.ts: a check every 5 minutes. */
export function startClassEmailClock(): string {
  if (g.__classEmailTicker) return "already running";
  g.__classEmailTicker = setInterval(() => void tick(), 5 * 60 * 1000);
  g.__classEmailTicker.unref?.();
  setTimeout(() => void tick(), 60 * 1000).unref?.();
  return "every 5 min";
}

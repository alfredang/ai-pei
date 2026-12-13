import Link from "next/link";
import type { ReactNode } from "react";
import {
  HiArrowTopRightOnSquare,
  HiChevronDown,
  HiOutlineAcademicCap,
  HiOutlineBellAlert,
  HiOutlineBookOpen,
  HiOutlineChartBar,
  HiOutlineChatBubbleLeftRight,
  HiOutlineClipboardDocumentList,
  HiOutlineMagnifyingGlassPlus,
  HiOutlineClipboardDocumentCheck,
  HiOutlineDocumentText,
  HiOutlinePencilSquare,
  HiOutlineUsers,
  HiOutlineVideoCamera,
} from "react-icons/hi2";
import { ModuleTimeline } from "@/components/portal/ModuleTimeline";
import { lessonSlots } from "@/lib/course-topics";
import { ExpandAllButton } from "@/components/portal/ExpandAllButton";
import { Fold } from "@/components/portal/Fold";
import { HashOpen } from "@/components/portal/HashOpen";
import { lessonSubs, type LessonItem } from "@/lib/lesson-content";
import { byExamKind, examKindLabel, getExamBriefing } from "@/lib/exam-kinds";
import QRCode from "qrcode";
import { classQuizBoard } from "@/lib/quiz";
import { classProgress, type ModuleProgress } from "@/lib/progress";
import { notFound, redirect } from "next/navigation";
import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { and, asc, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  announcements,
  attendance,
  attendanceSignatures,
  classExams,
  classFeedback,
  classMembers,
  classSessions,
  classes,
  courseLessons,
  courseMaterials,
  courseModules,
  courses,
  examSubmissions,
  exams,
  quizAttempts,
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
import { CHECKIN_OPENS_BEFORE, LATE_AFTER, checkInWindow, checkinPath, validateSignature } from "@/lib/attendance";
import { SignaturePad } from "@/components/portal/SignaturePad";
import { AttendanceLive } from "@/components/portal/AttendanceLive";
import { googleCalendarUrl, normaliseWhatsappUrl } from "@/lib/class-links";
import { FEEDBACK_QUESTIONS, RATING_LABELS } from "@/lib/feedback";
import { requestOrigin } from "@/lib/request-origin";
import { syncClassCalendar } from "@/lib/google-calendar";
import { CopyLinkButton } from "@/components/portal/CopyLinkButton";
import { COVER_VERSION } from "@/components/admin/CardParts";
import { FINAL, certificatesForClass, classAwards, generateCertificates, revokeCertificates, studentCertificates } from "@/lib/certificates";

const TABS = [
  { key: "overview", label: "Overview" },
  { key: "announcements", label: "Announcements" },
  { key: "lessons", label: "Lessons" },
  { key: "materials", label: "Courseware" },
  { key: "attendance", label: "Attendance" },
  { key: "exams", label: "Exams" },
  { key: "feedback", label: "Feedback" },
  { key: "certificate", label: "Certificate" },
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

/** Re-check on every server action: the caller is a student of this class. */
async function studentContext(classId: number) {
  const user = await requirePortalUser();
  const ctx = await getClassForUser(classId, user);
  if (!ctx || ctx.view !== "student") throw new Error("Not allowed");
  return { user, ctx };
}

/** `&module=N` for a redirect, from a form's hidden `module` field (the module number). */
function moduleQuery(formData: FormData): string {
  const n = Number(formData.get("module"));
  return Number.isInteger(n) && n > 0 ? `&module=${n}` : "";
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
  searchParams: Promise<{ tab?: string; session?: string; err?: string; saved?: string; module?: string }>;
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
  // Lessons and Courseware are sections of the class page itself.
  const onePage = tab === "overview" || tab === "lessons" || tab === "materials";
  const base = `/lms/classes/${classId}`;
  // A course with modules runs as one class per module: `?module=N` scopes the
  // lessons, courseware, exams, feedback and certificate tabs to that module.
  const progress = await classProgress(classId, course.id, teaching ? null : user.id);
  const courseMods = progress.modules.filter((m) => m.id !== 0);
  // A class of one module is always that module; an older whole-course class picks one with `?module=N`.
  const mod = (progress.ownModuleId ? courseMods[0] : courseMods.find((m) => m.no === Number(sp.module))) ?? null;
  const modQ = mod ? `&module=${mod.no}` : "";
  // A module's own status, from its sessions; a finished or cancelled class closes every module.
  const shownStatus =
    !mod || mod.total === 0 || cls.status === "completed" || cls.status === "cancelled"
      ? cls.status
      : mod.state === "done" ? "completed" : mod.state === "current" ? "ongoing" : cls.status === "confirmed" ? "confirmed" : "scheduled";
  // The role this page is seen as, for the header and the class details.
  const roleLabel =
    view === "student"
      ? "Student"
      : view === "teacher"
        ? "Teacher"
        : user.activeRole === "principal" || (user.activeRole !== "admin" && !user.roles.includes("admin"))
          ? "Principal"
          : "Admin";

  // ── server actions (teacher) ─────────────────────────────────────────
  async function saveMeetingUrl(formData: FormData) {
    "use server";
    await teacherContext(classId);
    const url = String(formData.get("meetingUrl") ?? "").trim();
    if (url && !isHttpUrl(url)) redirect(`${base}?tab=overview&err=url`);
    await db.update(classes).set({ meetingUrl: url || null }).where(eq(classes.id, classId));
    revalidatePath(base);
  }

  async function saveWhatsappUrl(formData: FormData) {
    "use server";
    await teacherContext(classId);
    const raw = String(formData.get("whatsappUrl") ?? "").trim();
    const url = raw ? normaliseWhatsappUrl(raw) : null;
    if (raw && !url) redirect(`${base}?tab=overview&err=whatsapp`);
    await db.update(classes).set({ whatsappUrl: url }).where(eq(classes.id, classId));
    revalidatePath(base);
    redirect(`${base}?tab=overview&saved=1`);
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
    const origin = await requestOrigin();
    after(async () => {
      await syncClassCalendar(classId, origin);
    });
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
      // Reason of absence is kept only for absent / excused marks.
      const reason =
        status === "absent" || status === "excused" ? String(formData.get(`reason_${uid}`) ?? "").trim().slice(0, 255) || null : null;
      await db
        .insert(attendance)
        .values({ sessionId, userId: uid, status, reason, markedById: user.id })
        .onConflictDoUpdate({
          target: [attendance.sessionId, attendance.userId],
          set: { status, reason, markedById: user.id, markedAt: new Date() },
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

  async function signAsTeacher(formData: FormData) {
    "use server";
    const { user } = await teacherContext(classId);
    const sessionId = Number(formData.get("sessionId"));
    const [s] = await db
      .select()
      .from(classSessions)
      .where(and(eq(classSessions.id, sessionId), eq(classSessions.classId, classId)))
      .limit(1);
    // Current or past sessions only, as on the storefront.
    if (!s || s.sessionDate > todaySgt()) redirect(`${base}?tab=attendance&session=${sessionId}&err=future`);
    const image = validateSignature(formData.get("signature"));
    if (!image) redirect(`${base}?tab=attendance&session=${sessionId}&err=signature`);
    await db
      .insert(attendanceSignatures)
      .values({ sessionId, userId: user.id, signerRole: "teacher", image, signerName: user.name, capturedById: user.id })
      .onConflictDoUpdate({
        target: [attendanceSignatures.sessionId, attendanceSignatures.userId, attendanceSignatures.signerRole],
        set: { image, signedAt: new Date(), signerName: user.name, capturedById: user.id },
      });
    revalidatePath(base);
    redirect(`${base}?tab=attendance&session=${sessionId}&saved=1`);
  }

  async function saveFeedback(formData: FormData) {
    "use server";
    const { user } = await studentContext(classId);
    const ratings: Record<string, number> = {};
    for (const q of FEEDBACK_QUESTIONS) {
      const n = Number(formData.get(`q_${q.key}`));
      if (!Number.isInteger(n) || n < 1 || n > 5) redirect(`${base}?tab=feedback${moduleQuery(formData)}&err=rating`);
      ratings[q.key] = n;
    }
    // The overall rating is the average of the three answers.
    const rating = Math.round(Object.values(ratings).reduce((a, b) => a + b, 0) / FEEDBACK_QUESTIONS.length);
    const comments = String(formData.get("comments") ?? "").trim().slice(0, 5000) || null;
    // Feedback on one module of this course, or on the whole course (0).
    const wanted = Number(formData.get("moduleId")) || 0;
    const [own] = wanted
      ? await db.select({ id: courseModules.id }).from(courseModules).where(and(eq(courseModules.id, wanted), eq(courseModules.courseId, course.id))).limit(1)
      : [];
    const moduleId = own?.id ?? 0;
    await db
      .insert(classFeedback)
      .values({ classId, userId: user.id, moduleId, rating, ratings, comments })
      .onConflictDoUpdate({
        target: [classFeedback.classId, classFeedback.userId, classFeedback.moduleId],
        set: { rating, ratings, comments, updatedAt: new Date() },
      });
    revalidatePath(base);
    redirect(`${base}?tab=feedback${moduleQuery(formData)}&saved=1`);
  }

  async function issueCertificates(formData: FormData) {
    "use server";
    const { user } = await teacherContext(classId);
    const one = Number(formData.get("userId"));
    await generateCertificates(classId, user.id, formData.get("all") === "1" ? undefined : [one], Number(formData.get("moduleId")) || undefined);
    revalidatePath(base);
    redirect(`${base}?tab=certificate${moduleQuery(formData)}&saved=1`);
  }

  async function revokeCertificate(formData: FormData) {
    "use server";
    await teacherContext(classId);
    await revokeCertificates(classId, Number(formData.get("userId")));
    revalidatePath(base);
    redirect(`${base}?tab=certificate`);
  }

  return (
    <div className="grid gap-4">
      <nav className="text-sm text-(--color-muted)" aria-label="Breadcrumb">
        <Link href="/lms" className="hover:text-(--color-cyan)">My Classes</Link> <span aria-hidden>›</span>{" "}
        {mod ? (
          <>
            <Link href={base} className="font-mono hover:text-(--color-cyan)">{cls.runCode}</Link> <span aria-hidden>›</span> Module {mod.no}
          </>
        ) : (
          <span className="font-mono">{cls.runCode}</span>
        )}
      </nav>

      <header className="portal-panel p-5 grid gap-4 lg:grid-cols-[1fr_auto] items-center">
        <div className="min-w-0">
          <h1 className="page-title leading-tight">
            {mod ? mod.title : (cls.title ?? course.title)}
          </h1>
          {mod && <p className="mt-1 font-medium">{cls.title ?? course.title}</p>}
          <p className="mt-2 text-(--color-muted) meta-line">
            <span className="font-mono">{cls.runCode}</span>
            {mod && <span>Module {mod.no} of {progress.moduleCount}</span>}
            <span>{(mod ? dateRange(mod.start, mod.end) : dateRange(cls.startDate, cls.endDate)) || "Dates to be confirmed"}</span>
            {cls.schedule && <span>{cls.schedule}</span>}
            <span>{cls.mode === "online" ? "Live online" : cls.venue ?? "In person"}</span>
            <span>
              Viewing as {roleLabel}
            </span>
          </p>
        </div>
        <div className="flex items-center gap-3">
          <ClassStatus status={shownStatus} />
          {cls.meetingUrl && cls.status !== "completed" && cls.status !== "cancelled" && (
            <a href={cls.meetingUrl} target="_blank" rel="noopener noreferrer" className="portal-btn inline-flex items-center px-5">
              Join live class
            </a>
          )}
        </div>
      </header>

      {/* A module page is a course of its own: no switcher there (the breadcrumb leads back).
          Only the whole-course view of an older whole-course class lists its modules. */}
      {courseMods.length > 0 && !progress.ownModuleId && !mod && (
        <nav className="flex flex-wrap items-center gap-2" aria-label="Modules of this course">
          <span className="text-sm text-(--color-muted)">Modules:</span>
          {courseMods.map((m) => (
            <Link key={m.no} href={`${base}?tab=${tab}&module=${m.no}`} title={m.title} className="portal-btn-ghost">
              Module {m.no}
            </Link>
          ))}
        </nav>
      )}

      {/* One page of sections, as the ai-mms class page; attendance, exams, feedback,
          certificates and the roster open as pages of their own with a way back. */}
      {!onePage && (
        <Link href={mod ? `${base}?module=${mod.no}` : base} className="portal-link text-sm justify-self-start">
          ← Back to class
        </Link>
      )}

      {onePage && (
        <Overview
          cls={cls}
          course={course}
          roleLabel={roleLabel}
          teaching={teaching}
          wholeCourse={!mod}
          timeline={
            // Module progress and upcoming sessions belong to the whole course (Certificate course → modules → topics), never to one module's page.
            mod ? null : (
              <ModuleTimeline
                title="Module progress"
                progress={progress}
                student={!teaching}
                collapsible
              />
            )
          }
          courseware={<Materials courseId={course.id} teaching={teaching} moduleId={mod?.id ?? null} />}
          lessons={<Lessons courseId={course.id} classId={classId} onlyModule={mod?.no ?? 0} userId={user.id} teaching={teaching} base={base} />}
          exam={
            <>
              <ExamBriefing />
              <ExamSection classId={classId} courseId={course.id} userId={user.id} teaching={teaching} base={base} toggle={toggleExam} moduleId={mod?.id ?? null} />
            </>
          }
          results={teaching ? <TeacherResults classId={classId} courseId={course.id} base={base} modQ={modQ} moduleId={mod?.id ?? null} /> : null}
          feedback={<CourseFeedbackQr classId={classId} base={base} modQ={modQ} teaching={teaching} moduleId={mod?.id ?? null} />}
          certificate={<CertificateCard classId={classId} userId={user.id} teaching={teaching} mod={mod} ownModule={!!progress.ownModuleId} base={base} modQ={modQ} />}
          quizResults={teaching ? <QuizResults classId={classId} courseId={course.id} base={base} mod={mod} /> : null}
          saveMeetingUrl={saveMeetingUrl}
          saveWhatsappUrl={saveWhatsappUrl}
          base={base}
          modQ={modQ}
          error={sp.err}
        />
      )}
      {tab === "announcements" && (
        <Announcements classId={classId} teaching={teaching} post={postAnnouncement} remove={deleteAnnouncement} />
      )}
      {tab === "attendance" &&
        (teaching ? (
          <TeacherAttendance classId={classId} base={base} sessionParam={sp.session} addSession={addSession} save={saveAttendance} sign={signAsTeacher} userId={user.id} notice={sp.err ?? (sp.saved ? "saved" : null)} />
        ) : (
          <StudentAttendance classId={classId} userId={user.id} />
        ))}
      {tab === "exams" && (
        <Exams classId={classId} courseId={course.id} userId={user.id} teaching={teaching} base={base} toggle={toggleExam} moduleId={mod?.id ?? null} />
      )}
      {tab === "feedback" &&
        (teaching ? (
          <FeedbackSummary classId={classId} base={base} mod={mod} />
        ) : (
          <FeedbackForm classId={classId} userId={user.id} save={saveFeedback} saved={!!sp.saved} error={sp.err === "rating"} mod={mod} />
        ))}
      {tab === "certificate" &&
        (teaching ? (
          <TeacherCertificates classId={classId} issue={issueCertificates} revoke={revokeCertificate} mod={mod} />
        ) : (
          <StudentCertificate classId={classId} userId={user.id} mod={mod} ownModule={!!progress.ownModuleId} />
        ))}
      {tab === "students" && teaching && <Students classId={classId} />}
    </div>
  );
}

/* ─── Overview ─────────────────────────────────────────────────────────── */

async function Overview({
  cls,
  course,
  roleLabel,
  teaching,
  wholeCourse,
  timeline,
  courseware,
  lessons: lessonsPanel,
  exam: examPanel,
  results,
  feedback,
  certificate,
  quizResults,
  saveMeetingUrl,
  saveWhatsappUrl,
  base,
  modQ,
  error,
}: {
  cls: typeof classes.$inferSelect;
  course: typeof courses.$inferSelect;
  roleLabel: string;
  teaching: boolean;
  /** No module chosen: the whole-course view, which alone shows module progress and upcoming sessions. */
  wholeCourse: boolean;
  timeline: ReactNode;
  /** The Courseware and Lessons tabs, shown on the overview too, as on the ai-mms class page. */
  courseware: ReactNode;
  lessons: ReactNode;
  /** The Exam Briefing and Exam sections (exams the trainer publishes), as in ai-lms-tms. */
  exam: ReactNode;
  /** The teacher's Exam Grading and Post Course Feedback Summary panels. */
  results: ReactNode;
  /** Course Feedback (QR, link, reviews), beside the certificate as on ai-mms. */
  feedback: ReactNode;
  certificate: ReactNode;
  /** The teacher's Quiz Results, the last section. */
  quizResults: ReactNode;
  saveMeetingUrl: (f: FormData) => Promise<void>;
  saveWhatsappUrl: (f: FormData) => Promise<void>;
  base: string;
  modQ: string;
  error?: string;
}) {
  const classId = cls.id;
  const { meetingUrl, whatsappUrl } = cls;
  const [sessions, teachers, [latest], [modules], [lessons], origin, quizCount] = await Promise.all([
    db
      .select()
      .from(classSessions)
      .where(eq(classSessions.classId, classId))
      .orderBy(asc(classSessions.sessionDate), asc(classSessions.startTime)),
    db
      .select({ name: users.name })
      .from(classMembers)
      .innerJoin(users, eq(users.id, classMembers.userId))
      .where(and(eq(classMembers.classId, classId), eq(classMembers.role, "teacher"), eq(classMembers.status, "enrolled"))),
    db.select().from(announcements).where(eq(announcements.classId, classId)).orderBy(desc(announcements.createdAt)).limit(1),
    db.select({ n: sql<number>`count(*)::int` }).from(courseModules).where(eq(courseModules.courseId, cls.courseId)),
    db.select({ n: sql<number>`count(*)::int` }).from(courseLessons).where(eq(courseLessons.courseId, cls.courseId)),
    requestOrigin(),
    teaching
      ? db.select({ n: sql<number>`count(*)::int` }).from(courseLessons).where(and(eq(courseLessons.courseId, cls.courseId), sql`jsonb_array_length(${courseLessons.quiz}) > 0`)).then((r) => r[0]?.n ?? 0)
      : 0,
  ]);
  const today = todaySgt();
  const upcoming = sessions.filter((s) => s.sessionDate >= today).slice(0, 5);
  const openNow = sessions.find((s) => checkInWindow(s));
  const nextSession = sessions.find((s) => s.sessionDate >= today);
  // Contact hours from the timetable (start to end of every live session).
  const toMin = (t: string | null) => (t && /^\d{2}:\d{2}$/.test(t) ? Number(t.slice(0, 2)) * 60 + Number(t.slice(3)) : null);
  const minutes = sessions.reduce((sum, s) => {
    const a = toMin(s.startTime);
    const b = toMin(s.endTime);
    return a !== null && b !== null && b > a ? sum + (b - a) : sum;
  }, 0);
  const hours = Math.round((minutes / 60) * 10) / 10;
  const live = cls.status !== "completed" && cls.status !== "cancelled";
  const calendarOpts = { classTitle: cls.title ?? course.title, runCode: cls.runCode, meetingUrl, classUrl: `${origin}${base}` };
  // The section menu, as on ai-mms: each link jumps to its section on this page and opens it.
  const quickLinks = [
    { href: "#e-attendance", label: "E-Attendance", Icon: HiOutlineClipboardDocumentCheck },
    { href: "#announcement", label: "Announcements", Icon: HiOutlineBellAlert },
    { href: "#courseware", label: "Courseware", Icon: HiOutlineDocumentText },
    { href: "#lessons-card", label: "Lessons", Icon: HiOutlineBookOpen },
    { href: "#exam", label: "Exam", Icon: HiOutlinePencilSquare },
    { href: "#course-feedback", label: "Course Feedback", Icon: HiOutlineChatBubbleLeftRight },
    { href: "#certificate", label: teaching ? "Certificates" : "Certificate", Icon: HiOutlineAcademicCap },
    ...(teaching && quizCount > 0 ? [{ href: "#quiz-results", label: "Quiz Results", Icon: HiOutlineChartBar }] : []),
    ...(teaching ? [{ href: `${base}?tab=students${modQ}`, label: "Students", Icon: HiOutlineUsers }] : []),
  ];

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(18rem,24rem)_1fr] items-start">
      <HashOpen />
      <aside className="grid gap-4">
        <Fold id="course-details" title="Course details">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`/api/course-cover/${encodeURIComponent(course.slug)}?style=midnight&v=${COVER_VERSION}`}
            alt=""
            width={1200}
            height={630}
            className="w-full h-auto rounded-lg border border-(--color-border)"
          />
          <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
            <dt className="text-(--color-muted)">Course</dt>
            <dd className="text-right font-semibold">{course.title}</dd>
            {course.courseCode && (
              <>
                <dt className="text-(--color-muted)">Course code</dt>
                <dd className="text-right font-mono font-semibold">{course.courseCode}</dd>
              </>
            )}
            <dt className="text-(--color-muted)">Modules</dt>
            <dd className="text-right font-semibold">{modules?.n ?? 0}</dd>
            <dt className="text-(--color-muted)">Lessons</dt>
            <dd className="text-right font-semibold">{lessons?.n ?? 0}</dd>
          </dl>
          <dl className="mt-4 pt-4 border-t border-(--color-border) grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
            <dt className="font-semibold">Live sessions</dt>
            <dd className="text-right font-semibold">{sessions.length || "To be scheduled"}</dd>
            <dt className="text-(--color-muted)">Contact hours</dt>
            <dd className="text-right font-semibold">{hours ? `${hours} hrs` : "To be confirmed"}</dd>
            {course.assessment && (
              <>
                <dt className="text-(--color-muted)">Exam</dt>
                <dd className="text-right font-semibold">{course.assessment}</dd>
              </>
            )}
          </dl>
        </Fold>

        <Fold id="class-details" title="Class details">
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm items-center">
            <dt className="text-(--color-muted)">Course Run ID</dt>
            <dd className="text-right font-mono font-semibold">{cls.runCode}</dd>
            <dt className="text-(--color-muted)">Class start date</dt>
            <dd className="text-right font-semibold">{cls.startDate ? formatDate(cls.startDate) : "To be confirmed"}</dd>
            <dt className="text-(--color-muted)">Class end date</dt>
            <dd className="text-right font-semibold">{cls.endDate ? formatDate(cls.endDate) : "To be confirmed"}</dd>
            {cls.schedule && (
              <>
                <dt className="text-(--color-muted)">Schedule</dt>
                <dd className="text-right font-semibold">{cls.schedule}</dd>
              </>
            )}
            <dt className="text-(--color-muted)">Mode of Training</dt>
            <dd className="text-right font-semibold">{cls.mode === "online" ? "Virtual" : cls.venue ?? "In person"}</dd>
            <dt className="text-(--color-muted)">Class status</dt>
            <dd className="text-right"><ClassStatus status={cls.status} /></dd>
            <dt className="text-(--color-muted)">{teachers.length > 1 ? "Teachers" : "Teacher"}</dt>
            <dd className="text-right font-semibold">{teachers.map((t) => t.name).join(", ") || "To be assigned"}</dd>
            <dt className="text-(--color-muted)">Your role</dt>
            <dd className="text-right font-semibold">{roleLabel}</dd>
          </dl>
        </Fold>

        <nav aria-label="Class sections" className="portal-panel p-3 grid">
          {quickLinks.map(({ href, label, Icon }) => (
            <Link key={href} href={href} className="flex items-center gap-3 rounded-md px-2 py-2 font-medium text-(--color-cyan) hover:bg-(--color-bg-elevated)">
              <Icon aria-hidden className="h-5 w-5 shrink-0" />
              {label}
            </Link>
          ))}
        </nav>
      </aside>

      <div className="grid gap-4 min-w-0">
        <Fold id="e-attendance" title="E-Attendance">
          <div className="flex flex-wrap items-center gap-4 rounded-lg border border-(--color-border) p-4">
            <HiOutlineClipboardDocumentCheck aria-hidden className="h-7 w-7 text-(--color-cyan) shrink-0" />
            <div className="flex-1 min-w-[12rem]">
              <div className="font-semibold">
                {openNow ? "Check-in is open for today's session" : nextSession ? `Next session ${formatDate(nextSession.sessionDate)}` : "No sessions to check in to"}
              </div>
              <div className="text-sm text-(--color-muted)">
                {openNow
                  ? `${openNow.startTime ?? ""}${openNow.endTime ? `–${openNow.endTime}` : ""} SGT${openNow.title ? ` · ${openNow.title}` : ""}`
                  : `Check-in opens ${CHECKIN_OPENS_BEFORE} minutes before each session for Course Run ${cls.runCode}.`}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {openNow && !teaching && <Link href={checkinPath(classId)} className="portal-btn-sm">Check in</Link>}
              {teaching && <Link href={`${base}/qr?show=checkin`} className="portal-btn-sm">Check-in QR</Link>}
              <Link href={`${base}?tab=attendance`} className="portal-btn-ghost">{teaching ? "Take attendance" : "My attendance"}</Link>
            </div>
          </div>
        </Fold>

        {timeline}

        {wholeCourse && (
        <Fold id="upcoming" title="Upcoming sessions" action={<Link href="/lms/calendar" className="portal-link text-sm">Calendar and Google Calendar sync</Link>}>
          {upcoming.length === 0 ? (
            <p className="text-(--color-muted)">No upcoming sessions are scheduled.</p>
          ) : (
            <ul className="-my-2 divide-y divide-(--color-border)">
              {upcoming.map((s) => (
                <li key={s.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold">{s.sessionDate === today ? "Today" : formatDate(s.sessionDate)}</span>
                  <span className="text-(--color-muted) flex-1 min-w-[10rem]">
                    {s.startTime ? `${s.startTime}–${s.endTime ?? ""} SGT` : "Time to be confirmed"}
                    {s.title ? ` · ${s.title}` : ""}
                  </span>
                  <a href={googleCalendarUrl(s, calendarOpts)} target="_blank" rel="noopener noreferrer" className="portal-link text-sm">
                    Add to Google Calendar
                  </a>
                </li>
              ))}
            </ul>
          )}
        </Fold>
        )}

        <Fold id="announcement" title="Announcements" action={<Link href={`${base}?tab=announcements`} className="portal-link text-sm">{teaching ? "Post or view all" : "View all"}</Link>}>
          {latest ? (
            <div>
              <div className="font-semibold">{latest.title}</div>
              <p className="mt-1 text-sm text-(--color-muted) line-clamp-3 whitespace-pre-line">{latest.body}</p>
            </div>
          ) : (
            <p className="text-(--color-muted)">No announcements yet.</p>
          )}
        </Fold>

        <Fold id="virtual-link" title="Virtual class link">
          <div className="flex flex-wrap items-center gap-4 rounded-lg border border-(--color-border) p-4">
            <HiOutlineVideoCamera aria-hidden className="h-7 w-7 text-(--color-cyan) shrink-0" />
            <div className="flex-1 min-w-[12rem]">
              <div className="font-semibold">{meetingUrl ? "Live online class" : "Link not added yet"}</div>
              <div className="text-sm text-(--color-muted) break-all">
                {meetingUrl ?? (teaching ? "Add the Zoom, Teams or Google Meet link for this class." : "Your teacher shares the link before the first session.")}
              </div>
            </div>
            {meetingUrl && (
              <div className="flex flex-wrap gap-2">
                {live && <a href={meetingUrl} target="_blank" rel="noopener noreferrer" className="portal-btn-sm">Join live class</a>}
                <CopyLinkButton value={meetingUrl} />
              </div>
            )}
          </div>
          {error === "url" && <p className="status-text status-bad">The link must be a full https:// address.</p>}
          {teaching && (
            <form action={saveMeetingUrl} className="grid gap-2">
              <label htmlFor="meetingUrl" className="portal-label">Live class link (Zoom, Teams or Meet)</label>
              <div className="flex gap-2">
                <input id="meetingUrl" name="meetingUrl" type="url" defaultValue={meetingUrl ?? ""} placeholder="https://zoom.us/j/…" className="portal-input" />
                <button className="portal-btn-sm">Save</button>
              </div>
              <p className="text-xs text-(--color-muted)">The link is added to every session in Google Calendar and the calendar feed.</p>
            </form>
          )}
        </Fold>

        <Fold id="whatsapp" title="WhatsApp group">
          {whatsappUrl ? (
            <div className="flex flex-wrap items-center gap-2">
              <a href={whatsappUrl} target="_blank" rel="noopener noreferrer" className="portal-btn inline-flex items-center px-5">Join WhatsApp Group</a>
              {teaching && <Link href={`${base}/qr?show=whatsapp`} className="portal-btn-ghost">Show QR</Link>}
              {teaching && <CopyLinkButton value={whatsappUrl} />}
            </div>
          ) : (
            <p className="text-(--color-muted)">{teaching ? "Create a WhatsApp group for this class and paste its invite link here. Students see the link and QR on this page." : "Your teacher has not shared a class WhatsApp group yet."}</p>
          )}
          {error === "whatsapp" && <p className="status-text status-bad">Paste a WhatsApp group invite link, such as https://chat.whatsapp.com/AbCdEfGh123456.</p>}
          {teaching && (
            <form action={saveWhatsappUrl} className="grid gap-2">
              <label htmlFor="whatsappUrl" className="portal-label">Group invite link</label>
              <div className="flex gap-2">
                <input id="whatsappUrl" name="whatsappUrl" defaultValue={whatsappUrl ?? ""} placeholder="https://chat.whatsapp.com/…" className="portal-input" />
                <button className="portal-btn-sm">Save</button>
              </div>
              <p className="text-xs text-(--color-muted)">In WhatsApp: Group info → Invite via link → Copy link. Save an empty box to remove the group.</p>
            </form>
          )}
        </Fold>

        {courseware}

        <Fold id="lessons-card" title="Lessons">
          {lessonsPanel}
        </Fold>

        {examPanel}

        {results}

        <div className="grid gap-4 xl:grid-cols-2 items-start">
          {feedback}
          {certificate}
        </div>

        {quizResults}
      </div>
    </div>
  );
}

/**
 * The teacher's results on the overview: exams waiting to be graded and the
 * course feedback so far, for the module shown (or the whole course).
 */
async function TeacherResults({ classId, courseId, base, modQ, moduleId }: { classId: number; courseId: number; base: string; modQ: string; moduleId: number | null }) {
  const [published, subs, roster, feedback] = await Promise.all([
    db.select().from(exams).where(and(eq(exams.courseId, courseId), eq(exams.status, "published"))).orderBy(asc(exams.id)),
    db.select().from(examSubmissions).where(eq(examSubmissions.classId, classId)),
    classRoster(classId),
    db.select().from(classFeedback).where(and(eq(classFeedback.classId, classId), eq(classFeedback.moduleId, moduleId ?? 0))),
  ]);
  const list = published.filter((e) => !moduleId || e.moduleId === moduleId);
  const ids = new Set(list.map((e) => e.id));
  const mine = subs.filter((x) => ids.has(x.examId));
  const students = roster.filter((r) => r.role === "student" && r.status !== "withdrawn");
  const avg = (ns: number[]) => (ns.length ? ns.reduce((a, b) => a + b, 0) / ns.length : null);
  const rating = avg(feedback.map((f) => f.rating));

  return (
    <>
      <Fold id="exam-grading" title="Exam Grading">
        {list.length === 0 && <p className="text-(--color-muted)">No published exams for this {moduleId ? "module" : "course"} yet.</p>}
        {list.map((e) => {
          const these = mine.filter((x) => x.examId === e.id);
          const waiting = these.filter((x) => !x.result).length;
          return (
            <Link key={e.id} href={`${base}/exams/${e.id}`} className="flex items-center gap-3 rounded-lg border border-(--color-border) bg-(--color-bg) px-4 py-3 hover:border-(--color-cyan)">
              <HiOutlinePencilSquare aria-hidden className="h-6 w-6 shrink-0 text-(--color-cyan)" />
              <span className="flex-1 min-w-0">
                <span className="block font-semibold truncate">{e.title}</span>
                <span className="block text-sm text-(--color-muted)">
                  {plural(these.length, "submission")} · {waiting ? `${waiting} to grade` : these.length ? "all graded" : "none yet"}
                </span>
              </span>
              <HiArrowTopRightOnSquare aria-hidden className="h-5 w-5 shrink-0 text-(--color-muted)" />
            </Link>
          );
        })}
        {list.length > 0 && <Link href={`${base}?tab=exams${modQ}`} className="portal-link text-sm justify-self-start">Open or close exams</Link>}
      </Fold>

      <Fold id="feedback-summary" title="Post Course Feedback Summary" action={<Link href={`${base}?tab=feedback${modQ}`} className="portal-link text-sm">View all feedback</Link>}>
        <div className="flex flex-wrap gap-8">
          <div>
            <div className="text-sm text-(--color-muted)">Average rating</div>
            <div className="font-display text-2xl font-bold">{rating === null ? "–" : `${rating.toFixed(1)} / 5`}</div>
          </div>
          <div>
            <div className="text-sm text-(--color-muted)">Responses</div>
            <div className="font-display text-2xl font-bold">{feedback.length} of {students.length}</div>
          </div>
          {FEEDBACK_QUESTIONS.map((q) => {
            const a = avg(feedback.map((f) => f.ratings?.[q.key]).filter((n): n is number => typeof n === "number"));
            return (
              <div key={q.key}>
                <div className="text-sm text-(--color-muted)">{q.short}</div>
                <div className="font-display text-2xl font-bold">{a === null ? "–" : `${a.toFixed(1)} / 5`}</div>
              </div>
            );
          })}
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={`${base}/qr?show=feedback${modQ}`} className="portal-btn-sm">Feedback QR</Link>
        </div>
      </Fold>

    </>
  );
}

/**
 * Course Feedback, as on ai-mms: the QR and link to this class's feedback form
 * (the module's form in a module class). Teachers show it on screen; students open it.
 */
async function CourseFeedbackQr({ classId, base, modQ, teaching, moduleId }: { classId: number; base: string; modQ: string; teaching: boolean; moduleId: number | null }) {
  const [origin, reviews] = await Promise.all([
    requestOrigin(),
    teaching
      ? db.select({ n: sql<number>`count(*)::int` }).from(classFeedback).where(and(eq(classFeedback.classId, classId), eq(classFeedback.moduleId, moduleId ?? 0))).then((r) => r[0]?.n ?? 0)
      : 0,
  ]);
  const url = `${origin}${base}?tab=feedback${modQ}`;
  const svg = await QRCode.toString(url, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#0b1f17", light: "#ffffff" } });
  return (
    <Fold id="course-feedback" title="Course Feedback">
      <div className="rounded-xl border border-(--color-border) overflow-hidden">
        <div className="flex items-center gap-3 bg-(--ui-btn) text-(--ui-btn-fg) px-5 py-3.5">
          <HiOutlineClipboardDocumentList aria-hidden className="h-6 w-6 shrink-0" />
          <span className="flex-1 font-display text-lg font-bold">Course Feedback</span>
          {teaching && (
            <Link href={`/lms/classes/${classId}/qr?show=feedback${modQ}`} aria-label="Show the feedback QR full screen" title="Show full screen" className="rounded-md p-1 hover:bg-(--ui-btn-hover)">
              <HiOutlineMagnifyingGlassPlus aria-hidden className="h-6 w-6" />
            </Link>
          )}
        </div>
        <div className="grid justify-items-center gap-3 p-5 text-center">
          <div
            className="w-[min(60vw,14rem)] aspect-square bg-[#fff] p-2 rounded-lg [&_svg]:w-full [&_svg]:h-full"
            role="img"
            aria-label="QR code for the course feedback form"
            dangerouslySetInnerHTML={{ __html: svg }}
          />
          <p className="font-semibold">Scan to share your feedback</p>
          <p className="text-sm text-(--color-muted) break-all">{url}</p>
          <div className="flex w-full flex-wrap gap-2">
            <a href={url} className="portal-btn flex-1 inline-flex items-center justify-center px-5">Open Link</a>
            <CopyLinkButton value={url} label="Copy" />
          </div>
          {teaching && (
            <Link href={`${base}?tab=feedback${modQ}`} className="portal-btn-ghost w-full justify-center">
              View All Reviews ({reviews})
            </Link>
          )}
        </div>
      </div>
    </Fold>
  );
}

/** Certificate of Achievement: the student's certificates, or how many the class has been issued. */
async function CertificateCard({
  classId,
  userId,
  teaching,
  mod,
  ownModule,
  base,
  modQ,
}: {
  classId: number;
  userId: number;
  teaching: boolean;
  mod: ModuleProgress | null;
  ownModule: boolean;
  base: string;
  modQ: string;
}) {
  const open = <Link href={`${base}?tab=certificate${modQ}`} className="portal-link text-sm">{teaching ? "Open" : "View all"}</Link>;
  if (teaching) {
    const roster = (await classRoster(classId)).filter((r) => r.role === "student" && (r.status === "enrolled" || r.status === "completed"));
    const issued = (await certificatesForClass(classId, roster.map((r) => r.userId))).filter((c) => !mod || c.moduleId === mod.id);
    const holders = new Set(issued.map((c) => c.userId)).size;
    return (
      <Fold id="certificate" title="Certificate of Achievement" action={open}>
        <div className="flex flex-wrap items-center gap-4 rounded-lg border border-(--color-border) p-4">
          <HiOutlineAcademicCap aria-hidden className="h-7 w-7 text-(--color-cyan) shrink-0" />
          <div className="flex-1 min-w-[12rem]">
            <div className="font-semibold">{holders} of {roster.length} students have {mod ? "this module's" : "a"} certificate</div>
            <div className="text-sm text-(--color-muted)">Certificates are issued when the class is marked completed, or by you on the Certificates page.</div>
          </div>
          <Link href={`${base}?tab=certificate${modQ}`} className="portal-btn-sm">Certificates</Link>
        </div>
      </Fold>
    );
  }
  const list = (await studentCertificates(classId, userId)).filter((c) => !mod || c.moduleId === mod.id || (ownModule && c.moduleId === FINAL));
  return (
    <Fold id="certificate" title="Certificate of Achievement" action={open}>
      {list.length === 0 ? (
        <p className="text-(--color-muted)">
          {mod
            ? "Your certificate for this module appears here once the module's sessions are over and you are Competent in its exams."
            : "Your certificates appear here once they are issued."}
        </p>
      ) : (
        list.map((c) => (
          <Link key={c.id} href={`/lms/certificates/${c.id}`} className="flex items-center gap-3 rounded-lg border border-(--color-border) px-4 py-3 hover:border-(--color-cyan)">
            <HiOutlineAcademicCap aria-hidden className="h-6 w-6 shrink-0 text-(--color-cyan)" />
            <span className="flex-1 min-w-0">
              <span className="block font-semibold truncate">{c.title}</span>
              <span className="block text-sm text-(--color-muted)">{c.moduleId === FINAL ? "Final certificate" : "Module certificate"} · <span className="font-mono">{c.certNo}</span></span>
            </span>
            <span className="portal-link text-sm">View and print</span>
          </Link>
        ))
      )}
    </Fold>
  );
}

/**
 * Quiz Results, the last section of the teacher's overview (as ai-mms and
 * ai-lms-tms): students down, the topic quizzes across, each student's best
 * score, ranked by the total of best scores.
 */
async function QuizResults({ classId, courseId, base, mod }: { classId: number; courseId: number; base: string; mod: ModuleProgress | null }) {
  const board = await classQuizBoard(classId, courseId, mod?.id ?? null);
  const q = mod ? `?module=${mod.no}` : "";
  const tone = (score: number, total: number) => (total > 0 && score === total ? "status-ok" : total > 0 && score * 2 >= total ? "status-warn" : "status-bad");
  const when = (d: Date) => d.toLocaleString("en-SG", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Singapore" });
  const action =
    board.quizzes.length > 0 && board.rows.length > 0 ? (
      <span className="flex items-center gap-3">
        <Link href={`${base}/leaderboard${q}`} className="portal-btn-ghost">Leaderboard</Link>
        <Link href={`${base}${q ? `${q}&` : "?"}tab=overview#quiz-results`} className="portal-link text-sm">Refresh</Link>
      </span>
    ) : undefined;
  return (
    <Fold id="quiz-results" title="Quiz Results" action={action}>
      {board.quizzes.length === 0 ? (
        <p className="text-(--color-muted) italic">
          No topic quizzes yet. A Developer adds a quiz at the end of each topic (Courses, Lessons).
        </p>
      ) : board.rows.length === 0 ? (
        <p className="text-(--color-muted) italic">No students in this class yet.</p>
      ) : (
        <>
          <p className="text-sm text-(--color-muted)">
            {board.taken} of {plural(board.rows.length, "student")} {board.taken === 1 ? "has" : "have"} taken a quiz. Ranked by the total of best scores, shown as a percentage of all quiz points; hover a score for the last score and attempts.
          </p>
          <div className="overflow-x-auto">
            <table className="portal-table">
              <thead>
                <tr>
                  <th className="text-center">#</th>
                  <th>Student</th>
                  {board.quizzes.map((x) => (
                    <th key={x.id} className="text-center" title={`${x.title} · ${plural(x.questions, "question")}`}>{x.label}</th>
                  ))}
                  <th className="text-center">Total</th>
                </tr>
              </thead>
              <tbody>
                {board.rows.map((r) => (
                  <tr key={r.userId}>
                    <td className="text-center text-(--color-muted)">{r.rank ?? "–"}</td>
                    <td className="font-semibold whitespace-nowrap">{r.name}</td>
                    {board.quizzes.map((x) => {
                      const c = r.cells[x.id];
                      return (
                        <td
                          key={x.id}
                          className="text-center whitespace-nowrap"
                          title={c ? `${x.title}: last ${c.last}/${c.total} · ${plural(c.attempts, "attempt")} · ${when(c.lastAt)}` : `${x.title}: not attempted`}
                        >
                          {c ? <span className={`status-text ${tone(c.best, c.total)}`}>{c.best}/{c.total}</span> : <span className="text-(--color-muted)">–</span>}
                        </td>
                      );
                    })}
                    <td className="text-center font-semibold" title={r.rank ? `${r.score}/${board.maxTotal} points` : undefined}>
                      {r.rank ? `${board.maxTotal ? Math.round((r.score / board.maxTotal) * 100) : 0}%` : <span className="font-normal text-(--color-muted)">–</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Fold>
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

/** YouTube video id of a watch, youtu.be, embed or shorts link; null for any other link. */
function youtubeId(url: string): string | null {
  const m = /(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/.exec(url);
  return m ? m[1] : null;
}

function LessonTag({ kind }: { kind: "video" | "notes" | "link" | "quiz" }) {
  const colour = kind === "video" ? "text-(--ui-bad)" : kind === "link" ? "text-(--color-cyan)" : "text-(--ui-ok)";
  return (
    <span className={`shrink-0 min-w-12 rounded border border-current px-2 py-0.5 text-center text-[0.65rem] font-bold uppercase tracking-wider ${colour}`}>
      {kind}
    </span>
  );
}

/**
 * One item of a sub topic, as the ai-mms lesson view: a link (new tab), a
 * YouTube video, or the topic's quiz (the student takes it; the teacher
 * previews it, opens the results or shows its QR).
 */
function LessonItemRow({
  item,
  lesson,
  topicNo,
  teaching,
  base,
  mine,
}: {
  item: LessonItem;
  lesson: { id: number; title: string; quiz: unknown[] };
  topicNo: number;
  teaching: boolean;
  base: string;
  mine: { best: number; total: number; attempts: number } | null;
}) {
  if (item.type === "qz") {
    const n = lesson.quiz.length;
    return (
      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-(--color-border) bg-(--color-bg-elevated) px-3 py-2 text-sm">
        <LessonTag kind="quiz" />
        <span className="flex-1 min-w-[10rem]">
          <span className="font-semibold">{item.title || `Topic ${topicNo} quiz`}</span>
          <span className="text-(--color-muted)">
            {" · "}{n ? plural(n, "question") : "No questions yet"}
            {mine ? ` · your best ${mine.best}/${mine.total} · ${plural(mine.attempts, "attempt")}` : ""}
          </span>
        </span>
        {n > 0 &&
          (teaching ? (
            <span className="flex flex-wrap gap-2">
              <Link href={`${base}/quiz/${lesson.id}`} className="portal-btn-ghost">Preview</Link>
              <Link href={`${base}/leaderboard`} className="portal-btn-ghost">Results</Link>
              <Link href={`${base}/qr?show=quiz&lesson=${lesson.id}`} className="portal-btn-sm">Show QR</Link>
            </span>
          ) : (
            <Link href={`${base}/quiz/${lesson.id}`} className={mine ? "portal-btn-ghost" : "portal-btn-sm"}>{mine ? "Retake Quiz" : "Take Quiz"}</Link>
          ))}
      </div>
    );
  }
  const yt = item.type === "yt" ? youtubeId(item.url) : null;
  if (yt) {
    return (
      <div className="max-w-[35rem] grid gap-1.5">
        <div className="flex items-center gap-2.5 text-sm"><LessonTag kind="video" /><span className="font-semibold">{item.title || "Video"}</span></div>
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${yt}?rel=0&modestbranding=1`}
          title={`${lesson.title}: ${item.title || "video"}`}
          loading="lazy"
          allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen"
          allowFullScreen
          className="aspect-video w-full rounded-lg border border-(--color-border) bg-[#000]"
        />
      </div>
    );
  }
  return (
    <a href={item.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2.5 rounded-lg border border-(--color-border) bg-(--color-bg-elevated) px-3 py-2 text-sm hover:border-(--color-cyan)">
      <LessonTag kind={item.type === "yt" ? "video" : "link"} /><span className="flex-1 font-semibold">{item.title || item.url}</span>
      <HiArrowTopRightOnSquare aria-hidden className="h-4 w-4 text-(--color-muted)" />
    </a>
  );
}

/**
 * The course's lessons under its modules, as on the ai-mms class page: one
 * collapsible panel per module, each lesson a sub-heading with its date in this
 * class, and its video and notes as tagged items beneath.
 */
async function Lessons({
  courseId,
  classId,
  onlyModule,
  userId,
  teaching,
  base,
}: {
  courseId: number;
  classId: number;
  onlyModule: number;
  userId: number;
  teaching: boolean;
  base: string;
}) {
  const [list, modules, sessions, attempts] = await Promise.all([
    db.select().from(courseLessons).where(eq(courseLessons.courseId, courseId)).orderBy(asc(courseLessons.sortOrder), asc(courseLessons.id)),
    db.select().from(courseModules).where(eq(courseModules.courseId, courseId)).orderBy(asc(courseModules.sortOrder), asc(courseModules.id)),
    db.select().from(classSessions).where(eq(classSessions.classId, classId)).orderBy(asc(classSessions.sessionDate), asc(classSessions.startTime), asc(classSessions.id)),
    teaching
      ? []
      : db.select().from(quizAttempts).where(and(eq(quizAttempts.classId, classId), eq(quizAttempts.userId, userId))).orderBy(asc(quizAttempts.createdAt)),
  ]);
  if (list.length === 0) {
    return <p className="portal-panel p-5 text-(--color-muted)">Lessons for this course will appear here.</p>;
  }
  // The sessions that teach each lesson (a topic runs over several); older timetables (no lesson id) follow the lesson order, as in progress.ts.
  // Exam sessions carry their module and no lesson.
  const linked = sessions.some((s) => s.lessonId != null || s.moduleId != null);
  const slots = lessonSlots(list);
  const sessionsOf = new Map<number, (typeof sessions)[number][]>();
  sessions.forEach((s, i) => {
    const id = linked ? s.lessonId : slots[i]?.id;
    if (id != null) sessionsOf.set(id, [...(sessionsOf.get(id) ?? []), s]);
  });
  const examSessionsOf = (moduleId: number) => sessions.filter((s) => s.lessonId == null && s.moduleId === moduleId);
  // The student's best score and attempts per quiz.
  const quizOf = (lessonId: number) => {
    const mine = attempts.filter((a) => a.lessonId === lessonId);
    if (mine.length === 0) return null;
    const best = mine.reduce((a, b) => (b.score / (b.total || 1) > a.score / (a.total || 1) ? b : a));
    return { best: best.score, total: best.total, attempts: mine.length };
  };
  // An assessment lesson ("Assessment", "Module 1 assessment"), not a topic that merely mentions risk assessment.
  const isAssessment = (t: string) => /^(module\s*\d*\s*)?assessment\b/i.test(t.trim());
  const groups = [
    ...modules.map((m, i) => ({ key: `module-${i + 1}`, no: i + 1, id: m.id, title: m.title, meta: [m.sessions, m.duration].filter(Boolean).join(" · "), lessons: list.filter((l) => l.moduleId === m.id) })),
    { key: "other", no: 0, id: 0, title: modules.length ? "Other lessons" : "Lessons", meta: "", lessons: list.filter((l) => !modules.some((m) => m.id === l.moduleId)) },
  ]
    .filter((g) => g.lessons.length > 0)
    .filter((g) => !onlyModule || g.no === onlyModule);
  if (groups.length === 0) {
    return <p className="portal-panel p-5 text-(--color-muted)">Lessons for this module will appear here.</p>;
  }
  const topicRows = (g: (typeof groups)[number]) =>
    g.lessons.map((l) => {
      const ss = sessionsOf.get(l.id) ?? [];
      const s = ss[0];
      const topicNo = g.lessons.filter((x) => !isAssessment(x.title)).indexOf(l) + 1;
      const subs = lessonSubs(l);
      const meta = [
        ss.length > 1
          ? `${ss.length} sessions, ${formatDate(s.sessionDate)} to ${formatDate(ss[ss.length - 1].sessionDate)}`
          : s
            ? `${formatDate(s.sessionDate)}${s.startTime ? `, ${s.startTime}–${s.endTime ?? ""} SGT` : ""}`
            : null,
        l.durationMinutes ? (l.durationMinutes % 60 === 0 ? `${l.durationMinutes / 60} h` : `${l.durationMinutes} min`) : null,
      ].filter(Boolean);
      return (
        <li key={l.id}>
          <details className="group/topic rounded-xl border border-(--color-border) bg-(--color-bg-elevated) overflow-hidden">
            <summary className="cursor-pointer list-none px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-(--ui-row-hover) [&::-webkit-details-marker]:hidden">
              <span className="min-w-0">
                <span className="block font-display text-base font-bold">{isAssessment(l.title) || /^(lesson|session|topic)\s*\d/i.test(l.title) ? l.title : `Topic ${topicNo}: ${l.title}`}</span>
                {meta.length > 0 && <span className="block text-sm text-(--color-muted)">{meta.join(" · ")}</span>}
              </span>
              <HiChevronDown aria-hidden className="h-5 w-5 shrink-0 text-(--color-muted) transition-transform group-open/topic:rotate-180" />
            </summary>
          <div className="border-t border-(--color-border) p-4 grid gap-3">
            {subs.map((sub, si) => (
              <div key={si} className="grid gap-2">
                {sub.title && (
                  <div className="flex items-center gap-2 font-semibold">
                    <HiOutlineDocumentText aria-hidden className="h-5 w-5 shrink-0 text-(--color-cyan)" />
                    {sub.title}
                  </div>
                )}
                {sub.links.map((it, ii) => (
                  <LessonItemRow key={ii} item={it} lesson={l} topicNo={topicNo} teaching={teaching} base={base} mine={it.type === "qz" ? quizOf(l.id) : null} />
                ))}
              </div>
            ))}
            {l.body && (
              <div className="flex items-start gap-2.5 rounded-lg border border-(--color-border) bg-(--color-bg-elevated) px-3 py-2 text-sm">
                <LessonTag kind="notes" /><p className="flex-1 whitespace-pre-line">{l.body}</p>
              </div>
            )}
            {subs.length === 0 && !l.body && <p className="text-sm italic text-(--color-muted)">Your teacher covers this lesson in the live class.</p>}
          </div>
          </details>
        </li>
      );
    });
  const examRow = (g: (typeof groups)[number]) =>
    g.id > 0 && examSessionsOf(g.id).length > 0 && (() => {
      const ex = examSessionsOf(g.id);
      return (
        <li className="flex items-start gap-2 px-4">
          <HiOutlinePencilSquare aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-(--color-cyan)" />
          <div className="min-w-0">
            <div className="font-semibold">Exam</div>
            <div className="text-sm text-(--color-muted)">
              {ex.map((s) => `${formatDate(s.sessionDate)}${s.startTime ? `, ${s.startTime}–${s.endTime ?? ""} SGT` : ""}`).join(" · ")} ·{" "}
              <Link href={`${base}?tab=exams&module=${g.no}`} className="portal-link">Exams</Link>
            </div>
          </div>
        </li>
      );
    })();
  // One module (a module page): its topics straight away; the module is already the page.
  if (onlyModule) {
    const g = groups[0];
    return (
      <div className="grid gap-3" data-expand-scope="lessons">
        <div className="flex justify-end">
          <ExpandAllButton scope="lessons" label="topics" />
        </div>
        <ol className="grid gap-3">
          {topicRows(g)}
          {examRow(g)}
        </ol>
      </div>
    );
  }
  // The whole course: one collapsed section per module, its topics inside.
  return (
    <div className="grid gap-3" data-expand-scope="lessons">
      <div className="flex justify-end">
        <ExpandAllButton scope="lessons" />
      </div>
      {groups.map((g) => (
        <details key={g.key} id={g.key} className="group portal-panel overflow-hidden">
          <summary className="cursor-pointer list-none px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-(--ui-row-hover)">
            <span className="min-w-0">
              <span className="block font-display text-base font-bold">{g.title}</span>
              <span className="block text-sm text-(--color-muted)">
                {[g.meta, plural(g.lessons.filter((l) => !isAssessment(l.title)).length, "topic")].filter(Boolean).join(" · ")}
              </span>
            </span>
            <HiChevronDown aria-hidden className="h-5 w-5 shrink-0 text-(--color-muted) transition-transform group-open:rotate-180" />
          </summary>
          <ol className="border-t border-(--color-border) bg-(--color-bg) p-4 grid gap-3">
            {topicRows(g)}
            {examRow(g)}
          </ol>
        </details>
      ))}
    </div>
  );
}

/** Courseware as link cards, as on the ai-mms class page; a module shows its own items and the whole-course ones. */
async function Materials({ courseId, teaching, moduleId, open }: { courseId: number; teaching: boolean; moduleId: number | null; open?: boolean }) {
  const all = await db
    .select()
    .from(courseMaterials)
    .where(teaching ? eq(courseMaterials.courseId, courseId) : and(eq(courseMaterials.courseId, courseId), eq(courseMaterials.audience, "all")))
    .orderBy(asc(courseMaterials.sortOrder), asc(courseMaterials.id));
  const list = moduleId ? all.filter((m) => m.moduleId === null || m.moduleId === moduleId) : all;
  return (
    <Fold id="courseware" title="Courseware" open={open}>
      {list.length === 0 ? (
        <p className="text-(--color-muted)">{moduleId ? "Courseware for this module will appear here." : "Course materials will appear here."}</p>
      ) : (
        <ul className="grid gap-3">
          {list.map((m) => (
            <li key={m.id}>
              <a
                href={m.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-4 rounded-xl border border-(--color-border) px-5 py-4 hover:border-(--color-cyan) hover:bg-(--ui-row-hover)"
              >
                <HiArrowTopRightOnSquare aria-hidden className="h-6 w-6 shrink-0 text-(--color-cyan)" />
                <span className="min-w-0">
                  <span className="block font-display font-bold">{m.title}</span>
                  <span className="block text-sm text-(--color-muted)">
                    Click to open{teaching && m.audience === "teacher" ? " · Teachers only" : ""}
                  </span>
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </Fold>
  );
}

/* ─── Attendance ───────────────────────────────────────────────────────── */

async function StudentAttendance({ classId, userId }: { classId: number; userId: number }) {
  const sessions = await db.select().from(classSessions).where(eq(classSessions.classId, classId)).orderBy(asc(classSessions.sessionDate), asc(classSessions.startTime));
  const ids = sessions.map((s) => s.id);
  const [marks, sigs] = ids.length
    ? await Promise.all([
        db.select().from(attendance).where(and(eq(attendance.userId, userId), inArray(attendance.sessionId, ids))),
        db
          .select({ sessionId: attendanceSignatures.sessionId })
          .from(attendanceSignatures)
          .where(and(eq(attendanceSignatures.userId, userId), eq(attendanceSignatures.signerRole, "student"), inArray(attendanceSignatures.sessionId, ids))),
      ])
    : [[], []];
  const bySession = new Map(marks.map((m) => [m.sessionId, m.status]));
  const signed = new Set(sigs.map((s) => s.sessionId));
  const attended = marks.filter((m) => m.status === "present" || m.status === "late").length;
  const marked = marks.length;
  const openNow = sessions.find((s) => !signed.has(s.id) && checkInWindow(s));

  return (
    <div className="grid gap-4">
      {openNow && (
        <section className="portal-panel p-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold">Check in for today&apos;s session</h2>
            <p className="text-sm text-(--color-muted)">
              {formatDate(openNow.sessionDate)}{openNow.startTime ? `, ${openNow.startTime}–${openNow.endTime ?? ""} SGT` : ""}
              {openNow.title ? ` · ${openNow.title}` : ""}. Sign with your finger to check in; after {LATE_AFTER} minutes you are marked late.
            </p>
          </div>
          <Link href={checkinPath(classId)} className="portal-btn px-6">Check in</Link>
        </section>
      )}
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
              <thead><tr><th>Date</th><th>Time (SGT)</th><th>Session</th><th>Attendance</th><th>Signature</th></tr></thead>
              <tbody>
                {sessions.map((s) => (
                  <tr key={s.id}>
                    <td>{formatDate(s.sessionDate)}</td>
                    <td>{s.startTime ? `${s.startTime}–${s.endTime ?? ""}` : ""}</td>
                    <td className="max-w-[24rem] truncate">{s.title ?? ""}</td>
                    <td>{bySession.has(s.id) ? <AttendanceStatus status={bySession.get(s.id)!} /> : <span className="status-text status-muted">Not marked</span>}</td>
                    <td>{signed.has(s.id) ? <span className="status-text status-ok">● Signed</span> : <span className="status-text status-muted">–</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <p className="text-sm text-(--color-muted)">
        Check-in opens {CHECKIN_OPENS_BEFORE} minutes before each session. You can also scan the QR code your teacher shows in class.
      </p>
    </div>
  );
}

const ATTENDANCE_NOTICES: Record<string, { cls: string; text: string }> = {
  saved: { cls: "status-ok", text: "Saved." },
  future: { cls: "status-warn", text: "You can sign only for today's or past sessions." },
  signature: { cls: "status-bad", text: "We could not read the signature. Please sign again." },
};

async function TeacherAttendance({
  classId,
  base,
  sessionParam,
  addSession,
  save,
  sign,
  userId,
  notice,
}: {
  classId: number;
  base: string;
  sessionParam?: string;
  addSession: (f: FormData) => Promise<void>;
  save: (f: FormData) => Promise<void>;
  sign: (f: FormData) => Promise<void>;
  userId: number;
  notice: string | null;
}) {
  const sessions = await db.select().from(classSessions).where(eq(classSessions.classId, classId)).orderBy(asc(classSessions.sessionDate), asc(classSessions.startTime));
  const today = todaySgt();
  const selected =
    sessions.find((s) => String(s.id) === sessionParam) ??
    sessions.find((s) => s.sessionDate === today) ??
    [...sessions].reverse().find((s) => s.sessionDate <= today) ??
    sessions[0];
  const roster = (await classRoster(classId)).filter((r) => r.role === "student" && r.status !== "withdrawn");
  const [marks, sigs] = selected
    ? await Promise.all([
        db.select().from(attendance).where(eq(attendance.sessionId, selected.id)),
        db.select().from(attendanceSignatures).where(eq(attendanceSignatures.sessionId, selected.id)),
      ])
    : [[], []];
  const byUser = new Map(marks.map((m) => [m.userId, m]));
  const studentSig = new Map(sigs.filter((g) => g.signerRole === "student").map((g) => [g.userId, g]));
  const teacherSigs = sigs.filter((g) => g.signerRole === "teacher");
  const mySig = teacherSigs.find((g) => g.userId === userId);
  const teacherNames = teacherSigs.length
    ? new Map(
        (await db.select({ id: users.id, name: users.name }).from(users).where(inArray(users.id, teacherSigs.map((g) => g.userId)))).map((u) => [u.id, u.name]),
      )
    : new Map<number, string>();
  const time = (d: Date) => d.toLocaleTimeString("en-SG", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Singapore" });
  const note = notice ? ATTENDANCE_NOTICES[notice] : null;

  return (
    <div className="grid gap-4">
      <section className="portal-panel p-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-(--color-muted) max-w-2xl">
          Show the check-in QR in class (or share its link in the live class). Students sign with a finger and are marked present; you can correct any mark below.
        </p>
        <div className="flex flex-wrap gap-2">
          <Link href={`${base}/qr`} className="portal-btn-sm">Take attendance QR</Link>
          <Link href={`${base}/attendance-sheet`} className="portal-btn-ghost">Signed attendance sheet</Link>
          <a href={`${base}/attendance-sheet/export`} className="portal-btn-ghost">Download (.csv)</a>
        </div>
      </section>
      {note && <p className={`portal-panel p-4 status-text ${note.cls}`}>{note.text}</p>}
      <div className="grid gap-4 lg:grid-cols-[20rem_1fr] items-start">
        <aside className="portal-panel overflow-hidden">
          <h2 className="px-4 py-3 border-b border-(--color-border) font-display font-semibold">Sessions</h2>
          <ul className="max-h-[22rem] overflow-y-auto">
            {sessions.map((s, i) => (
              <li key={s.id}>
                <Link
                  href={`${base}?tab=attendance&session=${s.id}`}
                  aria-current={selected?.id === s.id ? "page" : undefined}
                  className={`block px-4 py-2 text-sm hover:bg-(--color-bg) ${selected?.id === s.id ? "text-(--color-cyan) font-semibold" : ""}`}
                >
                  Day {i + 1} · {formatDate(s.sessionDate)} {s.startTime ? `· ${s.startTime}` : ""}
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
                <input id="s-start" name="startTime" type="time" defaultValue="18:30" className="portal-input" />
              </div>
              <div className="min-w-0">
                <label className="text-xs text-(--color-muted)" htmlFor="s-end">Ends (SGT)</label>
                <input id="s-end" name="endTime" type="time" defaultValue="22:30" className="portal-input" />
              </div>
            </div>
            <label className="sr-only" htmlFor="s-title">Topic</label>
            <input id="s-title" name="title" placeholder="Topic (optional)" className="portal-input" />
            <button className="portal-btn-sm justify-center">Add session</button>
          </form>
        </aside>
        <div className="grid gap-4 min-w-0">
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
                <div className="px-5 py-2 border-b border-(--color-border) flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm">
                    {ATTENDANCE_STATUSES.map((s) => (
                      <span key={s} className="mr-3">
                        {s[0].toUpperCase() + s.slice(1)} <strong className="tabular-nums">{marks.filter((m) => m.status === s && roster.some((r) => r.userId === m.userId)).length}</strong>
                      </span>
                    ))}
                    <span className="mr-3">
                      Unmarked <strong className="tabular-nums">{roster.filter((r) => !byUser.has(r.userId)).length}</strong>
                    </span>
                    <span>
                      Signed <strong className="tabular-nums">{roster.filter((r) => studentSig.has(r.userId)).length}</strong> of {roster.length}
                    </span>
                  </p>
                  <AttendanceLive />
                </div>
                <div className="overflow-x-auto">
                  <table className="portal-table">
                    <thead>
                      <tr><th>Student</th>{ATTENDANCE_STATUSES.map((s) => <th key={s} className="capitalize">{s}</th>)}<th>Reason of absence</th><th>Signature</th></tr>
                    </thead>
                    <tbody>
                      {roster.map((r) => {
                        const m = byUser.get(r.userId);
                        const current = m?.status ?? null; // unmarked until saved or checked in
                        const sig = studentSig.get(r.userId);
                        return (
                          <tr key={r.userId}>
                            <td>
                              <div className="font-semibold">{r.name}</div>
                              <div className="text-xs text-(--color-muted)">{r.email}</div>
                              {(m?.method === "qr" || m?.method === "self") && <div className="text-xs text-(--color-cyan)">Checked in by student</div>}
                            </td>
                            {ATTENDANCE_STATUSES.map((s) => (
                              <td key={s}>
                                <label className="inline-flex items-center gap-2 min-h-[36px] cursor-pointer">
                                  <input type="radio" name={`att_${r.userId}`} value={s} defaultChecked={current === s} className="w-4 h-4 accent-[#047857]" />
                                  <span className="sr-only">{`${r.name}: ${s}`}</span>
                                </label>
                              </td>
                            ))}
                            <td>
                              <label className="sr-only" htmlFor={`reason_${r.userId}`}>{`Reason of absence for ${r.name}`}</label>
                              <input id={`reason_${r.userId}`} name={`reason_${r.userId}`} defaultValue={m?.reason ?? ""} maxLength={255} placeholder="If absent" className="portal-input min-w-[10rem]" />
                            </td>
                            <td>
                              {sig ? (
                                <a href={sig.image} target="_blank" rel="noopener noreferrer" title={`Signed ${time(sig.signedAt)}`}>
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img src={sig.image} alt={`Signature of ${r.name}`} className="h-9 w-auto max-w-[8rem] bg-[#fff] rounded border border-(--color-border)" />
                                </a>
                              ) : (
                                <span className="text-xs text-(--color-muted)">Not signed</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                {roster.some((r) => !byUser.has(r.userId)) && (
                  <p className="px-5 py-3 text-sm text-(--color-muted)">
                    A student stays unmarked until they check in with the QR or you choose a mark and save.
                  </p>
                )}
              </form>
            )}
          </section>
          {selected && (
            <section className="portal-panel p-5 grid gap-3 md:grid-cols-[1fr_22rem] items-start">
              <div>
                <h2 className="font-display text-lg font-semibold">Teacher signature</h2>
                {teacherSigs.length === 0 ? (
                  <p className="text-sm text-(--color-muted)">No teacher has signed for this session yet.</p>
                ) : (
                  <ul className="mt-2 grid gap-2">
                    {teacherSigs.map((g) => (
                      <li key={g.id} className="flex items-center gap-3">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={g.image} alt={`Signature of ${teacherNames.get(g.userId) ?? "teacher"}`} className="h-10 w-auto max-w-[10rem] bg-[#fff] rounded border border-(--color-border)" />
                        <span className="text-sm">{teacherNames.get(g.userId)} · {time(g.signedAt)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              {selected.sessionDate <= today && (
                <form action={sign} className="grid gap-2">
                  <input type="hidden" name="sessionId" value={selected.id} />
                  <p className="text-sm text-(--color-muted)">
                    I certify that the students marked present or late attended this session.
                  </p>
                  <SignaturePad submitLabel={mySig ? "Sign again" : "Sign as teacher"} />
                </form>
              )}
            </section>
          )}
        </div>
      </div>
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
  moduleId,
}: {
  classId: number;
  courseId: number;
  userId: number;
  teaching: boolean;
  base: string;
  toggle: (f: FormData) => Promise<void>;
  moduleId: number | null; // a module's own exams; null = every exam of the course
}) {
  const published = (await db.select().from(exams).where(and(eq(exams.courseId, courseId), eq(exams.status, "published"))).orderBy(asc(exams.id))).filter(
    (e) => !moduleId || e.moduleId === moduleId,
  );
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
          <p className="p-5 text-(--color-muted)">No published exams for this {moduleId ? "module" : "course"} yet. Developers write exams in the staff portal.</p>
        ) : (
          <table className="portal-table">
            <thead><tr><th>Exam</th><th>Type</th><th>For students</th><th>Submitted</th><th>Graded</th><th className="text-right">Actions</th></tr></thead>
            <tbody>
              {published.map((e) => {
                const open = isOpen.get(e.id) ?? false;
                const c = byExam.get(e.id);
                return (
                  <tr key={e.id}>
                    <td className="font-semibold max-w-[28rem] truncate">{e.title}</td>
                    <td>{examKindLabel(e.kind)}</td>
                    <td><span className={`status-text ${open ? "status-ok" : "status-muted"}`}>{open ? "● Published" : "○ Not published"}</span></td>
                    <td>{c?.total ?? 0}</td>
                    <td>{c?.graded ?? 0}</td>
                    <td className="text-right">
                      <div className="inline-flex gap-2">
                        <form action={toggle}>
                          <input type="hidden" name="examId" value={e.id} />
                          <input type="hidden" name="open" value={open ? "0" : "1"} />
                          <button className={open ? "portal-btn-ghost" : "portal-btn-sm"}>{open ? "Unpublish" : "Publish"}</button>
                        </form>
                        <Link href={`${base}/exams/${e.id}`} className="portal-btn-ghost">Grade</Link>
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

  const subs = published.length
    ? await db
        .select()
        .from(examSubmissions)
        .where(and(eq(examSubmissions.classId, classId), eq(examSubmissions.userId, userId), inArray(examSubmissions.examId, published.map((e) => e.id))))
    : [];
  const subByExam = new Map(subs.map((s) => [s.examId, s]));
  // A student sees the exams the trainer has published, and any they have already submitted.
  const visible = published.filter((e) => isOpen.get(e.id) || subByExam.has(e.id));
  return (
    <section className="portal-panel overflow-x-auto">
      {visible.length === 0 ? (
        <p className="p-5 text-(--color-muted)">Your teacher will publish the exam here when it is time.</p>
      ) : (
        <table className="portal-table">
          <thead><tr><th>Exam</th><th>Result</th><th>Duration</th><th className="text-right">Action</th></tr></thead>
          <tbody>
            {visible.map((e) => {
              const sub = subByExam.get(e.id);
              const open = isOpen.get(e.id);
              return (
                <tr key={e.id}>
                  <td className="font-semibold max-w-[28rem] truncate">{e.title}<div className="text-xs font-normal text-(--color-muted)">{examKindLabel(e.kind)}</div></td>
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

/* ─── Exam Briefing and Exam (overview) ─────────────────────────────── */

/** The PEI's briefing, read to students before every exam (Academic Governance → Exam Briefing). */
async function ExamBriefing() {
  const { points } = await getExamBriefing();
  return (
    <Fold id="exam-briefing" title="Exam Briefing">
      <ul className="grid gap-2 text-sm list-disc pl-5">
        {points.map((p, i) => <li key={i}>{p}</li>)}
      </ul>
    </Fold>
  );
}

/**
 * The exams of the module shown (or the whole course), as in ai-lms-tms: each
 * with its type and exam link. The trainer publishes or unpublishes it
 * for the class; a student sees the published ones and any they have submitted.
 */
async function ExamSection({
  classId,
  courseId,
  userId,
  teaching,
  base,
  toggle,
  moduleId,
}: {
  classId: number;
  courseId: number;
  userId: number;
  teaching: boolean;
  base: string;
  toggle: (f: FormData) => Promise<void>;
  moduleId: number | null;
}) {
  const [published, states, subs] = await Promise.all([
    db.select().from(exams).where(and(eq(exams.courseId, courseId), eq(exams.status, "published"))),
    db.select().from(classExams).where(eq(classExams.classId, classId)),
    teaching
      ? []
      : db.select().from(examSubmissions).where(and(eq(examSubmissions.classId, classId), eq(examSubmissions.userId, userId))),
  ]);
  const isOpen = new Map(states.map((s) => [s.examId, s.isOpen]));
  const subOf = new Map(subs.map((s) => [s.examId, s]));
  const list = published
    .filter((e) => !moduleId || e.moduleId === moduleId)
    .filter((e) => teaching || isOpen.get(e.id) || subOf.has(e.id))
    .sort(byExamKind);
  return (
    <Fold id="exam" title="Exam">
      <p className="text-sm text-(--color-muted)">
        {teaching
          ? "Publish an exam when the class sits it; unpublish it to close it again. Written answers are graded C or NYC on the Grade page."
          : "Open the exam link if there is one, then start the exam and submit your answers on the LMS before the time is up."}
      </p>
      {list.length === 0 ? (
        <p className="text-(--color-muted)">
          {teaching ? `No exams are ready for this ${moduleId ? "module" : "course"} yet. Developers write them in the staff portal.` : "Your teacher will publish the exam here when it is time."}
        </p>
      ) : (
        <ul className="grid gap-3">
          {list.map((e) => {
            const open = isOpen.get(e.id) ?? false;
            const sub = subOf.get(e.id);
            return (
              <li key={e.id} className="rounded-xl border border-(--color-border) bg-(--color-bg) p-4 grid gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <HiOutlineClipboardDocumentCheck aria-hidden className="h-5 w-5 shrink-0 text-(--color-cyan)" />
                    <span className="font-display font-semibold">{examKindLabel(e.kind)}</span>
                    <span className="text-sm text-(--color-muted) truncate">{e.title}</span>
                  </div>
                  {teaching ? (
                    <span className={`status-text ${open ? "status-ok" : "status-muted"}`}>{open ? "Published" : "Not published"}</span>
                  ) : sub ? (
                    <ExamResult result={sub.result} />
                  ) : null}
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  {e.linkUrl && (
                    <a
                      href={e.linkUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 min-w-[14rem] flex items-center gap-3 rounded-lg border border-(--color-border) bg-(--color-bg-elevated) px-4 py-3 hover:border-(--color-cyan)"
                    >
                      <HiArrowTopRightOnSquare aria-hidden className="h-5 w-5 shrink-0 text-(--color-cyan)" />
                      <span>
                        <span className="block font-semibold">Open Exam Link</span>
                        <span className="block text-xs text-(--color-muted)">Opens in a new tab</span>
                      </span>
                    </a>
                  )}
                  <div className={`flex flex-wrap gap-2 ${e.linkUrl ? "" : "ml-auto"}`}>
                    {teaching ? (
                      <>
                        <Link href={`${base}/exams/${e.id}`} className="portal-btn-ghost">Grade</Link>
                        <form action={toggle}>
                          <input type="hidden" name="examId" value={e.id} />
                          <input type="hidden" name="open" value={open ? "0" : "1"} />
                          <button className={open ? "portal-btn-ghost" : "portal-btn-sm"}>{open ? "Unpublish" : "Publish"}</button>
                        </form>
                      </>
                    ) : sub ? (
                      <Link href={`${base}/exams/${e.id}`} className="portal-btn-ghost">View</Link>
                    ) : (
                      <Link href={`${base}/exams/${e.id}`} className="portal-btn-sm">Start exam</Link>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Fold>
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

/* ─── Feedback ─────────────────────────────────────────────────────────── */

async function FeedbackForm({
  classId,
  userId,
  save,
  saved,
  error,
  mod,
}: {
  classId: number;
  userId: number;
  save: (f: FormData) => Promise<void>;
  saved: boolean;
  error: boolean;
  mod: ModuleProgress | null;
}) {
  const [mine] = await db
    .select()
    .from(classFeedback)
    .where(and(eq(classFeedback.classId, classId), eq(classFeedback.userId, userId), eq(classFeedback.moduleId, mod?.id ?? 0)))
    .limit(1);
  return (
    <form action={save} className="portal-panel p-5 grid gap-5 max-w-2xl">
      {mod && <input type="hidden" name="moduleId" value={mod.id} />}
      {mod && <input type="hidden" name="module" value={mod.no} />}
      <div>
        <h2 className="font-display text-lg font-semibold">{mod ? `Feedback: ${mod.title}` : "Course feedback"}</h2>
        <p className="text-sm text-(--color-muted)">
          Tell us how the {mod ? "module" : "course"} went. Your teacher and the academy read every response; you can update yours at any time.
        </p>
      </div>
      {saved && <p className="status-text status-ok">Thank you, your feedback is saved.</p>}
      {error && <p className="status-text status-bad">Please answer all three questions.</p>}
      {FEEDBACK_QUESTIONS.map((q) => (
        <fieldset key={q.key}>
          <legend className="portal-label">{q.text}</legend>
          <div className="mt-1 flex flex-wrap gap-2">
            {[1, 2, 3, 4, 5].map((n) => (
              <label key={n} className="inline-flex items-center gap-2 min-h-[40px] px-3 rounded-lg border border-(--color-border) cursor-pointer has-[:checked]:border-(--color-cyan)">
                <input type="radio" name={`q_${q.key}`} value={n} required defaultChecked={(mine?.ratings?.[q.key] ?? 0) === n} className="w-4 h-4 accent-[#047857]" />
                <span>{n} · {RATING_LABELS[n]}</span>
              </label>
            ))}
          </div>
        </fieldset>
      ))}
      <div>
        <label htmlFor="fb-comments" className="portal-label">Additional comments (optional)</label>
        <textarea id="fb-comments" name="comments" rows={5} maxLength={5000} defaultValue={mine?.comments ?? ""} className="portal-input" placeholder="What worked well, and what could be better?" />
      </div>
      <div className="flex items-center gap-3">
        <button className="portal-btn px-6">{mine ? "Update feedback" : "Submit feedback"}</button>
        {mine && <span className="text-sm text-(--color-muted)">Last saved {mine.updatedAt.toLocaleDateString("en-SG", { day: "numeric", month: "short", year: "numeric" })}</span>}
      </div>
    </form>
  );
}

async function FeedbackSummary({ classId, base, mod }: { classId: number; base: string; mod: ModuleProgress | null }) {
  const list = await db
    .select({ f: classFeedback, name: users.name })
    .from(classFeedback)
    .innerJoin(users, eq(users.id, classFeedback.userId))
    .where(and(eq(classFeedback.classId, classId), eq(classFeedback.moduleId, mod?.id ?? 0)))
    .orderBy(desc(classFeedback.updatedAt));
  const students = (await classRoster(classId)).filter((r) => r.role === "student" && r.status !== "withdrawn").length;
  const avg = list.length ? list.reduce((a, b) => a + b.f.rating, 0) / list.length : 0;
  const perQuestion = FEEDBACK_QUESTIONS.map((q) => {
    const scores = list.map(({ f }) => f.ratings?.[q.key]).filter((n): n is number => typeof n === "number");
    return { ...q, avg: scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null };
  });
  return (
    <div className="grid gap-4">
      <section className="portal-panel p-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-(--color-muted) max-w-2xl">
          Show the feedback QR at the end of the {mod ? "module" : "course"} (or share its link in the live class). Students sign in and answer three questions.
        </p>
        <Link href={`${base}/qr?show=feedback${mod ? `&module=${mod.no}` : ""}`} className="portal-btn-sm">{mod ? `Module ${mod.no} feedback QR` : "Course feedback QR"}</Link>
      </section>
      <section className="portal-panel p-5 flex flex-wrap gap-8">
        <div>
          <div className="text-sm text-(--color-muted)">Average rating</div>
          <div className="font-display text-2xl font-bold">{list.length ? `${avg.toFixed(1)} / 5` : "–"}</div>
        </div>
        <div>
          <div className="text-sm text-(--color-muted)">Responses</div>
          <div className="font-display text-2xl font-bold">{list.length} of {students}</div>
        </div>
        {perQuestion.map((q) => (
          <div key={q.key}>
            <div className="text-sm text-(--color-muted)">{q.short}</div>
            <div className="font-display text-2xl font-bold">{q.avg === null ? "–" : `${q.avg.toFixed(1)} / 5`}</div>
          </div>
        ))}
      </section>
      <section className="portal-panel divide-y divide-(--color-border)">
        {list.length === 0 && <p className="p-5 text-(--color-muted)">No feedback yet. Students open the form from the Course Feedback QR or link on the class page.</p>}
        {list.map(({ f, name }) => (
          <article key={f.id} className="p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="font-semibold">{name}</span>
              <span className="text-sm text-(--color-muted)">
                {f.rating} / 5 · {RATING_LABELS[f.rating]} · {f.updatedAt.toLocaleDateString("en-SG", { day: "numeric", month: "short", year: "numeric" })}
              </span>
            </div>
            {Object.keys(f.ratings ?? {}).length > 0 && (
              <p className="mt-1 text-sm text-(--color-muted)">
                {FEEDBACK_QUESTIONS.map((q) => `${q.short}: ${f.ratings?.[q.key] ?? "–"}`).join(" · ")}
              </p>
            )}
            {f.comments && <p className="mt-2 whitespace-pre-line">{f.comments}</p>}
          </article>
        ))}
      </section>
    </div>
  );
}

/* ─── Certificate ──────────────────────────────────────────────────────── */

async function StudentCertificate({ classId, userId, mod, ownModule }: { classId: number; userId: number; mod: ModuleProgress | null; ownModule: boolean }) {
  // A module shows its own certificate, and the course's final certificate when it was awarded in this class.
  const list = (await studentCertificates(classId, userId)).filter((c) => !mod || c.moduleId === mod.id || (ownModule && c.moduleId === FINAL));
  if (list.length === 0) {
    return (
      <p className="portal-panel p-5 text-(--color-muted)">
        {mod
          ? "Your certificate for this module will appear here once the module's sessions are over and you are Competent in its exams."
          : "Your certificates (one for each module and a final certificate) will appear here once they are issued at the end of the course."}
      </p>
    );
  }
  return (
    <section className="portal-panel overflow-x-auto">
      <table className="portal-table">
        <thead><tr><th>Certificate</th><th>Type</th><th>Certificate no.</th><th>Issued</th><th className="text-right">Certificate</th></tr></thead>
        <tbody>
          {list.map((c) => (
            <tr key={c.id}>
              <td className="font-semibold max-w-[24rem] truncate">{c.title}</td>
              <td>{c.moduleId === FINAL ? "Final certificate" : "Module certificate"}</td>
              <td className="font-mono">{c.certNo}</td>
              <td>{c.issuedAt.toLocaleDateString("en-SG", { day: "numeric", month: "short", year: "numeric" })}</td>
              <td className="text-right"><Link href={`/lms/certificates/${c.id}`} className="portal-btn-sm">View and print</Link></td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

async function TeacherCertificates({
  classId,
  issue,
  revoke,
  mod,
}: {
  classId: number;
  issue: (f: FormData) => Promise<void>;
  revoke: (f: FormData) => Promise<void>;
  mod: ModuleProgress | null; // one module's certificate; null = every certificate of the course
}) {
  const roster = (await classRoster(classId)).filter((r) => r.role === "student" && (r.status === "enrolled" || r.status === "completed"));
  const [plan, issued] = await Promise.all([classAwards(classId), certificatesForClass(classId, roster.map((r) => r.userId))]);
  const awards = (plan?.awards ?? []).filter((a) => !mod || a.moduleId === mod.id);
  const byUser = new Map<number, typeof issued>();
  for (const c of issued) if (!mod || c.moduleId === mod.id) byUser.set(c.userId, [...(byUser.get(c.userId) ?? []), c]);
  // In a module's class the form generates that module's certificate only.
  const scope = mod && (
    <>
      <input type="hidden" name="moduleId" value={mod.id} />
      <input type="hidden" name="module" value={mod.no} />
    </>
  );
  const incomplete = roster.filter((r) => (byUser.get(r.userId)?.length ?? 0) < awards.length).length;
  return (
    <div className="grid gap-4">
      <section className="portal-panel p-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-(--color-muted) max-w-2xl">
          {mod ? `Each student receives the certificate for ${mod.title}. ` : null}
          {!mod && <>Each student receives {awards.length - 1 > 0 ? `${awards.length - 1} module ${awards.length - 1 === 1 ? "certificate" : "certificates"} and ` : ""}a final certificate
          ({awards.map((a) => a.title).join(" · ")}). </>}They are generated automatically when the class is marked completed; you can also generate them here.
        </p>
        {incomplete > 0 && (
          <form action={issue}>
            <input type="hidden" name="all" value="1" />
            {scope}
            <button className="portal-btn-sm">Generate for all ({incomplete})</button>
          </form>
        )}
      </section>
      <section className="portal-panel overflow-x-auto">
        {roster.length === 0 ? (
          <p className="p-5 text-(--color-muted)">No students are enrolled in this class yet.</p>
        ) : (
          <table className="portal-table">
            <thead><tr><th>Student</th><th>Certificates</th><th className="text-right">Actions</th></tr></thead>
            <tbody>
              {roster.map((r) => {
                const mine = byUser.get(r.userId) ?? [];
                const final = mine.find((c) => c.moduleId === FINAL);
                return (
                  <tr key={r.userId}>
                    <td>
                      <div className="font-semibold">{r.name}</div>
                      <div className="text-xs text-(--color-muted)">{r.email}</div>
                    </td>
                    <td>
                      {mine.length === 0 ? (
                        <span className="status-text status-muted">○ Not issued</span>
                      ) : (
                        <span className={`status-text ${mine.length >= awards.length ? "status-ok" : "status-warn"}`}>
                          {mine.length >= awards.length ? "●" : "◐"} {mine.length} of {awards.length} issued
                        </span>
                      )}
                    </td>
                    <td className="text-right">
                      <div className="inline-flex flex-wrap justify-end gap-2">
                        {final && <Link href={`/lms/certificates/${final.id}`} className="portal-btn-ghost">View final</Link>}
                        {mod && mine[0] && <Link href={`/lms/certificates/${mine[0].id}`} className="portal-btn-ghost">View</Link>}
                        {mine.length < awards.length && (
                          <form action={issue}>
                            <input type="hidden" name="userId" value={r.userId} />
                            {scope}
                            <button className="portal-btn-sm">Generate</button>
                          </form>
                        )}
                        {!mod && mine.length > 0 && (
                          <form action={revoke}>
                            <input type="hidden" name="userId" value={r.userId} />
                            <button className="portal-btn-ghost">Revoke</button>
                          </form>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}

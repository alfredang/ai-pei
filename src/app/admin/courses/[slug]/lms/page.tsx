import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { ReactNode } from "react";
import { HiArrowLeft, HiArrowTopRightOnSquare, HiOutlinePencilSquare, HiOutlineTrash } from "react-icons/hi2";
import { and, asc, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { classMembers, classSessions, classes, courseLessons, courseMaterials, courseModules, courses, exams, quizAttempts, users } from "@/db/schema";
import { alignCourseWithProposal, proposalDiff } from "@/lib/course-content";
import { requireStaff } from "@/lib/admin-role";
import { SavedToast } from "@/app/admin/_components/SavedToast";
import { plural } from "@/lib/lms";
import { moduleSummaries } from "@/lib/course-module-summaries";
import { ModuleCards } from "@/components/admin/ModuleCards";
import { CardRows, COVER_VERSION } from "@/components/admin/CardParts";
import { Fold } from "@/components/portal/Fold";
import type { QuizQuestion } from "@/lib/quiz";
import { LessonBuilder, type BuilderTopic, type SaveResult } from "@/components/admin/LessonBuilder";
import { cleanSubs, hasQuizItem, lessonSubs, type LessonSub } from "@/lib/lesson-content";
import { EXAM_KINDS, examKindLabel, readExamKind } from "@/lib/exam-kinds";

export const dynamic = "force-dynamic";

function httpUrl(v: FormDataEntryValue | null): string | null {
  const s = String(v ?? "").trim();
  if (!s) return null;
  try {
    const u = new URL(s);
    return u.protocol === "https:" || u.protocol === "http:" ? s : null;
  } catch {
    return null;
  }
}

// Module scope on purpose: a server action cannot close over a function.
async function nextSort(table: typeof courseLessons | typeof courseMaterials, courseId: number) {
  const [{ n }] = await db.select({ n: sql<number>`coalesce(max(${table.sortOrder}),0)::int` }).from(table).where(eq(table.courseId, courseId));
  return n + 1;
}

/**
 * A module's approved teachers, as the ai-mms "Approved Trainers" card: the
 * teachers approved (enrolled or completed) in this module's classes, or in an
 * older whole-course class of the course, with the classes they teach.
 */
async function approvedTeachers(courseId: number, moduleId: number) {
  const rows = await db
    .select({ name: users.name, email: users.email, phone: users.phone, runCode: classes.runCode })
    .from(classMembers)
    .innerJoin(classes, eq(classes.id, classMembers.classId))
    .innerJoin(users, eq(users.id, classMembers.userId))
    .where(
      and(
        eq(classes.courseId, courseId),
        or(eq(classes.moduleId, moduleId), isNull(classes.moduleId)),
        eq(classMembers.role, "teacher"),
        inArray(classMembers.status, ["enrolled", "completed"]),
      ),
    )
    .orderBy(asc(users.name), asc(classes.runCode));
  const byEmail = new Map<string, { name: string; email: string; phone: string | null; classes: string[] }>();
  for (const r of rows) {
    const t = byEmail.get(r.email) ?? { name: r.name, email: r.email, phone: r.phone, classes: [] };
    if (!t.classes.includes(r.runCode)) t.classes.push(r.runCode);
    byEmail.set(r.email, t);
  }
  return [...byEmail.values()];
}

/** Where a form returns to: the module it was sent from (hidden `module` field), or the whole course. */
function backTo(self: string, formData: FormData, extra = ""): string {
  const n = Number(formData.get("module")) || 0;
  const query = [n ? `module=${n}` : "", extra].filter(Boolean).join("&");
  return query ? `${self}?${query}` : self;
}

/** Developer view: everything a class sees for this course (lessons, materials). */
export default async function CourseLmsPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ err?: string; module?: string; quiz?: string }>;
}) {
  await requireStaff(["developer", "admin"]);
  const { slug } = await params;
  const sp = await searchParams;
  const [course] = await db.select().from(courses).where(eq(courses.slug, slug)).limit(1);
  if (!course) notFound();
  const courseId = course.id;
  const self = `/admin/courses/${slug}/lms`;

  const [lessons, modules, diff, materials, courseExams, tiles] = await Promise.all([
    db.select().from(courseLessons).where(eq(courseLessons.courseId, courseId)).orderBy(asc(courseLessons.sortOrder), asc(courseLessons.id)),
    db.select().from(courseModules).where(eq(courseModules.courseId, courseId)).orderBy(asc(courseModules.sortOrder), asc(courseModules.id)),
    proposalDiff(courseId, slug),
    db.select().from(courseMaterials).where(eq(courseMaterials.courseId, courseId)).orderBy(asc(courseMaterials.sortOrder), asc(courseMaterials.id)),
    db.select({ id: exams.id, title: exams.title, status: exams.status, moduleId: exams.moduleId, kind: exams.kind }).from(exams).where(eq(exams.courseId, courseId)).orderBy(asc(exams.id)),
    moduleSummaries(courseId),
  ]);

  // `?module=N` (N = the module's position) shows that module only.
  const tile = tiles.find((t) => t.n === Number(sp.module)) ?? null;
  const current = tile ? modules.find((m) => m.id === tile.id) ?? null : null;
  const inCourseModule = (id: number | null) => modules.some((m) => m.id === id);
  const examCount = courseExams.length;
  // The course page shows the module cards; lessons and courseware of a module
  // are on the module's own page. The course page keeps what belongs to no
  // module: whole-course courseware and any lesson not yet in a module.
  const overview = !current && modules.length > 0;
  const shownMaterials = current
    ? materials.filter((m) => m.moduleId === current.id || !inCourseModule(m.moduleId))
    : overview
      ? materials.filter((m) => !inCourseModule(m.moduleId))
      : materials;
  const groups = [{ id: current ? (current.id as number | null) : null, title: "" }];
  const looseLessons = lessons.filter((l) => !inCourseModule(l.moduleId)).length;
  const moduleExams = current ? courseExams.filter((e) => e.moduleId === current.id) : [];
  const teachers = current ? await approvedTeachers(courseId, current.id) : [];
  const quizCount = current ? lessons.filter((l) => l.moduleId === current.id && l.quiz.length > 0).length : 0;

  async function saveLesson(formData: FormData) {
    "use server";
    await requireStaff(["developer", "admin"]);
    const id = Number(formData.get("id")) || null;
    const title = String(formData.get("title") ?? "").trim().slice(0, 500);
    if (!title) return;
    const moduleId = Number(formData.get("moduleId")) || null;
    const [mod] = moduleId
      ? await db.select({ id: courseModules.id }).from(courseModules).where(and(eq(courseModules.id, moduleId), eq(courseModules.courseId, courseId))).limit(1)
      : [];
    const values = {
      title,
      moduleId: mod?.id ?? null,
      body: String(formData.get("body") ?? "").trim().slice(0, 20000) || null,
      videoUrl: httpUrl(formData.get("videoUrl")),
      durationMinutes: Number(formData.get("durationMinutes")) || null,
    };
    if (id) {
      await db.update(courseLessons).set(values).where(and(eq(courseLessons.id, id), eq(courseLessons.courseId, courseId)));
    } else {
      await db.insert(courseLessons).values({ courseId, ...values, sortOrder: await nextSort(courseLessons, courseId) });
    }
    revalidatePath(self);
    redirect(backTo(self, formData, "saved=1"));
  }

  async function deleteLesson(formData: FormData) {
    "use server";
    await requireStaff(["developer", "admin"]);
    await db.delete(courseLessons).where(and(eq(courseLessons.id, Number(formData.get("id"))), eq(courseLessons.courseId, courseId)));
    revalidatePath(self);
    redirect(backTo(self, formData, "saved=1"));
  }

  /** Add a multiple-choice question to the quiz at the end of a topic. */
  async function addQuizQuestion(formData: FormData) {
    "use server";
    await requireStaff(["developer", "admin"]);
    const id = Number(formData.get("id"));
    const q = String(formData.get("q") ?? "").trim().slice(0, 2000);
    const raw = [0, 1, 2, 3].map((i) => String(formData.get(`o${i}`) ?? "").trim().slice(0, 500));
    const answer = Number(formData.get("answer"));
    // Blank options are dropped; the correct one must be filled in.
    if (!q || !Number.isInteger(answer) || !raw[answer] || raw.filter(Boolean).length < 2) redirect(backTo(self, formData, "err=quiz"));
    const options = raw.filter(Boolean);
    const [l] = await db.select({ quiz: courseLessons.quiz }).from(courseLessons).where(and(eq(courseLessons.id, id), eq(courseLessons.courseId, courseId))).limit(1);
    if (!l) return;
    const quiz: QuizQuestion[] = [...l.quiz, { q, options, answer: options.indexOf(raw[answer]) }];
    await db.update(courseLessons).set({ quiz }).where(eq(courseLessons.id, id));
    revalidatePath(self);
    redirect(backTo(self, formData, formData.get("quiz") ? `quiz=${id}&saved=1` : `saved=1#lesson-${id}`));
  }

  async function deleteQuizQuestion(formData: FormData) {
    "use server";
    await requireStaff(["developer", "admin"]);
    const id = Number(formData.get("id"));
    const at = Number(formData.get("index"));
    const [l] = await db.select({ quiz: courseLessons.quiz }).from(courseLessons).where(and(eq(courseLessons.id, id), eq(courseLessons.courseId, courseId))).limit(1);
    if (!l) return;
    await db.update(courseLessons).set({ quiz: l.quiz.filter((_, i) => i !== at) }).where(eq(courseLessons.id, id));
    revalidatePath(self);
    redirect(backTo(self, formData, formData.get("quiz") ? `quiz=${id}&saved=1` : `saved=1#lesson-${id}`));
  }

  async function moveLesson(formData: FormData) {
    "use server";
    await requireStaff(["developer", "admin"]);
    const id = Number(formData.get("id"));
    const dir = formData.get("dir") === "up" ? -1 : 1;
    const list = await db.select().from(courseLessons).where(eq(courseLessons.courseId, courseId)).orderBy(asc(courseLessons.sortOrder), asc(courseLessons.id));
    const i = list.findIndex((l) => l.id === id);
    if (i < 0) return;
    // Move within the lesson's own module: swap with the nearest lesson of the same module.
    let j = i + dir;
    while (j >= 0 && j < list.length && list[j].moduleId !== list[i].moduleId) j += dir;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    for (let k = 0; k < list.length; k++) {
      await db.update(courseLessons).set({ sortOrder: k + 1 }).where(eq(courseLessons.id, list[k].id));
    }
    revalidatePath(self);
  }

  /**
   * Save a module's Lesson from the builder: topic titles, order, sub topics and
   * items. A topic with class sessions or quiz attempts cannot be deleted; a topic
   * whose quiz item was removed loses its quiz questions.
   */
  async function saveModuleTopics(moduleId: number, list: { id: number | null; title: string; subs: LessonSub[] }[]): Promise<SaveResult> {
    "use server";
    await requireStaff(["developer", "admin"]);
    const [mod] = await db.select({ id: courseModules.id }).from(courseModules).where(and(eq(courseModules.id, moduleId), eq(courseModules.courseId, courseId))).limit(1);
    if (!mod || !Array.isArray(list) || list.length > 60) return { ok: false, error: "This module could not be saved. Reload the page and try again." };
    const existing = await db
      .select()
      .from(courseLessons)
      .where(and(eq(courseLessons.courseId, courseId), eq(courseLessons.moduleId, moduleId)))
      .orderBy(asc(courseLessons.sortOrder), asc(courseLessons.id));
    const keep = new Set(list.map((t) => Number(t.id)).filter(Boolean));
    if ([...keep].some((id) => !existing.some((e) => e.id === id))) return { ok: false, error: "The Lesson was changed elsewhere. Reload the page and try again." };
    const removed = existing.filter((e) => !keep.has(e.id));
    if (removed.length) {
      const ids = removed.map((r) => r.id);
      const [used, tried] = await Promise.all([
        db.select({ id: classSessions.lessonId }).from(classSessions).where(inArray(classSessions.lessonId, ids)),
        db.select({ id: quizAttempts.lessonId }).from(quizAttempts).where(inArray(quizAttempts.lessonId, ids)),
      ]);
      const busy = new Set([...used, ...tried].map((r) => r.id));
      const blocked = removed.find((r) => busy.has(r.id));
      if (blocked) return { ok: false, error: `"${blocked.title}" has class sessions or quiz attempts, so it cannot be deleted. Keep it and rename it instead.` };
    }
    // Keep the module's own sort positions, in the new order; new topics go to the end of the course.
    const slots = existing.map((e) => e.sortOrder).sort((a, b) => a - b);
    let next = await nextSort(courseLessons, courseId);
    for (const [i, t] of list.entries()) {
      const subs = cleanSubs(t.subs);
      const title = String(t.title ?? "").trim().slice(0, 500) || `Topic ${i + 1}`;
      const sortOrder = i < slots.length ? slots[i] : next++;
      if (t.id) {
        await db
          .update(courseLessons)
          // The builder holds the video now; a topic without its quiz item has no quiz.
          .set({ title, content: subs, sortOrder, videoUrl: null, ...(hasQuizItem(subs) ? {} : { quiz: [] }) })
          .where(and(eq(courseLessons.id, Number(t.id)), eq(courseLessons.courseId, courseId)));
      } else {
        await db.insert(courseLessons).values({ courseId, moduleId, title, content: subs, sortOrder });
      }
    }
    if (removed.length) await db.delete(courseLessons).where(inArray(courseLessons.id, removed.map((r) => r.id)));
    revalidatePath(self);
    const saved = await db
      .select()
      .from(courseLessons)
      .where(and(eq(courseLessons.courseId, courseId), eq(courseLessons.moduleId, moduleId)))
      .orderBy(asc(courseLessons.sortOrder), asc(courseLessons.id));
    return { ok: true, topics: saved.map((l) => ({ id: l.id, title: l.title, subs: lessonSubs(l), quizCount: l.quiz.length })) };
  }

  async function alignWithProposal() {
    "use server";
    await requireStaff(["developer", "admin"]);
    const result = await alignCourseWithProposal(courseId, slug);
    revalidatePath(self);
    redirect(result === "ok" ? `${self}?saved=1` : `${self}?err=${result}`);
  }

  async function saveMaterial(formData: FormData) {
    "use server";
    await requireStaff(["developer", "admin"]);
    const title = String(formData.get("title") ?? "").trim().slice(0, 500);
    const url = httpUrl(formData.get("url"));
    if (!title) return;
    if (!url) redirect(backTo(self, formData, "err=url"));
    const audience = formData.get("audience") === "teacher" ? "teacher" : "all";
    // A module of this course, or none (the whole course).
    const moduleId = Number(formData.get("moduleId")) || null;
    const [mod] = moduleId
      ? await db.select({ id: courseModules.id }).from(courseModules).where(and(eq(courseModules.id, moduleId), eq(courseModules.courseId, courseId))).limit(1)
      : [];
    await db.insert(courseMaterials).values({ courseId, title, url, audience, moduleId: mod?.id ?? null, sortOrder: await nextSort(courseMaterials, courseId) });
    revalidatePath(self);
    redirect(backTo(self, formData, "saved=1"));
  }

  async function createModuleExam(formData: FormData) {
    "use server";
    await requireStaff(["developer", "admin"]);
    const moduleId = Number(formData.get("moduleId"));
    const title = String(formData.get("title") ?? "").trim().slice(0, 500);
    const [mod] = moduleId
      ? await db.select({ id: courseModules.id }).from(courseModules).where(and(eq(courseModules.id, moduleId), eq(courseModules.courseId, courseId))).limit(1)
      : [];
    if (!mod || !title) return;
    const [e] = await db.insert(exams).values({ courseId, moduleId: mod.id, title, kind: readExamKind(formData.get("kind")) }).returning({ id: exams.id });
    revalidatePath("/admin/exams");
    revalidatePath(self);
    redirect(`/admin/exams/${e.id}`);
  }

  async function deleteMaterial(formData: FormData) {
    "use server";
    await requireStaff(["developer", "admin"]);
    await db.delete(courseMaterials).where(and(eq(courseMaterials.id, Number(formData.get("id"))), eq(courseMaterials.courseId, courseId)));
    revalidatePath(self);
    redirect(backTo(self, formData, "saved=1"));
  }

  const lessonsPart = (
        <section className="grid gap-3">
          {!current && <h2 className="font-display text-xl font-semibold">{overview ? "Lessons not in a module" : "Lessons"}</h2>}
          {groups.map((g) => {
            const inGroup = lessons.filter((l) => (g.id === null ? !inCourseModule(l.moduleId) : l.moduleId === g.id));
            if (inGroup.length === 0) return null;
            return (
              <div key={g.id ?? "none"} className="grid gap-2">
                {g.title && <h3 className="font-semibold text-(--color-muted)">{g.title} · {plural(inGroup.length, "lesson")}</h3>}
                {inGroup.map((l, i) => {
                  return (
            <details key={l.id} id={`lesson-${l.id}`} className="glass scroll-mt-20">
              <summary className="cursor-pointer p-4 flex items-center gap-3">
                <span className="font-mono text-(--color-cyan)">{String(i + 1).padStart(2, "0")}</span>
                <span className="font-semibold flex-1 truncate">{l.title}</span>
                <span className={`text-sm ${l.quiz.length ? "text-(--ui-btn)" : "text-(--color-muted)"}`}>{l.quiz.length ? `Quiz · ${plural(l.quiz.length, "question")}` : "No quiz"}</span>
                {l.durationMinutes ? <span className="text-sm text-(--color-muted)">{l.durationMinutes % 60 === 0 ? plural(l.durationMinutes / 60, "hour") : `${l.durationMinutes} min`}</span> : null}
              </summary>
              <div className="px-4 pb-4">
                <form action={moveLesson} className="flex gap-2 mb-3">
                  <input type="hidden" name="id" value={l.id} />
                  <button name="dir" value="up" disabled={i === 0} className="admin-btn-ghost">↑ Move up</button>
                  <button name="dir" value="down" disabled={i === inGroup.length - 1} className="admin-btn-ghost">↓ Move down</button>
                </form>
                <LessonForm action={saveLesson} lesson={l} modules={modules} view={tile?.n} />
                <QuizEditor lesson={l} view={tile?.n} add={addQuizQuestion} remove={deleteQuizQuestion} />
                <form action={deleteLesson} className="mt-3 flex justify-end">
                  <input type="hidden" name="id" value={l.id} />
                  {tile && <input type="hidden" name="module" value={tile.n} />}
                  <button className="admin-btn-danger">Delete topic</button>
                </form>
              </div>
            </details>
                  );
                })}
              </div>
            );
          })}
          {(current ? tile?.lessons === 0 : lessons.length === 0) && <p className="glass p-5 text-(--color-muted)">No topics yet{current ? " in this module" : ""}.</p>}
          {sp.err === "quiz" && <p role="alert" className="status-text status-bad">A quiz question needs the question, at least two options and the correct option filled in.</p>}
          {!overview && (
            <div className="glass p-4">
              <div className="font-semibold mb-2">New topic{current ? ` in module ${tile?.n}` : ""}</div>
              <LessonForm key={current?.id ?? 0} action={saveLesson} modules={modules} view={tile?.n} defaultModuleId={current?.id} />
            </div>
          )}
        </section>
  );
  const coursewareForm = (
          <form key={current?.id ?? 0} action={saveMaterial} className="glass p-4 grid gap-3">
            {tile && <input type="hidden" name="module" value={tile.n} />}
            <div className="font-semibold">Add courseware</div>
            <div>
              <label htmlFor="m-title" className="admin-label">Title</label>
              <input id="m-title" name="title" required placeholder="e.g. Learner Slides (PDF)" className="admin-input" />
            </div>
            <div>
              <label htmlFor="m-url" className="admin-label">Link</label>
              <input id="m-url" name="url" type="url" required placeholder="https://drive.google.com/…" className="admin-input" />
            </div>
            {modules.length > 0 && (
              <div>
                <label htmlFor="m-mod" className="admin-label">Module</label>
                <select id="m-mod" name="moduleId" defaultValue={current?.id ?? ""} className="admin-input">
                  <option value="">Whole course (shown in every module)</option>
                  {modules.map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}
                </select>
              </div>
            )}
            <div>
              <label htmlFor="m-aud" className="admin-label">Who can see it</label>
              <select id="m-aud" name="audience" className="admin-input">
                <option value="all">Students and teachers</option>
                <option value="teacher">Teachers only (e.g. lesson plan, answer keys)</option>
              </select>
            </div>
            <button className="admin-btn">Add courseware</button>
          </form>
  );

  if (current && tile) {
    const moduleTopics = lessons.filter((l) => l.moduleId === current.id);
    const builderTopics: BuilderTopic[] = moduleTopics.map((l) => ({ id: l.id, title: l.title, subs: lessonSubs(l), quizCount: l.quiz.length }));
    const quizTopic = moduleTopics.find((l) => String(l.id) === sp.quiz) ?? null;
    const prev = tile.n > 1 ? tile.n - 1 : null;
    const next = tile.n < tiles.length ? tile.n + 1 : null;
    const details: [string, ReactNode][] = [
      ["Module", `${tile.n} of ${tiles.length}`],
      ["Course", course.title],
      ["Course Code", course.courseCode ? <span className="font-mono">{course.courseCode}</span> : "—"],
      ["Level", current.kind ? current.kind.charAt(0).toUpperCase() + current.kind.slice(1) : "—"],
      ["Sessions", current.sessions || (tile.sessions ? plural(tile.sessions, "session") : "—")],
      ["Duration", current.duration || (tile.hours ? plural(tile.hours, "hour") : "—")],
      ["Lessons", tile.lessons],
      ["Courseware", shownMaterials.length],
      ["Exams", moduleExams.length],
    ];
    return (
      <div className="grid gap-5">
        <SavedToast />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link href={self} className="admin-btn-ghost"><HiArrowLeft aria-hidden className="h-4 w-4" /> Back to All Modules</Link>
          <div className="flex flex-wrap gap-2">
            {prev && <Link href={`${self}?module=${prev}`} className="admin-btn-ghost">← Module {prev}</Link>}
            {next && <Link href={`${self}?module=${next}`} className="admin-btn-ghost">Module {next} →</Link>}
            <Link href={`/admin/courses/${slug}/edit#modules`} className="admin-btn-ghost border-(--ui-btn)! text-(--ui-btn)!">
              <HiOutlinePencilSquare aria-hidden className="h-4 w-4" /> Edit Module
            </Link>
          </div>
        </div>
        <div className="portal-panel px-5 py-4 flex flex-wrap items-center gap-3">
          {course.courseCode && (
            <span className="rounded-md border border-(--color-border) bg-(--color-bg) px-2.5 py-1 font-mono text-sm font-bold text-(--ui-btn)">{course.courseCode}</span>
          )}
          <h1 className="text-xl font-bold leading-snug">{current.title}</h1>
        </div>
        {sp.err === "url" && <p role="alert" className="text-red-300">A material link must be a full https:// address (e.g. a Google Drive share link).</p>}

          {sp.err === "has-classes" && <p role="alert" className="text-red-300">This course already has classes, so its modules cannot be replaced. Edit the modules on the Course details page instead.</p>}
          {diff && !diff.same && (
          <section className="glass p-4 grid gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold">Modules differ from the course proposal</h2>
              <p className="text-sm text-(--color-muted)">
                The proposal &ldquo;{diff.proposal.title}&rdquo; lists {plural(diff.proposal.modules.length, "module")}; this course has {diff.stored.length}. Replacing them also changes the modules shown on the public course page.
              </p>
            </div>
            <div className="grid gap-3 md:grid-cols-2 text-sm">
              <div>
                <div className="admin-label">This course</div>
                <ol className="list-decimal pl-5">{diff.stored.map((t) => <li key={t}>{t}</li>)}</ol>
              </div>
              <div>
                <div className="admin-label">Course proposal</div>
                <ol className="list-decimal pl-5">{diff.proposal.modules.map((m) => <li key={m.title}>{m.title} ({m.teachingSessions} teaching + {m.assessmentSessions} assessment)</li>)}</ol>
              </div>
            </div>
            <form action={alignWithProposal} className="flex justify-end">
              <button className="admin-btn-danger">Replace modules and lessons with the proposal</button>
            </form>
          </section>
        )}

        <div className="grid gap-5 lg:grid-cols-[minmax(18rem,26rem)_1fr] items-start">
          <Fold id="module-details" title="Module Details" open>
            <div className="grid gap-2">
              <div className="text-sm text-(--color-muted)">Module Image</div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/api/course-cover/${encodeURIComponent(slug)}?style=midnight&module=${tile.n}&v=${COVER_VERSION}`}
                alt={`Cover of ${current.title}`}
                width={1200}
                height={630}
                className="w-full h-auto rounded-lg border border-(--color-border)"
              />
            </div>
            <CardRows rows={details} />
            {current.details && (
              <div className="grid gap-1">
                <div className="text-sm text-(--color-muted)">What students learn</div>
                <p className="text-sm whitespace-pre-line">{current.details}</p>
              </div>
            )}
          </Fold>

          <div className="grid gap-5 min-w-0">
            <Fold id="courseware" title="Courseware" meta={plural(shownMaterials.length, "item")} open>
              {shownMaterials.length === 0 && <p className="text-sm italic text-(--color-muted)">No courseware yet.</p>}
              <ul className="grid gap-2">
                {shownMaterials.map((m) => (
                  <li key={m.id} className="flex items-center gap-3 rounded-lg border border-(--color-border) px-4 py-3 hover:border-(--color-cyan)">
                    <HiArrowTopRightOnSquare aria-hidden className="h-5 w-5 shrink-0 text-(--ui-btn)" />
                    <a href={m.url} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1">
                      <span className="block font-semibold truncate">{m.title}</span>
                      <span className="block text-xs text-(--color-muted)">
                        Click to open · {m.audience === "teacher" ? "Teachers only" : "Students and teachers"}
                        {m.moduleId === current.id ? "" : " · Whole course"}
                      </span>
                    </a>
                    <form action={deleteMaterial}>
                      <input type="hidden" name="id" value={m.id} />
                      <input type="hidden" name="module" value={tile.n} />
                      <button className="admin-btn-danger" aria-label={`Delete ${m.title}`} title="Delete">
                        <HiOutlineTrash aria-hidden className="h-4 w-4" />
                      </button>
                    </form>
                  </li>
                ))}
              </ul>
              <details>
                <summary className="cursor-pointer text-sm font-semibold text-(--ui-btn)">+ Add courseware</summary>
                <div className="mt-3">{coursewareForm}</div>
              </details>
            </Fold>

            <Fold id="lessons" title="Lessons" meta={`${plural(tile.lessons, "topic")} · ${plural(quizCount, "quiz", "quizzes")}`} open>
              {quizTopic ? (
                <div className="grid gap-3">
                  <Link href={`${self}?module=${tile.n}#lessons`} className="admin-btn-ghost justify-self-start"><HiArrowLeft aria-hidden className="h-4 w-4" /> Back to the Lesson</Link>
                  <div className="font-semibold">{quizTopic.title}</div>
                  <QuizEditor lesson={quizTopic} view={tile.n} add={addQuizQuestion} remove={deleteQuizQuestion} stay />
                </div>
              ) : (
                <>
                  <p className="text-sm text-(--color-muted)">
                    Build each topic as in ai-mms: sub topics with URL links, embedded videos and the topic&rsquo;s quiz. Students and trainers see it on the class page. The module&rsquo;s exam is under Exams.
                  </p>
                  <LessonBuilder
                    initial={builderTopics}
                    save={saveModuleTopics.bind(null, current.id)}
                    quizHref={`${self}?module=${tile.n}&quiz=`}
                    doneHref={self}
                  />
                </>
              )}
            </Fold>

            <Fold id="exams" title="Exams" meta={plural(moduleExams.length, "exam")} open>
              <form action={createModuleExam} className="flex flex-wrap gap-2">
                <input type="hidden" name="moduleId" value={current.id} />
                <label htmlFor="mx-title" className="sr-only">New exam title</label>
                <input id="mx-title" name="title" required placeholder={`e.g. Module ${tile.n} exam`} className="admin-input w-56" />
                <label htmlFor="mx-kind" className="sr-only">Exam type</label>
                <select id="mx-kind" name="kind" defaultValue="mcq" className="admin-input w-44">
                  {EXAM_KINDS.map((k) => <option key={k.key} value={k.key}>{k.label}</option>)}
                </select>
                <button className="admin-btn">New exam</button>
              </form>
              {moduleExams.length > 0 ? (
                <ul className="grid gap-1 text-sm">
                  {moduleExams.map((e) => (
                    <li key={e.id} className="flex items-center justify-between gap-3 py-1.5 border-b border-(--ui-row-line) last:border-b-0">
                      <Link href={`/admin/exams/${e.id}`} className="min-w-0 truncate">
                        <span className="font-semibold hover:text-(--color-cyan)">{e.title}</span>
                        <span className="ml-2 text-(--color-muted)">{examKindLabel(e.kind)}</span>
                      </Link>
                      <span className={`status-text text-right ${e.status === "published" ? "status-ok" : "status-muted"}`}>{e.status}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm italic text-(--color-muted)">No exams in this module yet.</p>
              )}
            </Fold>

            <Fold id="approved-teachers" title="Approved Teachers" meta={plural(teachers.length, "teacher")} open>
              {teachers.length === 0 ? (
                <p className="text-sm italic text-(--color-muted)">
                  No approved teachers yet. A teacher is approved on the class page of this module (Class Management, Classes).
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="admin-table">
                    <thead><tr><th>#</th><th>Teacher</th><th>Telephone</th><th>Email</th><th>Class</th></tr></thead>
                    <tbody>
                      {teachers.map((t, i) => (
                        <tr key={t.email}>
                          <td>{i + 1}.</td>
                          <td className="font-semibold">{t.name}</td>
                          <td>{t.phone || "—"}</td>
                          <td><a href={`mailto:${t.email}`} className="hover:text-(--color-cyan)">{t.email}</a></td>
                          <td className="font-mono text-sm">{t.classes.join(", ")}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Fold>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-5">
      <SavedToast />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <Link href="/admin/courses" className="text-sm text-(--color-muted) hover:text-(--color-cyan)">← Courses</Link>
          <h1 className="page-title truncate">{course.title}</h1>
          <p className="mt-1 text-sm text-(--color-muted)">
            {plural(modules.length, "module")} · {plural(lessons.length, "lesson")} · {plural(materials.length, "material")} ·{" "}
            <Link href={`/admin/exams?course=${courseId}`} className="underline hover:text-(--color-cyan)">{plural(examCount, "exam")}</Link>. Each module runs as its own class; pick one to build what that class sees.
          </p>
        </div>
        <Link href={`/admin/courses/${slug}/edit`} className="admin-btn-ghost">Course details</Link>
      </div>
      {overview && (
        <section className="grid gap-3">
          <h2 className="font-display text-xl font-semibold">Modules</h2>
          <ModuleCards slug={slug} modules={tiles} />
        </section>
      )}
      {sp.err === "url" && <p role="alert" className="text-red-300">A material link must be a full https:// address (e.g. a Google Drive share link).</p>}

      {sp.err === "has-classes" && <p role="alert" className="text-red-300">This course already has classes, so its modules cannot be replaced. Edit the modules on the Course details page instead.</p>}
      {diff && !diff.same && (
        <section className="glass p-4 grid gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold">Modules differ from the course proposal</h2>
            <p className="text-sm text-(--color-muted)">
              The proposal &ldquo;{diff.proposal.title}&rdquo; lists {plural(diff.proposal.modules.length, "module")}; this course has {diff.stored.length}. Replacing them also changes the modules shown on the public course page.
            </p>
          </div>
          <div className="grid gap-3 md:grid-cols-2 text-sm">
            <div>
              <div className="admin-label">This course</div>
              <ol className="list-decimal pl-5">{diff.stored.map((t) => <li key={t}>{t}</li>)}</ol>
            </div>
            <div>
              <div className="admin-label">Course proposal</div>
              <ol className="list-decimal pl-5">{diff.proposal.modules.map((m) => <li key={m.title}>{m.title} ({m.teachingSessions} teaching + {m.assessmentSessions} assessment)</li>)}</ol>
            </div>
          </div>
          <form action={alignWithProposal} className="flex justify-end">
            <button className="admin-btn-danger">Replace modules and lessons with the proposal</button>
          </form>
        </section>
      )}

      <div className="grid gap-5 xl:grid-cols-[1fr_28rem] items-start">
        {(!overview || looseLessons > 0) && lessonsPart}

        <section className="grid gap-3">
          <h2 className="font-display text-xl font-semibold">
            {overview ? "Whole-course courseware" : "Courseware"}
          </h2>
          {overview && <p className="text-sm text-(--color-muted) -mt-2">Shown in every module. Courseware for one module is added on that module&rsquo;s page.</p>}
          <div className="glass rounded-xl overflow-x-auto">
            <table className="admin-table">
              <thead><tr><th>Material</th><th>Module</th><th>Who sees it</th><th className="text-right">Actions</th></tr></thead>
              <tbody>
                {shownMaterials.map((m) => (
                  <tr key={m.id}>
                    <td className="max-w-[12rem] truncate">
                      <a href={m.url} target="_blank" rel="noopener noreferrer" className="font-semibold hover:text-(--color-cyan)">{m.title}</a>
                    </td>
                    <td className="max-w-[10rem] truncate">{modules.find((x) => x.id === m.moduleId)?.title ?? "Whole course"}</td>
                    <td>{m.audience === "teacher" ? "Teachers only" : "Everyone"}</td>
                    <td className="text-right">
                      <form action={deleteMaterial}>
                        <input type="hidden" name="id" value={m.id} />
                        {tile && <input type="hidden" name="module" value={tile.n} />}
                        <button className="admin-btn-danger">Delete</button>
                      </form>
                    </td>
                  </tr>
                ))}
                {shownMaterials.length === 0 && <tr><td colSpan={4} className="text-(--color-muted)">No courseware yet.</td></tr>}
              </tbody>
            </table>
          </div>
          {coursewareForm}
        </section>
      </div>
    </div>
  );
}

function LessonForm({
  action,
  lesson,
  modules,
  view,
  defaultModuleId,
}: {
  action: (f: FormData) => Promise<void>;
  lesson?: typeof courseLessons.$inferSelect;
  modules: { id: number; title: string }[];
  /** The module being shown (`?module=N`), so the form returns to it. */
  view?: number;
  defaultModuleId?: number;
}) {
  const k = lesson ? `l${lesson.id}` : "lnew";
  return (
    <form action={action} className="grid gap-3 md:grid-cols-[1fr_8rem]">
      {lesson && <input type="hidden" name="id" value={lesson.id} />}
      {view ? <input type="hidden" name="module" value={view} /> : null}
      <div>
        <label htmlFor={`${k}-title`} className="admin-label">Title</label>
        <input id={`${k}-title`} name="title" required defaultValue={lesson?.title ?? ""} className="admin-input" />
      </div>
      <div>
        <label htmlFor={`${k}-dur`} className="admin-label">Minutes</label>
        <input id={`${k}-dur`} name="durationMinutes" type="number" min={0} defaultValue={lesson?.durationMinutes ?? ""} className="admin-input" />
      </div>
      {modules.length > 0 && (
        <div className="md:col-span-2">
          <label htmlFor={`${k}-mod`} className="admin-label">Module</label>
          <select id={`${k}-mod`} name="moduleId" defaultValue={lesson?.moduleId ?? defaultModuleId ?? ""} className="admin-input">
            <option value="">Not in a module</option>
            {modules.map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}
          </select>
        </div>
      )}
      <div className="md:col-span-2">
        <label htmlFor={`${k}-body`} className="admin-label">Lesson notes</label>
        <textarea id={`${k}-body`} name="body" rows={4} defaultValue={lesson?.body ?? ""} className="admin-input" />
      </div>
      <div className="md:col-span-2">
        <label htmlFor={`${k}-video`} className="admin-label">Video link (optional)</label>
        <input id={`${k}-video`} name="videoUrl" type="url" defaultValue={lesson?.videoUrl ?? ""} className="admin-input" />
      </div>
      <div className="md:col-span-2 flex justify-end">
        <button className="admin-btn">{lesson ? "Save topic" : "Add topic"}</button>
      </div>
    </form>
  );
}

/** The quiz at the end of a topic: its questions, and a form to add one. */
function QuizEditor({
  lesson,
  view,
  add,
  remove,
  stay,
}: {
  lesson: typeof courseLessons.$inferSelect;
  view?: number;
  /** Return to this quiz editor after a change (the Lesson builder's "Edit Quiz"). */
  stay?: boolean;
  add: (f: FormData) => Promise<void>;
  remove: (f: FormData) => Promise<void>;
}) {
  const k = `q${lesson.id}`;
  const letters = ["A", "B", "C", "D"];
  return (
    <div className="mt-4 rounded-lg border border-(--color-border) p-4 grid gap-3">
      <div>
        <div className="font-semibold">Quiz at the end of this topic</div>
        <p className="text-sm text-(--color-muted)">
          Multiple choice, marked at once. Students may retake it; the class&rsquo;s Quiz Results show each student&rsquo;s best score.
        </p>
      </div>
      {lesson.quiz.length > 0 && (
        <ol className="grid gap-2">
          {lesson.quiz.map((x, i) => (
            <li key={i} className="flex items-start gap-3 rounded-md border border-(--ui-row-line) px-3 py-2">
              <span className="font-mono text-sm text-(--color-muted)">Q{i + 1}</span>
              <div className="min-w-0 flex-1 text-sm">
                <div className="font-semibold whitespace-pre-line">{x.q}</div>
                <ul className="mt-1 grid gap-0.5">
                  {x.options.map((o, j) => (
                    <li key={j} className={j === x.answer ? "status-text status-ok" : "text-(--color-muted)"}>
                      {letters[j]}. {o}{j === x.answer ? " (correct)" : ""}
                    </li>
                  ))}
                </ul>
              </div>
              <form action={remove}>
                <input type="hidden" name="id" value={lesson.id} />
                <input type="hidden" name="index" value={i} />
                {view ? <input type="hidden" name="module" value={view} /> : null}
                {stay && <input type="hidden" name="quiz" value="1" />}
                <button className="admin-btn-danger" aria-label={`Delete question ${i + 1}`} title="Delete question">
                  <HiOutlineTrash aria-hidden className="h-4 w-4" />
                </button>
              </form>
            </li>
          ))}
        </ol>
      )}
      <form action={add} className="grid gap-3 md:grid-cols-2">
        <input type="hidden" name="id" value={lesson.id} />
        {view ? <input type="hidden" name="module" value={view} /> : null}
        {stay && <input type="hidden" name="quiz" value="1" />}
        <div className="md:col-span-2">
          <label htmlFor={`${k}-q`} className="admin-label">New question</label>
          <textarea id={`${k}-q`} name="q" rows={2} required className="admin-input" />
        </div>
        {letters.map((L, i) => (
          <div key={L}>
            <label htmlFor={`${k}-o${i}`} className="admin-label">Option {L}{i < 2 ? "" : " (optional)"}</label>
            <input id={`${k}-o${i}`} name={`o${i}`} required={i < 2} className="admin-input" />
          </div>
        ))}
        <div>
          <label htmlFor={`${k}-a`} className="admin-label">Correct option</label>
          <select id={`${k}-a`} name="answer" defaultValue="0" className="admin-input">
            {letters.map((L, i) => <option key={L} value={i}>{L}</option>)}
          </select>
        </div>
        <div className="flex items-end justify-end">
          <button className="admin-btn">Add question</button>
        </div>
      </form>
    </div>
  );
}

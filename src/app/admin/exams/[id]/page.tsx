import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, asc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { courseModules, courses, examQuestions, examSubmissions, exams } from "@/db/schema";
import { requireStaff } from "@/lib/admin-role";
import { SavedToast } from "@/app/admin/_components/SavedToast";
import { plural } from "@/lib/lms";
import { EXAM_KINDS, examKindLabel, readExamLink, readExamKind } from "@/lib/exam-kinds";

export const dynamic = "force-dynamic";

const ERRORS: Record<string, string> = {
  options: "A multiple-choice question needs at least two options, one per line.",
  answer: "Pick the correct option number for the multiple-choice question.",
  empty: "Add at least one question before publishing.",
  answers: "Every multiple-choice question needs a correct option before publishing.",
  used: "Students have already submitted this exam; it cannot be deleted.",
  link: "The exam link must be a full address starting with https://.",
};

/** Read a question from the form: MCQ options one per line, answer = option number (1-based). */
function readQuestion(formData: FormData) {
  const kind = formData.get("kind") === "short" ? "short" : "mcq";
  const prompt = String(formData.get("prompt") ?? "").trim().slice(0, 5000);
  const marks = Math.min(100, Math.max(1, Number(formData.get("marks")) || 1));
  if (kind === "short") {
    return { ok: true as const, q: { kind, prompt, marks, options: [] as string[], answer: String(formData.get("answer") ?? "").trim().slice(0, 5000) || null } };
  }
  const options = String(formData.get("options") ?? "").split("\n").map((s) => s.trim()).filter(Boolean).slice(0, 10);
  if (options.length < 2) return { ok: false as const, err: "options" };
  const n = Number(formData.get("answer"));
  if (!Number.isInteger(n) || n < 1 || n > options.length) return { ok: false as const, err: "answer" };
  return { ok: true as const, q: { kind, prompt, marks, options, answer: String(n - 1) } };
}

export default async function ExamEditPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ err?: string; edit?: string }>;
}) {
  await requireStaff(["developer", "admin"]);
  const { id } = await params;
  const sp = await searchParams;
  const examId = Number(id);
  const [row] = Number.isFinite(examId)
    ? await db.select({ e: exams, courseTitle: courses.title }).from(exams).innerJoin(courses, eq(courses.id, exams.courseId)).where(eq(exams.id, examId)).limit(1)
    : [];
  if (!row) notFound();
  const { e } = row;
  const questions = await db.select().from(examQuestions).where(eq(examQuestions.examId, examId)).orderBy(asc(examQuestions.sortOrder), asc(examQuestions.id));
  const total = questions.reduce((n, q) => n + q.marks, 0);
  const modules = await db
    .select({ id: courseModules.id, title: courseModules.title })
    .from(courseModules)
    .where(eq(courseModules.courseId, e.courseId))
    .orderBy(asc(courseModules.sortOrder), asc(courseModules.id));
  const self = `/admin/exams/${examId}`;
  const editing = questions.find((q) => String(q.id) === sp.edit);

  async function saveExam(formData: FormData) {
    "use server";
    await requireStaff(["developer", "admin"]);
    const rawLink = String(formData.get("linkUrl") ?? "").trim();
    const linkUrl = readExamLink(rawLink);
    if (rawLink && !linkUrl) redirect(`${self}?err=link`);
    await db
      .update(exams)
      .set({
        kind: readExamKind(formData.get("kind")),
        linkUrl,
        title: String(formData.get("title") ?? "").trim().slice(0, 500) || e.title,
        instructions: String(formData.get("instructions") ?? "").trim().slice(0, 5000) || null,
        durationMinutes: Number(formData.get("durationMinutes")) || null,
        passMark: Math.min(100, Math.max(1, Number(formData.get("passMark")) || 50)),
        moduleId: modules.some((m) => m.id === Number(formData.get("moduleId"))) ? Number(formData.get("moduleId")) : null,
        updatedAt: new Date(),
      })
      .where(eq(exams.id, examId));
    revalidatePath(self);
    redirect(`${self}?saved=1`);
  }

  async function setStatus(formData: FormData) {
    "use server";
    await requireStaff(["developer", "admin"]);
    const status = formData.get("status") === "published" ? "published" : "draft";
    if (status === "published") {
      const qs = await db.select().from(examQuestions).where(eq(examQuestions.examId, examId));
      if (qs.length === 0) redirect(`${self}?err=empty`);
      if (qs.some((q) => q.kind === "mcq" && q.answer === null)) redirect(`${self}?err=answers`);
    }
    await db.update(exams).set({ status, updatedAt: new Date() }).where(eq(exams.id, examId));
    revalidatePath(self);
    redirect(`${self}?saved=1`);
  }

  async function addQuestion(formData: FormData) {
    "use server";
    await requireStaff(["developer", "admin"]);
    const r = readQuestion(formData);
    if (!r.ok) redirect(`${self}?err=${r.err}`);
    if (!r.q.prompt) return;
    const [{ n }] = await db.select({ n: sql<number>`coalesce(max(${examQuestions.sortOrder}),0)::int` }).from(examQuestions).where(eq(examQuestions.examId, examId));
    await db.insert(examQuestions).values({ examId, ...r.q, sortOrder: n + 1 });
    await db.update(exams).set({ updatedAt: new Date() }).where(eq(exams.id, examId));
    revalidatePath(self);
    redirect(`${self}?saved=1#questions`);
  }

  async function updateQuestion(formData: FormData) {
    "use server";
    await requireStaff(["developer", "admin"]);
    const qid = Number(formData.get("qid"));
    const r = readQuestion(formData);
    if (!r.ok) redirect(`${self}?edit=${qid}&err=${r.err}`);
    if (!r.q.prompt) return;
    await db.update(examQuestions).set(r.q).where(and(eq(examQuestions.id, qid), eq(examQuestions.examId, examId)));
    revalidatePath(self);
    redirect(`${self}?saved=1#questions`);
  }

  async function deleteQuestion(formData: FormData) {
    "use server";
    await requireStaff(["developer", "admin"]);
    const qid = Number(formData.get("qid"));
    await db.delete(examQuestions).where(and(eq(examQuestions.id, qid), eq(examQuestions.examId, examId)));
    revalidatePath(self);
    redirect(`${self}?saved=1#questions`);
  }

  async function deleteExam() {
    "use server";
    await requireStaff(["developer", "admin"]);
    const [used] = await db.select({ id: examSubmissions.id }).from(examSubmissions).where(eq(examSubmissions.examId, examId)).limit(1);
    if (used) redirect(`${self}?err=used`);
    await db.delete(exams).where(eq(exams.id, examId));
    revalidatePath("/admin/exams");
    redirect("/admin/exams");
  }

  const published = e.status === "published";

  return (
    <div className="grid gap-5">
      <SavedToast />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <Link href="/admin/exams" className="text-sm text-(--color-muted) hover:text-(--color-cyan)">← Exams</Link>
          <h1 className="page-title truncate">{e.title}</h1>
          <p className="mt-1 text-(--color-muted) meta-line">
            <span>{row.courseTitle}</span>
            <span>{examKindLabel(e.kind)}</span>
            <span>{plural(questions.length, "question")}</span>
            <span>{total} marks</span>
            <span className={`status-text ${published ? "status-ok" : "status-warn"}`}>{published ? "● Published" : "○ Draft"}</span>
          </p>
        </div>
        <form action={setStatus}>
          <input type="hidden" name="status" value={published ? "draft" : "published"} />
          <button className={published ? "admin-btn-ghost" : "admin-btn"}>{published ? "Move back to draft" : "Publish exam"}</button>
        </form>
      </div>

      {sp.err && ERRORS[sp.err] && <p role="alert" className="text-red-300">{ERRORS[sp.err]}</p>}

      <div className="grid gap-5 xl:grid-cols-[1fr_24rem] items-start">
        <section id="questions" className="grid gap-3">
          {questions.map((q, i) =>
            editing?.id === q.id ? (
              <QuestionForm key={q.id} action={updateQuestion} q={q} submitLabel="Save question" cancelHref={`${self}#questions`} />
            ) : (
              <article key={q.id} className="glass p-4">
                <div className="flex items-start gap-3">
                  <span className="font-mono text-(--color-cyan)">{String(i + 1).padStart(2, "0")}</span>
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold whitespace-pre-line">{q.prompt}</div>
                    <div className="text-xs text-(--color-muted) mt-0.5">
                      {q.kind === "mcq" ? "Multiple choice" : "Written answer"} · {q.marks} {q.marks === 1 ? "mark" : "marks"}
                    </div>
                    {q.kind === "mcq" ? (
                      <ol className="mt-2 grid gap-0.5 text-sm">
                        {q.options.map((o, oi) => (
                          <li key={oi} className={String(oi) === q.answer ? "text-(--color-cyan) font-semibold" : ""}>
                            {String.fromCharCode(65 + oi)}. {o} {String(oi) === q.answer && "✓"}
                          </li>
                        ))}
                      </ol>
                    ) : (
                      q.answer && <p className="mt-2 text-sm text-(--color-muted) whitespace-pre-line">Model answer: {q.answer}</p>
                    )}
                  </div>
                  <div className="flex gap-2 shrink-0">
                    <Link href={`${self}?edit=${q.id}#questions`} className="admin-btn-ghost">Edit</Link>
                    <form action={deleteQuestion}>
                      <input type="hidden" name="qid" value={q.id} />
                      <button className="admin-btn-danger" aria-label={`Delete question ${i + 1}`}>Delete</button>
                    </form>
                  </div>
                </div>
              </article>
            ),
          )}
          {questions.length === 0 && <p className="glass p-5 text-(--color-muted)">No questions yet. Add the first one below.</p>}
          <QuestionForm action={addQuestion} submitLabel="Add question" />
        </section>

        <aside className="glass p-5">
          <h2 className="font-display text-lg font-semibold">Exam settings</h2>
          <form action={saveExam} className="mt-3 grid gap-3">
            <div>
              <label htmlFor="title" className="admin-label">Title</label>
              <input id="title" name="title" defaultValue={e.title} className="admin-input" />
            </div>
            <div>
              <label htmlFor="kind" className="admin-label">Type</label>
              <select id="kind" name="kind" defaultValue={e.kind} className="admin-input">
                {EXAM_KINDS.map((k) => <option key={k.key} value={k.key}>{k.label}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="linkUrl" className="admin-label">Exam link (optional)</label>
              <input id="linkUrl" name="linkUrl" type="url" defaultValue={e.linkUrl ?? ""} placeholder="https://docs.google.com/…" className="admin-input" />
              <p className="mt-1 text-sm text-(--color-muted)">The question paper or brief, e.g. a Google Doc or Form. Students see “Open Exam Link” once the trainer publishes the exam.</p>
            </div>
            <div>
              <label htmlFor="instructions" className="admin-label">Instructions to students</label>
              <textarea id="instructions" name="instructions" rows={5} defaultValue={e.instructions ?? ""} className="admin-input" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="durationMinutes" className="admin-label">Duration (min)</label>
                <input id="durationMinutes" name="durationMinutes" type="number" min={0} defaultValue={e.durationMinutes ?? ""} className="admin-input" />
              </div>
              <div>
                <label htmlFor="passMark" className="admin-label">Pass mark (%)</label>
                <input id="passMark" name="passMark" type="number" min={1} max={100} defaultValue={e.passMark} className="admin-input" />
              </div>
            </div>
            <div>
              <label htmlFor="moduleId" className="admin-label">Assesses</label>
              <select id="moduleId" name="moduleId" defaultValue={e.moduleId ?? ""} className="admin-input">
                <option value="">The whole course (final certificate)</option>
                {modules.map((m) => (
                  <option key={m.id} value={m.id}>{m.title}</option>
                ))}
              </select>
              <p className="mt-1 text-sm text-(--color-muted)">A student earns the module certificate once the module has ended and they are Competent in its exams.</p>
            </div>
            <button className="admin-btn">Save settings</button>
          </form>
          <p className="mt-3 text-sm text-(--color-muted)">
            Papers with only multiple-choice questions are marked at once: C at or above the pass mark, NYC below it. Papers with written answers wait for the teacher.
          </p>
          <form action={deleteExam} className="mt-4 pt-4 border-t border-(--color-border) flex justify-end">
            <button className="admin-btn-danger">Delete exam</button>
          </form>
        </aside>
      </div>
    </div>
  );
}

function QuestionForm({
  action,
  q,
  submitLabel,
  cancelHref,
}: {
  action: (f: FormData) => Promise<void>;
  q?: typeof examQuestions.$inferSelect;
  submitLabel: string;
  cancelHref?: string;
}) {
  const key = q ? `q${q.id}` : "new";
  return (
    <form action={action} className="glass p-4 grid gap-3 md:grid-cols-[1fr_9rem_7rem]">
      {q && <input type="hidden" name="qid" value={q.id} />}
      <div className="md:col-span-3 font-semibold">{q ? "Edit question" : "New question"}</div>
      <div className="md:col-span-1">
        <label htmlFor={`${key}-prompt`} className="admin-label">Question</label>
        <textarea id={`${key}-prompt`} name="prompt" required rows={2} defaultValue={q?.prompt ?? ""} className="admin-input" />
      </div>
      <div>
        <label htmlFor={`${key}-kind`} className="admin-label">Type</label>
        <select id={`${key}-kind`} name="kind" defaultValue={q?.kind ?? "mcq"} className="admin-input">
          <option value="mcq">Multiple choice</option>
          <option value="short">Written answer</option>
        </select>
      </div>
      <div>
        <label htmlFor={`${key}-marks`} className="admin-label">Marks</label>
        <input id={`${key}-marks`} name="marks" type="number" min={1} max={100} defaultValue={q?.marks ?? 1} className="admin-input" />
      </div>
      <div className="md:col-span-2">
        <label htmlFor={`${key}-options`} className="admin-label">Options (multiple choice, one per line)</label>
        <textarea id={`${key}-options`} name="options" rows={4} defaultValue={q?.options.join("\n") ?? ""} className="admin-input" />
      </div>
      <div>
        <label htmlFor={`${key}-answer`} className="admin-label">Answer</label>
        <input
          id={`${key}-answer`}
          name="answer"
          defaultValue={q ? (q.kind === "mcq" && q.answer !== null ? String(Number(q.answer) + 1) : q.answer ?? "") : ""}
          placeholder="e.g. 2"
          className="admin-input"
        />
      </div>
      <div className="md:col-span-3 flex justify-end gap-2">
        {cancelHref && <Link href={cancelHref} className="admin-btn-ghost">Cancel</Link>}
        <button className="admin-btn">{submitLabel}</button>
      </div>
    </form>
  );
}

import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { classExams, examQuestions, examSubmissions, exams, users } from "@/db/schema";
import { canTeach, getClassForUser, requirePortalUser, plural } from "@/lib/lms";
import { ExamResult } from "@/components/portal/StatusText";
import { examKindLabel } from "@/lib/exam-kinds";

type Q = typeof examQuestions.$inferSelect;

const STAMP: Intl.DateTimeFormatOptions = { timeZone: "Asia/Singapore", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" };

/** The assessor's signature on a submitted paper, once signed on the Grading Roster. */
function AssessorStamp({ s }: { s: typeof examSubmissions.$inferSelect }) {
  if (!s.assessorSignature || !s.assessorSignedAt) return null;
  return (
    <div className="mt-2 grid justify-items-start gap-1 text-sm">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={s.assessorSignature} alt={`Signature of ${s.assessorName}`} className="h-16 w-auto rounded-md border border-(--color-border) bg-[#fff] p-1" />
      <span className="text-(--color-muted)">Assessor: {s.assessorName} · signed {s.assessorSignedAt.toLocaleString("en-SG", STAMP)} SGT</span>
    </div>
  );
}

function totalMarks(qs: Q[]) {
  return qs.reduce((n, q) => n + q.marks, 0);
}

/** Marks for MCQ answers; short answers wait for the teacher. */
function autoMark(qs: Q[], answers: Record<string, string>) {
  let score = 0;
  for (const q of qs) if (q.kind === "mcq" && q.answer !== null && answers[String(q.id)] === q.answer) score += q.marks;
  return score;
}

async function loadExam(classId: number, examId: number) {
  const user = await requirePortalUser(`/lms/classes/${classId}/exams/${examId}`);
  const ctx = await getClassForUser(classId, user);
  if (!ctx) notFound();
  const [exam] = await db
    .select()
    .from(exams)
    .where(and(eq(exams.id, examId), eq(exams.courseId, ctx.course.id), eq(exams.status, "published")))
    .limit(1);
  if (!exam) notFound();
  const [state] = await db
    .select()
    .from(classExams)
    .where(and(eq(classExams.classId, classId), eq(classExams.examId, examId)))
    .limit(1);
  const questions = await db.select().from(examQuestions).where(eq(examQuestions.examId, examId)).orderBy(asc(examQuestions.sortOrder), asc(examQuestions.id));
  return { user, ctx, exam, isOpen: state?.isOpen ?? false, questions };
}

export default async function ExamPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; examId: string }>;
  searchParams: Promise<{ sub?: string }>;
}) {
  const { id, examId: eid } = await params;
  const sp = await searchParams;
  const classId = Number(id);
  const examId = Number(eid);
  const { user, ctx, exam, isOpen, questions } = await loadExam(classId, examId);
  const base = `/lms/classes/${classId}`;
  const teaching = canTeach(ctx.view);
  const total = totalMarks(questions);

  async function submit(formData: FormData) {
    "use server";
    const { user: me, ctx: c, isOpen: open, questions: qs, exam: ex } = await loadExam(classId, examId);
    if (c.view !== "student" || !open) redirect(`${base}?tab=exams`);
    const answers: Record<string, string> = {};
    for (const q of qs) {
      const v = String(formData.get(`q_${q.id}`) ?? "").slice(0, 5000);
      if (q.kind === "mcq" && v !== "" && !(Number(v) >= 0 && Number(v) < q.options.length)) continue;
      answers[String(q.id)] = v;
    }
    const auto = autoMark(qs, answers);
    const all = totalMarks(qs);
    const onlyMcq = qs.every((q) => q.kind === "mcq");
    // MCQ-only papers are graded at once; papers with written answers wait for the teacher.
    const result = onlyMcq && all > 0 ? (auto * 100 >= ex.passMark * all ? "C" : "NYC") : null;
    await db
      .insert(examSubmissions)
      .values({
        classId,
        examId,
        userId: me.id,
        answers,
        autoScore: auto,
        totalMarks: all,
        score: onlyMcq ? auto : null,
        result,
        gradedAt: result ? new Date() : null,
      })
      .onConflictDoNothing();
    revalidatePath(base);
    redirect(`${base}/exams/${examId}`);
  }

  async function grade(formData: FormData) {
    "use server";
    const { user: me, ctx: c } = await loadExam(classId, examId);
    if (!canTeach(c.view)) notFound();
    const subId = Number(formData.get("subId"));
    const score = Math.max(0, Math.round(Number(formData.get("score"))));
    const result = formData.get("result") === "C" ? "C" : formData.get("result") === "NYC" ? "NYC" : null;
    if (!result) redirect(`${base}/exams/${examId}?sub=${subId}&err=result`);
    const mineOnly = and(eq(examSubmissions.id, subId), eq(examSubmissions.classId, classId), eq(examSubmissions.examId, examId));
    // The assessor signed a particular outcome: a changed result or score needs signing again.
    const [before] = await db.select({ result: examSubmissions.result, score: examSubmissions.score }).from(examSubmissions).where(mineOnly);
    const changed = !before || before.result !== result || before.score !== (Number.isFinite(score) ? score : null);
    await db
      .update(examSubmissions)
      .set({
        ...(changed ? { assessorSignature: null, assessorName: null, assessorSignedAt: null } : {}),
        score: Number.isFinite(score) ? score : null,
        result,
        feedback: String(formData.get("feedback") ?? "").slice(0, 5000) || null,
        gradedById: me.id,
        gradedAt: new Date(),
      })
      .where(mineOnly);
    revalidatePath(`${base}/exams/${examId}`);
    redirect(`${base}/exams/${examId}?saved=1`);
  }

  const header = (
    <>
      <nav className="text-sm text-(--color-muted)" aria-label="Breadcrumb">
        <Link href="/lms" className="hover:text-(--color-cyan)">My Classes</Link> <span aria-hidden>›</span>{" "}
        <Link href={`${base}?tab=exams`} className="hover:text-(--color-cyan) font-mono">{ctx.cls.runCode}</Link> <span aria-hidden>›</span> Exam
      </nav>
      <header className="portal-panel p-5">
        <h1 className="page-title">{exam.title}</h1>
        <p className="mt-2 text-(--color-muted) meta-line">
          <span>{examKindLabel(exam.kind)}</span>
          <span>{plural(questions.length, "question")}</span>
          <span>{total} marks</span>
          <span>Pass mark {exam.passMark}%</span>
          <span>{exam.durationMinutes ? `${exam.durationMinutes} minutes` : "No time limit"}</span>
        </p>
        {exam.instructions && <p className="mt-3 whitespace-pre-line">{exam.instructions}</p>}
        {exam.linkUrl && (teaching || isOpen) && (
          <p className="mt-3">
            <a href={exam.linkUrl} target="_blank" rel="noopener noreferrer" className="portal-btn-ghost">Open Exam Link</a>
          </p>
        )}
      </header>
    </>
  );

  /* ── Teacher: submissions + grading ─────────────────────────────────── */
  if (teaching) {
    const subs = await db
      .select({ s: examSubmissions, name: users.name, email: users.email })
      .from(examSubmissions)
      .innerJoin(users, eq(users.id, examSubmissions.userId))
      .where(and(eq(examSubmissions.classId, classId), eq(examSubmissions.examId, examId)))
      .orderBy(asc(users.name));
    const current = subs.find((r) => String(r.s.id) === sp.sub);

    return (
      <div className="grid gap-4">
        {header}
        <div className="grid gap-4 lg:grid-cols-[minmax(0,26rem)_1fr] items-start">
          <section className="portal-panel overflow-x-auto">
            <table className="portal-table">
              <thead><tr><th>Student</th><th>Result</th><th>Score</th></tr></thead>
              <tbody>
                {subs.map((r) => (
                  <tr key={r.s.id} className={current?.s.id === r.s.id ? "bg-(--color-bg)" : ""}>
                    <td>
                      <Link href={`?sub=${r.s.id}`} className="font-semibold hover:text-(--color-cyan)">{r.name}</Link>
                    </td>
                    <td><ExamResult result={r.s.result} /></td>
                    <td>{r.s.result ? `${r.s.score ?? r.s.autoScore ?? 0}/${r.s.totalMarks ?? total}` : "—"}</td>
                  </tr>
                ))}
                {subs.length === 0 && <tr><td colSpan={3} className="text-(--color-muted)">No submissions yet.</td></tr>}
              </tbody>
            </table>
          </section>
          <section className="portal-panel p-5">
            {!current ? (
              <p className="text-(--color-muted)">Pick a student to see their answers and grade the paper.</p>
            ) : (
              <>
                <h2 className="font-display text-lg font-semibold">{current.name}</h2>
                <p className="text-sm text-(--color-muted)">
                  Submitted {current.s.submittedAt.toLocaleString("en-SG", STAMP)} · auto-marked {current.s.autoScore ?? 0} of {total}
                </p>
                <AssessorStamp s={current.s} />
                <ol className="mt-4 grid gap-3">
                  {questions.map((q, i) => {
                    const a = (current.s.answers as Record<string, string>)[String(q.id)] ?? "";
                    const right = q.kind === "mcq" && a !== "" && a === q.answer;
                    return (
                      <li key={q.id} className="border border-(--color-border) rounded-lg p-3">
                        <div className="font-semibold">{i + 1}. {q.prompt} <span className="text-sm text-(--color-muted)">({q.marks} {q.marks === 1 ? "mark" : "marks"})</span></div>
                        {q.kind === "mcq" ? (
                          <div className="mt-1 text-sm">
                            Answer: {a === "" ? <em>blank</em> : q.options[Number(a)]}{" "}
                            <span className={`status-text ${right ? "status-ok" : "status-bad"}`}>{right ? "✓ Correct" : "✕ Wrong"}</span>
                            {!right && q.answer !== null && <div className="text-(--color-muted)">Correct: {q.options[Number(q.answer)]}</div>}
                          </div>
                        ) : (
                          <div className="mt-1 text-sm grid gap-1">
                            <div className="whitespace-pre-line">{a || <em>blank</em>}</div>
                            {q.answer && <div className="text-(--color-muted) whitespace-pre-line">Model answer: {q.answer}</div>}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ol>
                <form action={grade} className="mt-4 grid gap-3 sm:grid-cols-[8rem_1fr] items-end">
                  <input type="hidden" name="subId" value={current.s.id} />
                  <div>
                    <label htmlFor="score" className="portal-label">Score / {total}</label>
                    <input id="score" name="score" type="number" min={0} max={total} defaultValue={current.s.score ?? current.s.autoScore ?? 0} className="portal-input" />
                  </div>
                  <fieldset>
                    <legend className="portal-label">Result</legend>
                    <div className="flex gap-4 min-h-[44px] items-center">
                      {(["C", "NYC"] as const).map((r) => (
                        <label key={r} className="inline-flex items-center gap-2 cursor-pointer">
                          <input type="radio" name="result" value={r} required defaultChecked={current.s.result === r} className="w-4 h-4 accent-[#047857]" />
                          {r === "C" ? "Competent (C)" : "Not yet competent (NYC)"}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  <div className="sm:col-span-2">
                    <label htmlFor="feedback" className="portal-label">Feedback to the student (optional)</label>
                    <textarea id="feedback" name="feedback" rows={3} defaultValue={current.s.feedback ?? ""} className="portal-input" />
                  </div>
                  <button className="portal-btn sm:col-span-2">Save grade</button>
                </form>
              </>
            )}
          </section>
        </div>
      </div>
    );
  }

  /* ── Student: result or the paper ───────────────────────────────────── */
  const [mine] = await db
    .select()
    .from(examSubmissions)
    .where(and(eq(examSubmissions.classId, classId), eq(examSubmissions.examId, examId), eq(examSubmissions.userId, user.id)))
    .limit(1);

  if (mine) {
    return (
      <div className="grid gap-4">
        {header}
        <section className="portal-panel p-5 grid gap-2">
          <h2 className="font-display text-lg font-semibold">Your result</h2>
          <ExamResult result={mine.result} />
          {mine.score !== null && <p>Score: {mine.score} of {mine.totalMarks ?? total}</p>}
          {mine.feedback && <p className="whitespace-pre-line">Teacher’s feedback: {mine.feedback}</p>}
          <AssessorStamp s={mine} />
          <p className="text-sm text-(--color-muted)">
            Submitted {mine.submittedAt.toLocaleString("en-SG", STAMP)} SGT.
          </p>
        </section>
      </div>
    );
  }

  if (!isOpen) {
    return (
      <div className="grid gap-4">
        {header}
        <p className="portal-panel p-5 text-(--color-muted)">This exam is not published. Your teacher will publish it when it is time.</p>
      </div>
    );
  }

  return (
    <div className="grid gap-4">
      {header}
      <form action={submit} className="grid gap-3">
        {questions.map((q, i) => (
          <fieldset key={q.id} className="portal-panel p-5">
            <legend className="sr-only">Question {i + 1}</legend>
            <div className="font-semibold">
              {i + 1}. {q.prompt} <span className="text-sm text-(--color-muted) font-normal">({q.marks} {q.marks === 1 ? "mark" : "marks"})</span>
            </div>
            {q.kind === "mcq" ? (
              <div className="mt-3 grid gap-1">
                {q.options.map((opt, oi) => (
                  <label key={oi} className="flex items-start gap-3 p-2 rounded-md hover:bg-(--color-bg) cursor-pointer min-h-[44px]">
                    <input type="radio" name={`q_${q.id}`} value={oi} className="mt-1 w-4 h-4 accent-[#047857]" />
                    <span>{opt}</span>
                  </label>
                ))}
              </div>
            ) : (
              <>
                <label htmlFor={`q_${q.id}`} className="sr-only">Your answer</label>
                <textarea id={`q_${q.id}`} name={`q_${q.id}`} rows={5} maxLength={5000} className="portal-input mt-3" />
              </>
            )}
          </fieldset>
        ))}
        <div className="portal-panel p-4 flex flex-wrap items-center justify-between gap-3">
          <span className="text-sm text-(--color-muted)">Check your answers. You can submit once.</span>
          <button className="portal-btn px-6">Submit exam</button>
        </div>
      </form>
    </div>
  );
}

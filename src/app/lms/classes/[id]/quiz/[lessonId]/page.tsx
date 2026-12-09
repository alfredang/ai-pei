import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { courseLessons, courseModules, quizAttempts } from "@/db/schema";
import { canTeach, getClassForUser, plural, requirePortalUser } from "@/lib/lms";
import { scoreQuiz } from "@/lib/quiz";

export const metadata = { title: "Topic quiz" };

const LETTERS = ["A", "B", "C", "D"];

/** The quiz at the end of a topic: in the class's course, with questions. */
async function loadQuiz(classId: number, lessonId: number) {
  const user = await requirePortalUser(`/lms/classes/${classId}/quiz/${lessonId}`);
  const ctx = await getClassForUser(classId, user);
  if (!ctx) notFound();
  const [lesson] = await db
    .select()
    .from(courseLessons)
    .where(and(eq(courseLessons.id, lessonId), eq(courseLessons.courseId, ctx.course.id)))
    .limit(1);
  if (!lesson || lesson.quiz.length === 0) notFound();
  return { user, ctx, lesson };
}

/**
 * A topic quiz, as on ai-mms: multiple choice, marked at once, with the right
 * answers shown after each attempt. Students may retake it; teachers preview it.
 */
export default async function QuizPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; lessonId: string }>;
  searchParams: Promise<{ attempt?: string; err?: string }>;
}) {
  const { id, lessonId: lid } = await params;
  const sp = await searchParams;
  const classId = Number(id);
  const lessonId = Number(lid);
  const { user, ctx, lesson } = await loadQuiz(classId, lessonId);
  const teaching = canTeach(ctx.view);
  const base = `/lms/classes/${classId}`;

  // The topic's place in its module, for the heading and the way back.
  const [mods, siblings, attempts] = await Promise.all([
    db.select({ id: courseModules.id, title: courseModules.title }).from(courseModules).where(eq(courseModules.courseId, ctx.course.id)).orderBy(asc(courseModules.sortOrder), asc(courseModules.id)),
    db.select({ id: courseLessons.id, moduleId: courseLessons.moduleId }).from(courseLessons).where(eq(courseLessons.courseId, ctx.course.id)).orderBy(asc(courseLessons.sortOrder), asc(courseLessons.id)),
    teaching
      ? []
      : db
          .select()
          .from(quizAttempts)
          .where(and(eq(quizAttempts.classId, classId), eq(quizAttempts.lessonId, lessonId), eq(quizAttempts.userId, user.id)))
          .orderBy(asc(quizAttempts.createdAt), asc(quizAttempts.id)),
  ]);
  const moduleNo = mods.findIndex((m) => m.id === lesson.moduleId) + 1;
  const topicNo = siblings.filter((l) => l.moduleId === lesson.moduleId).findIndex((l) => l.id === lesson.id) + 1;
  const back = `${base}?tab=lessons${moduleNo ? `&module=${moduleNo}` : ""}`;
  const shown = attempts.find((a) => a.id === Number(sp.attempt)) ?? null;
  const best = attempts.length ? Math.max(...attempts.map((a) => a.score)) : null;

  async function submit(formData: FormData) {
    "use server";
    const { user: me, ctx: c, lesson: l } = await loadQuiz(classId, lessonId);
    if (c.view !== "student") throw new Error("Not allowed");
    const answers = l.quiz.map((_, i) => {
      const n = Number(formData.get(`a${i}`));
      return Number.isInteger(n) ? n : -1;
    });
    if (answers.some((a) => a < 0)) redirect(`${base}/quiz/${lessonId}?err=all`);
    const [row] = await db
      .insert(quizAttempts)
      .values({ classId, lessonId, userId: me.id, answers, score: scoreQuiz(l.quiz, answers), total: l.quiz.length })
      .returning({ id: quizAttempts.id });
    revalidatePath(base);
    redirect(`${base}/quiz/${lessonId}?attempt=${row.id}`);
  }

  return (
    <div className="grid gap-4 max-w-3xl">
      <nav className="text-sm text-(--color-muted)" aria-label="Breadcrumb">
        <Link href={back} className="hover:text-(--color-cyan)">‹ Back to the lessons</Link>
      </nav>
      <header className="portal-panel p-5">
        <p className="portal-kicker">{moduleNo ? `Module ${moduleNo} · ` : ""}Topic {topicNo} quiz</p>
        <h1 className="page-title leading-tight">{lesson.title}</h1>
        <p className="mt-2 text-(--color-muted) meta-line">
          <span>{plural(lesson.quiz.length, "question")}</span>
          <span className="font-mono">{ctx.cls.runCode}</span>
          {!teaching && attempts.length > 0 && <span>Best {best}/{lesson.quiz.length} · {plural(attempts.length, "attempt")}</span>}
          {teaching && <span>Preview: the correct answers are marked</span>}
        </p>
      </header>

      {shown ? (
        <>
          <section className="portal-panel p-5 flex flex-wrap items-center justify-between gap-3" aria-live="polite">
            <div>
              <div className="font-display text-2xl font-bold">
                You scored {shown.score} of {shown.total}
              </div>
              <div className="text-sm text-(--color-muted)">
                {shown.score === shown.total ? "All correct. Well done." : "The correct answers are shown below. You can take the quiz again."}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link href={`${base}/quiz/${lessonId}`} className="portal-btn-sm">Retake quiz</Link>
              <Link href={back} className="portal-btn-ghost">Back to the lessons</Link>
            </div>
          </section>
          <ol className="grid gap-3">
            {lesson.quiz.map((x, i) => {
              const mine = shown.answers[i];
              const right = mine === x.answer;
              return (
                <li key={i} className="portal-panel p-4 grid gap-2">
                  <div className="flex items-start justify-between gap-3">
                    <p className="font-semibold whitespace-pre-line">{i + 1}. {x.q}</p>
                    <span className={`status-text ${right ? "status-ok" : "status-bad"}`}>{right ? "Correct" : "Incorrect"}</span>
                  </div>
                  <ul className="grid gap-1 text-sm">
                    {x.options.map((o, j) => (
                      <li key={j} className={j === x.answer ? "status-text status-ok" : j === mine ? "status-text status-bad" : "text-(--color-muted)"}>
                        {LETTERS[j]}. {o}
                        {j === x.answer ? " (correct answer)" : j === mine ? " (your answer)" : ""}
                      </li>
                    ))}
                  </ul>
                </li>
              );
            })}
          </ol>
        </>
      ) : teaching ? (
        <ol className="grid gap-3">
          {lesson.quiz.map((x, i) => (
            <li key={i} className="portal-panel p-4 grid gap-2">
              <p className="font-semibold whitespace-pre-line">{i + 1}. {x.q}</p>
              <ul className="grid gap-1 text-sm">
                {x.options.map((o, j) => (
                  <li key={j} className={j === x.answer ? "status-text status-ok" : "text-(--color-muted)"}>
                    {LETTERS[j]}. {o}{j === x.answer ? " (correct answer)" : ""}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      ) : (
        <form action={submit} className="grid gap-3">
          {sp.err === "all" && <p role="alert" className="status-text status-bad">Answer every question, then submit.</p>}
          {lesson.quiz.map((x, i) => (
            <fieldset key={i} className="portal-panel p-4 grid gap-2">
              <legend className="sr-only">Question {i + 1}</legend>
              <p className="font-semibold whitespace-pre-line">{i + 1}. {x.q}</p>
              {x.options.map((o, j) => (
                <label key={j} className="flex items-start gap-3 rounded-lg border border-(--color-border) px-3 py-2.5 cursor-pointer min-h-[44px] hover:border-(--color-cyan) has-[:checked]:border-(--color-cyan)">
                  <input type="radio" name={`a${i}`} value={j} required className="mt-1 h-4 w-4 accent-(--ui-btn)" />
                  <span>{LETTERS[j]}. {o}</span>
                </label>
              ))}
            </fieldset>
          ))}
          <div className="flex justify-end">
            <button className="portal-btn px-6">Submit answers</button>
          </div>
        </form>
      )}
    </div>
  );
}

/**
 * Topic quizzes, as on ai-mms and ai-lms-tms: each topic (a course lesson) can
 * end with a short multiple-choice quiz (`course_lessons.quiz`). Students may
 * take it as often as they like; every attempt is kept in `quiz_attempts`, and
 * the class's Quiz Results rank students by the total of their best scores.
 */
import { and, asc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { courseLessons, courseModules, quizAttempts } from "@/db/schema";
import { classRoster } from "@/lib/lms";

export type QuizQuestion = { q: string; options: string[]; answer: number };

/** Score an attempt: one point per correct answer. */
export function scoreQuiz(quiz: QuizQuestion[], answers: number[]): number {
  return quiz.reduce((n, x, i) => n + (answers[i] === x.answer ? 1 : 0), 0);
}

export type QuizCell = { best: number; total: number; last: number; attempts: number; lastAt: Date };

/** A student's best and last score on one quiz, from their attempts (oldest first). */
function cellOf(attempts: { score: number; total: number; createdAt: Date }[]): QuizCell | null {
  if (attempts.length === 0) return null;
  const last = attempts[attempts.length - 1];
  const best = attempts.reduce((a, b) => (b.score / (b.total || 1) > a.score / (a.total || 1) ? b : a));
  return { best: best.score, total: best.total, last: last.score, attempts: attempts.length, lastAt: last.createdAt };
}

/**
 * The quiz results of a class: the topics with a quiz (of one module, or of the
 * whole course), every student with their best score per quiz, ranked by the
 * total of best scores, then more quizzes taken, then fewer attempts, then name.
 * A student who has taken no quiz is listed last, unranked.
 */
export async function classQuizBoard(classId: number, courseId: number, moduleId: number | null) {
  const [lessons, mods, roster] = await Promise.all([
    db
      .select({ id: courseLessons.id, title: courseLessons.title, moduleId: courseLessons.moduleId, quiz: courseLessons.quiz })
      .from(courseLessons)
      .where(moduleId ? and(eq(courseLessons.courseId, courseId), eq(courseLessons.moduleId, moduleId)) : eq(courseLessons.courseId, courseId))
      .orderBy(asc(courseLessons.sortOrder), asc(courseLessons.id)),
    db.select({ id: courseModules.id }).from(courseModules).where(eq(courseModules.courseId, courseId)).orderBy(asc(courseModules.sortOrder), asc(courseModules.id)),
    classRoster(classId),
  ]);
  const moduleNo = new Map(mods.map((m, i) => [m.id, i + 1]));
  const several = new Set(lessons.map((l) => l.moduleId)).size > 1;
  // "T2" = the second topic of its module; "M1 T2" when the board covers several modules.
  const quizzes = lessons
    .map((l) => ({ ...l, topicNo: lessons.filter((x) => x.moduleId === l.moduleId).indexOf(l) + 1 }))
    .filter((l) => l.quiz.length > 0)
    .map((l) => ({
      id: l.id,
      title: l.title,
      questions: l.quiz.length,
      label: `${several && l.moduleId ? `M${moduleNo.get(l.moduleId)} ` : ""}T${l.topicNo}`,
    }));
  const students = roster.filter((r) => r.role === "student" && r.status !== "withdrawn");
  const attempts = quizzes.length
    ? await db
        .select()
        .from(quizAttempts)
        .where(and(eq(quizAttempts.classId, classId), inArray(quizAttempts.lessonId, quizzes.map((q) => q.id))))
        .orderBy(asc(quizAttempts.createdAt), asc(quizAttempts.id))
    : [];
  const rows = students.map((s) => {
    const cells: Record<number, QuizCell> = {};
    for (const q of quizzes) {
      const c = cellOf(attempts.filter((a) => a.userId === s.userId && a.lessonId === q.id));
      if (c) cells[q.id] = c;
    }
    const taken = Object.values(cells);
    return {
      userId: s.userId,
      name: s.name,
      cells,
      score: taken.reduce((n, c) => n + c.best, 0),
      taken: taken.length,
      attempts: taken.reduce((n, c) => n + c.attempts, 0),
    };
  });
  rows.sort((a, b) => b.score - a.score || b.taken - a.taken || a.attempts - b.attempts || a.name.localeCompare(b.name));
  let rank = 0;
  const ranked = rows.map((r, i) => {
    if (r.taken === 0) return { ...r, rank: null as number | null };
    const prev = rows[i - 1];
    if (!prev || prev.score !== r.score || prev.taken !== r.taken) rank = i + 1;
    return { ...r, rank: rank as number | null };
  });
  const maxTotal = quizzes.reduce((n, q) => n + q.questions, 0);
  return { quizzes, rows: ranked, maxTotal, taken: rows.filter((r) => r.taken > 0).length };
}

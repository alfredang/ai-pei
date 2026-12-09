import Link from "next/link";
import { notFound } from "next/navigation";
import { canTeach, getClassForUser, plural, requirePortalUser } from "@/lib/lms";
import { classProgress } from "@/lib/progress";
import { classQuizBoard } from "@/lib/quiz";

export const metadata = { title: "Quiz leaderboard" };

/**
 * The class's quiz leaderboard for the teacher to show on screen, as on ai-mms
 * and ai-lms-tms: one bar per student, by the total of best quiz scores.
 */
export default async function LeaderboardPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ module?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const classId = Number(id);
  const user = await requirePortalUser(`/lms/classes/${id}/leaderboard`);
  const ctx = await getClassForUser(classId, user);
  if (!ctx || !canTeach(ctx.view)) notFound();
  const { cls, course } = ctx;
  // The module shown on the class page: the class's own module, or `?module=N`.
  const progress = await classProgress(classId, course.id, null);
  const mods = progress.modules.filter((m) => m.id !== 0);
  const mod = (progress.ownModuleId ? mods[0] : mods.find((m) => m.no === Number(sp.module))) ?? null;
  const board = await classQuizBoard(classId, course.id, mod?.id ?? null);
  const pct = (score: number) => (board.maxTotal ? Math.round((score / board.maxTotal) * 100) : 0);
  const back = `/lms/classes/${classId}?tab=overview${mod && !progress.ownModuleId ? `&module=${mod.no}` : ""}#quiz-results`;

  return (
    <div className="grid gap-5">
      <nav className="text-sm text-(--color-muted)" aria-label="Breadcrumb">
        <Link href={back} className="hover:text-(--color-cyan)">‹ Back to the class</Link>
      </nav>
      <header className="text-center grid gap-1">
        <p className="portal-kicker">Quiz leaderboard</p>
        <h1 className="page-title leading-tight">{mod ? mod.title : (cls.title ?? course.title)}</h1>
        <p className="text-(--color-muted)">
          <span className="font-mono">{cls.runCode}</span> · {plural(board.quizzes.length, "quiz", "quizzes")} · {board.taken} of {plural(board.rows.length, "student")} {board.taken === 1 ? "has" : "have"} taken a quiz
        </p>
      </header>
      {board.quizzes.length === 0 || board.rows.length === 0 ? (
        <p className="portal-panel p-5 text-center text-(--color-muted)">
          {board.quizzes.length === 0 ? "No topic quizzes yet." : "No students in this class yet."}
        </p>
      ) : (
        <ol className="portal-panel p-5 grid gap-3">
          {board.rows.map((r) => (
            <li key={r.userId} className="grid grid-cols-[3rem_minmax(8rem,16rem)_1fr_4rem] items-center gap-3">
              <span className="text-center font-display text-xl font-bold">{r.rank ?? "–"}</span>
              <span className="font-semibold truncate">{r.name}</span>
              <span className="progress-track" role="img" aria-label={`${pct(r.score)}%`}>
                <span style={{ width: `${pct(r.score)}%` }} />
              </span>
              <span className="text-right font-display text-lg font-bold" title={`${r.score}/${board.maxTotal} points · ${plural(r.attempts, "attempt")}`}>
                {r.rank ? `${pct(r.score)}%` : "–"}
              </span>
            </li>
          ))}
        </ol>
      )}
      <p className="text-center">
        <Link href={`/lms/classes/${classId}/leaderboard${mod && !progress.ownModuleId ? `?module=${mod.no}` : ""}`} className="portal-btn-ghost">Refresh</Link>
      </p>
    </div>
  );
}

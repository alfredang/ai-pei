import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, asc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { courseLessons, courseMaterials, courseModules, courses, exams } from "@/db/schema";
import { alignCourseWithProposal, proposalDiff } from "@/lib/course-content";
import { requireStaff } from "@/lib/admin-role";
import { SavedToast } from "@/app/admin/_components/SavedToast";
import { plural } from "@/lib/lms";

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

/** Developer view: everything a class sees for this course (lessons, materials). */
export default async function CourseLmsPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ err?: string }>;
}) {
  await requireStaff(["developer", "admin"]);
  const { slug } = await params;
  const sp = await searchParams;
  const [course] = await db.select().from(courses).where(eq(courses.slug, slug)).limit(1);
  if (!course) notFound();
  const courseId = course.id;
  const self = `/admin/courses/${slug}/lms`;

  const [lessons, modules, diff, materials, [{ examCount }]] = await Promise.all([
    db.select().from(courseLessons).where(eq(courseLessons.courseId, courseId)).orderBy(asc(courseLessons.sortOrder), asc(courseLessons.id)),
    db.select().from(courseModules).where(eq(courseModules.courseId, courseId)).orderBy(asc(courseModules.sortOrder), asc(courseModules.id)),
    proposalDiff(courseId, slug),
    db.select().from(courseMaterials).where(eq(courseMaterials.courseId, courseId)).orderBy(asc(courseMaterials.sortOrder), asc(courseMaterials.id)),
    db.select({ examCount: sql<number>`count(*)::int` }).from(exams).where(eq(exams.courseId, courseId)),
  ]);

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
    redirect(`${self}?saved=1`);
  }

  async function deleteLesson(formData: FormData) {
    "use server";
    await requireStaff(["developer", "admin"]);
    await db.delete(courseLessons).where(and(eq(courseLessons.id, Number(formData.get("id"))), eq(courseLessons.courseId, courseId)));
    revalidatePath(self);
    redirect(`${self}?saved=1`);
  }

  async function moveLesson(formData: FormData) {
    "use server";
    await requireStaff(["developer", "admin"]);
    const id = Number(formData.get("id"));
    const dir = formData.get("dir") === "up" ? -1 : 1;
    const list = await db.select().from(courseLessons).where(eq(courseLessons.courseId, courseId)).orderBy(asc(courseLessons.sortOrder), asc(courseLessons.id));
    const i = list.findIndex((l) => l.id === id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    for (let k = 0; k < list.length; k++) {
      await db.update(courseLessons).set({ sortOrder: k + 1 }).where(eq(courseLessons.id, list[k].id));
    }
    revalidatePath(self);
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
    if (!url) redirect(`${self}?err=url`);
    const audience = formData.get("audience") === "teacher" ? "teacher" : "all";
    // A module of this course, or none (the whole course).
    const moduleId = Number(formData.get("moduleId")) || null;
    const [mod] = moduleId
      ? await db.select({ id: courseModules.id }).from(courseModules).where(and(eq(courseModules.id, moduleId), eq(courseModules.courseId, courseId))).limit(1)
      : [];
    await db.insert(courseMaterials).values({ courseId, title, url, audience, moduleId: mod?.id ?? null, sortOrder: await nextSort(courseMaterials, courseId) });
    revalidatePath(self);
    redirect(`${self}?saved=1`);
  }

  async function deleteMaterial(formData: FormData) {
    "use server";
    await requireStaff(["developer", "admin"]);
    await db.delete(courseMaterials).where(and(eq(courseMaterials.id, Number(formData.get("id"))), eq(courseMaterials.courseId, courseId)));
    revalidatePath(self);
    redirect(`${self}?saved=1`);
  }

  return (
    <div className="grid gap-5">
      <SavedToast />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <Link href="/admin/courses" className="text-sm text-(--color-muted) hover:text-(--color-cyan)">← Courses</Link>
          <h1 className="text-3xl font-bold truncate">{course.title}</h1>
          <p className="mt-1 text-sm text-(--color-muted)">
            Lessons and materials every class of this course sees on its class page. {plural(lessons.length, "lesson")} · {plural(materials.length, "material")} ·{" "}
            <Link href={`/admin/exams?course=${courseId}`} className="underline hover:text-(--color-cyan)">{plural(examCount, "exam")}</Link>
          </p>
        </div>
        <Link href={`/admin/courses/${slug}/edit`} className="admin-btn-ghost">Course details</Link>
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

      <div className="grid gap-5 xl:grid-cols-[1fr_28rem] items-start">
        <section className="grid gap-3">
          <h2 className="font-display text-xl font-semibold">Lessons</h2>
          {[...modules.map((m) => ({ id: m.id as number | null, title: m.title })), { id: null, title: modules.length ? "Not in a module" : "" }].map((g) => {
            const inGroup = lessons.filter((l) => (g.id === null ? !modules.some((m) => m.id === l.moduleId) : l.moduleId === g.id));
            if (inGroup.length === 0) return null;
            return (
              <div key={g.id ?? "none"} className="grid gap-2">
                {g.title && <h3 className="font-semibold text-(--color-muted)">{g.title} · {plural(inGroup.length, "lesson")}</h3>}
                {inGroup.map((l) => {
                  const i = lessons.indexOf(l);
                  return (
            <details key={l.id} className="glass">
              <summary className="cursor-pointer p-4 flex items-center gap-3">
                <span className="font-mono text-(--color-cyan)">{String(i + 1).padStart(2, "0")}</span>
                <span className="font-semibold flex-1 truncate">{l.title}</span>
                {l.durationMinutes ? <span className="text-sm text-(--color-muted)">{l.durationMinutes} min</span> : null}
              </summary>
              <div className="px-4 pb-4">
                <form action={moveLesson} className="flex gap-2 mb-3">
                  <input type="hidden" name="id" value={l.id} />
                  <button name="dir" value="up" disabled={i === 0} className="admin-btn-ghost">↑ Move up</button>
                  <button name="dir" value="down" disabled={i === lessons.length - 1} className="admin-btn-ghost">↓ Move down</button>
                </form>
                <LessonForm action={saveLesson} lesson={l} modules={modules} />
                <form action={deleteLesson} className="mt-2 flex justify-end">
                  <input type="hidden" name="id" value={l.id} />
                  <button className="admin-btn-danger">Delete lesson</button>
                </form>
              </div>
            </details>
                  );
                })}
              </div>
            );
          })}
          {lessons.length === 0 && <p className="glass p-5 text-(--color-muted)">No lessons yet.</p>}
          <div className="glass p-4">
            <div className="font-semibold mb-2">New lesson</div>
            <LessonForm action={saveLesson} modules={modules} />
          </div>
        </section>

        <section className="grid gap-3">
          <h2 className="font-display text-xl font-semibold">Materials</h2>
          <div className="glass rounded-xl overflow-x-auto">
            <table className="admin-table">
              <thead><tr><th>Material</th><th>Module</th><th>Who sees it</th><th className="text-right">Actions</th></tr></thead>
              <tbody>
                {materials.map((m) => (
                  <tr key={m.id}>
                    <td className="max-w-[12rem] truncate">
                      <a href={m.url} target="_blank" rel="noopener noreferrer" className="font-semibold hover:text-(--color-cyan)">{m.title}</a>
                    </td>
                    <td className="max-w-[10rem] truncate">{modules.find((x) => x.id === m.moduleId)?.title ?? "Whole course"}</td>
                    <td>{m.audience === "teacher" ? "Teachers only" : "Everyone"}</td>
                    <td className="text-right">
                      <form action={deleteMaterial}>
                        <input type="hidden" name="id" value={m.id} />
                        <button className="admin-btn-danger">Delete</button>
                      </form>
                    </td>
                  </tr>
                ))}
                {materials.length === 0 && <tr><td colSpan={4} className="text-(--color-muted)">No materials yet.</td></tr>}
              </tbody>
            </table>
          </div>
          <form action={saveMaterial} className="glass p-4 grid gap-3">
            <div className="font-semibold">Add material</div>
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
                <select id="m-mod" name="moduleId" defaultValue="" className="admin-input">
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
            <button className="admin-btn">Add material</button>
          </form>
        </section>
      </div>
    </div>
  );
}

function LessonForm({ action, lesson, modules }: { action: (f: FormData) => Promise<void>; lesson?: typeof courseLessons.$inferSelect; modules: { id: number; title: string }[] }) {
  const k = lesson ? `l${lesson.id}` : "lnew";
  return (
    <form action={action} className="grid gap-3 md:grid-cols-[1fr_8rem]">
      {lesson && <input type="hidden" name="id" value={lesson.id} />}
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
          <select id={`${k}-mod`} name="moduleId" defaultValue={lesson?.moduleId ?? ""} className="admin-input">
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
        <button className="admin-btn">{lesson ? "Save lesson" : "Add lesson"}</button>
      </div>
    </form>
  );
}

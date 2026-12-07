import Link from "next/link";
import { revalidatePath } from "next/cache";
import { and, asc, eq, ilike, inArray, or } from "drizzle-orm";
import { db } from "@/db";
import { courseFavourites, courses } from "@/db/schema";
import { requirePortalUser } from "@/lib/lms";

export const metadata = { title: "Browse Courses" };

export default async function BrowseCoursesPage({ searchParams }: { searchParams: Promise<{ q?: string; fav?: string }> }) {
  const user = await requirePortalUser("/lms/courses");
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 100);
  const favOnly = sp.fav === "1";

  const favRows = await db.select({ courseId: courseFavourites.courseId }).from(courseFavourites).where(eq(courseFavourites.userId, user.id));
  const favs = new Set(favRows.map((r) => r.courseId));

  const filters = [eq(courses.status, "published")];
  if (q) filters.push(or(ilike(courses.title, `%${q}%`), ilike(courses.summary, `%${q}%`), ilike(courses.courseCode, `%${q}%`))!);
  if (favOnly) filters.push(favs.size ? inArray(courses.id, [...favs]) : eq(courses.id, -1));
  const list = await db
    .select({ id: courses.id, slug: courses.slug, title: courses.title, summary: courses.summary, courseCode: courses.courseCode, priceInclGst: courses.priceInclGst })
    .from(courses)
    .where(and(...filters))
    .orderBy(asc(courses.sortOrder), asc(courses.title));

  async function toggleFavourite(formData: FormData) {
    "use server";
    const me = await requirePortalUser("/lms/courses");
    const courseId = Number(formData.get("courseId"));
    if (!Number.isInteger(courseId)) return;
    if (formData.get("on") === "1") {
      const [c] = await db.select({ id: courses.id }).from(courses).where(and(eq(courses.id, courseId), eq(courses.status, "published"))).limit(1);
      if (c) await db.insert(courseFavourites).values({ userId: me.id, courseId }).onConflictDoNothing();
    } else {
      await db.delete(courseFavourites).where(and(eq(courseFavourites.userId, me.id), eq(courseFavourites.courseId, courseId)));
    }
    revalidatePath("/lms/courses");
  }

  return (
    <div className="grid gap-4">
      <div>
        <h1 className="font-display text-[clamp(1.4rem,2.3vw,1.9rem)] font-bold">Browse Courses</h1>
        <p className="text-(--color-muted)">Advanced Certificate programmes, taught live online. Save the ones you are interested in.</p>
      </div>
      <form className="portal-panel p-4 flex flex-wrap items-end gap-3" role="search">
        <div className="flex-1 min-w-[14rem]">
          <label htmlFor="q" className="portal-label">Search courses</label>
          <input id="q" name="q" defaultValue={q} placeholder="AI, cybersecurity, blockchain…" className="portal-input" />
        </div>
        <label className="inline-flex items-center gap-2 min-h-[40px]">
          <input type="checkbox" name="fav" value="1" defaultChecked={favOnly} className="w-4 h-4 accent-[#047857]" />
          Saved only
        </label>
        <button className="portal-btn-sm">Search</button>
        {(q || favOnly) && <Link href="/lms/courses" className="portal-btn-ghost">Clear</Link>}
      </form>

      {list.length === 0 ? (
        <p className="portal-panel p-5 text-(--color-muted)">{favOnly ? "You have not saved any courses yet." : "No courses match your search."}</p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((c) => {
            const saved = favs.has(c.id);
            return (
              <li key={c.id} className="portal-panel p-5 flex flex-col gap-3">
                <div className="flex items-start justify-between gap-3">
                  <h2 className="font-display font-semibold leading-snug">{c.title}</h2>
                  <form action={toggleFavourite}>
                    <input type="hidden" name="courseId" value={c.id} />
                    <input type="hidden" name="on" value={saved ? "0" : "1"} />
                    <button
                      className={`text-xl leading-none min-w-[36px] min-h-[36px] ${saved ? "text-(--color-cyan)" : "text-(--color-muted) hover:text-(--color-cyan)"}`}
                      aria-pressed={saved}
                      aria-label={saved ? `Remove ${c.title} from saved courses` : `Save ${c.title}`}
                      title={saved ? "Saved" : "Save"}
                    >
                      {saved ? "★" : "☆"}
                    </button>
                  </form>
                </div>
                {c.courseCode && <div className="text-xs font-mono text-(--color-muted)">{c.courseCode}</div>}
                {c.summary && <p className="text-sm text-(--color-muted) line-clamp-3">{c.summary}</p>}
                <div className="mt-auto flex items-center justify-between gap-2 pt-2">
                  <span className="text-sm font-semibold">{c.priceInclGst ? `${c.priceInclGst} (incl. GST)` : ""}</span>
                  <Link href={`/courses/${c.slug}`} className="portal-btn-ghost">View course</Link>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

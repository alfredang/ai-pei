import { notFound } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/admin-role";
import { db } from "@/db";
import { courses, courseModules } from "@/db/schema";
import { asc, eq, inArray } from "drizzle-orm";
import {
  CourseEditorForm,
  type CourseFormData,
} from "@/components/admin/CourseEditorForm";
import { CourseBackButton } from "@/components/admin/CourseBackButton";
import { slugify, freeCourseSlug } from "@/lib/course-slug";
import { htmlPath } from "@/lib/html-url";
import { COURSE_KEYWORD_SEO } from "@/lib/keyword-seo";
import { moduleSummaries } from "@/lib/course-module-summaries";
import { ModuleCards } from "@/components/admin/ModuleCards";
import { plural } from "@/lib/lms";

export default async function EditCourse({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  await requireStaff(["developer", "admin"]);
  const { slug: routeSlug } = await params;

  const [c] = await db
    .select()
    .from(courses)
    .where(eq(courses.slug, decodeURIComponent(routeSlug)))
    .limit(1);
  if (!c) notFound();

  const mods = await db
    .select()
    .from(courseModules)
    .where(eq(courseModules.courseId, c.id))
    .orderBy(asc(courseModules.sortOrder));

  const moduleTiles = await moduleSummaries(c.id);

  const initial: CourseFormData = {
    id: c.id,
    title: c.title,
    slug: c.slug,
    courseCode: c.courseCode ?? "",
    gobusinessApplicationRef: c.gobusinessApplicationRef ?? "",
    status: c.status,
    summary: c.summary ?? "",
    certificate: c.certificate ?? "",
    overview: c.overview ?? "",
    outcomes: c.outcomes ?? "",
    whoShouldEnroll: c.whoShouldEnroll ?? "",
    assessment: c.assessment ?? "",
    priceExclGst: c.priceExclGst ?? "",
    priceInclGst: c.priceInclGst ?? "",
    fundingTags: c.fundingTags ?? [],
    brochureUrl: c.brochureUrl ?? "",
    heroImage: c.heroImage ?? "",
    seoTitle: c.seoTitle ?? "",
    seoDescription: c.seoDescription ?? "",
    metaTitle: c.metaTitle ?? "",
    metaDescription: c.metaDescription ?? "",
    metaKeywords: c.metaKeywords ?? "",
    modules: mods.map((m) => ({
      id: m.id,
      title: m.title,
      kind: m.kind ?? "",
      details: m.details ?? "",
      sessions: m.sessions ?? "",
      duration: m.duration ?? "",
      registrationLink: m.registrationLink ?? "",
    })),
  };

  // What the public page uses when the SEO meta fields are left empty.
  const kw = COURSE_KEYWORD_SEO[c.slug];
  const liveSeo = {
    title: kw?.title || c.seoTitle || `${c.title} in Singapore`,
    description: kw?.description || c.seoDescription || c.summary || "",
    keywords: kw?.keywords ?? "",
  };

  async function save(data: CourseFormData): Promise<{ slug: string; moduleIds: number[] }> {
    "use server";
    await requireStaff(["developer", "admin"]);
    const base = slugify(data.slug || data.title) || "course";
    const slug = await freeCourseSlug(base, data.id);
    const wasPublished = c.status === "published";
    const oldSlug = c.slug;

    await db
      .update(courses)
      .set({
        title: data.title,
        slug,
        courseCode: data.courseCode || null,
        gobusinessApplicationRef: data.gobusinessApplicationRef.trim().slice(0, 64) || null,
        status: data.status,
        summary: data.summary || null,
        certificate: data.certificate || null,
        overview: data.overview || null,
        outcomes: data.outcomes || null,
        whoShouldEnroll: data.whoShouldEnroll || null,
        assessment: data.assessment || null,
        priceExclGst: data.priceExclGst || null,
        priceInclGst: data.priceInclGst || null,
        fundingTags: Array.isArray(data.fundingTags) ? data.fundingTags : [],
        brochureUrl: data.brochureUrl || null,
        heroImage: data.heroImage || null,
        seoTitle: data.seoTitle || null,
        seoDescription: data.seoDescription || null,
        metaTitle: data.metaTitle.trim().slice(0, 255) || null,
        metaDescription: data.metaDescription.trim() || null,
        metaKeywords: data.metaKeywords.trim() || null,
        updatedAt: new Date(),
      })
      .where(eq(courses.id, data.id));

    // Modules are updated in place by id: lessons, materials, exams, classes and
    // certificates point at a module's id, so a kept module must keep it. Only a
    // module removed in the form is deleted. Blank rows are skipped.
    const kept = (data.modules ?? []).filter((m) => m.title.trim() || m.details.trim());
    const moduleIds: number[] = [];
    await db.transaction(async (tx) => {
      const stored = await tx
        .select({ id: courseModules.id })
        .from(courseModules)
        .where(eq(courseModules.courseId, data.id));
      const storedIds = new Set(stored.map((m) => m.id));
      const seen = new Set<number>();
      for (const [idx, m] of kept.entries()) {
        const values = {
          title: m.title.trim() || `Module ${idx + 1}`,
          kind: m.kind || null,
          details: m.details || null,
          sessions: m.sessions || null,
          duration: m.duration || null,
          registrationLink: m.registrationLink || null,
          sortOrder: idx,
        };
        if (m.id && storedIds.has(m.id) && !seen.has(m.id)) {
          seen.add(m.id);
          await tx.update(courseModules).set(values).where(eq(courseModules.id, m.id));
          moduleIds.push(m.id);
        } else {
          const [row] = await tx.insert(courseModules).values({ courseId: data.id, ...values }).returning({ id: courseModules.id });
          moduleIds.push(row.id);
        }
      }
      const removed = stored.map((m) => m.id).filter((id) => !seen.has(id));
      if (removed.length > 0) {
        await tx.delete(courseModules).where(inArray(courseModules.id, removed));
      }
    });

    revalidatePath("/admin/courses");
    revalidatePath(`/admin/courses/${slug}/edit`);
    revalidatePath("/courses");
    revalidatePath(`/courses/${slug}`);
    if (oldSlug !== slug) revalidatePath(`/courses/${oldSlug}`);
    if (wasPublished || data.status === "published") {
      revalidatePath("/sitemap.xml");
    }
    return { slug, moduleIds };
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <CourseBackButton />
          <h1 className="text-2xl font-bold">Edit Course</h1>
        </div>
        {c.status === "published" && (
          <a
            href={htmlPath(`/courses/${c.slug}`)}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs px-3 py-1.5 rounded border border-white/10 hover:bg-white/10"
          >
            View live ↗
          </a>
        )}
      </div>
      <section className="portal-panel p-5 mb-6 grid gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-bold">
            Modules <span className="ml-1 font-extrabold text-(--color-cyan)">{moduleTiles.length}</span>
          </h2>
          <a href="#modules" className="text-sm font-semibold text-(--color-muted) hover:text-(--color-cyan)">
            Edit module titles, sessions and details ↓
          </a>
        </div>
        {moduleTiles.length > 0 ? (
          <>
            <p className="text-sm text-(--color-muted)">
              This course runs as {plural(moduleTiles.length, "module")}. Open one to build its lessons, materials and exams.
            </p>
            <ModuleCards slug={c.slug} modules={moduleTiles} />
          </>
        ) : (
          <p className="text-sm text-(--color-muted)">No modules yet. Add them in the Modules section below.</p>
        )}
      </section>
      <CourseEditorForm initial={initial} save={save} liveSeo={liveSeo} />
    </div>
  );
}

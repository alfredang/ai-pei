import Link from "next/link";
import { db } from "@/db";
import { posts, postTags, categories, tags } from "@/db/schema";
import { and, asc, desc, eq, gte, ilike, inArray, lte, or, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { PostsBulkTable } from "@/components/admin/PostsBulkTable";
import { PostsFilterBar } from "@/components/admin/PostsFilterBar";
import { getAdminSession, requireStaff } from "@/lib/admin-role";
import { blogWorkflow } from "@/db/staff-schema";
import { STATE_LABEL, submitForReview, withdraw, type WorkflowState } from "@/lib/blog-pipeline";

const BLOG_STAFF = ["admin", "marketing"] as const;

type Search = {
  q?: string;
  status?: string;
  category?: string;
  sort?: string;
  from?: string;
  to?: string;
  page?: string;
};

const PAGE_SIZE = 20;

const SORTS = {
  created_desc: { col: posts.createdAt, dir: "desc" as const, label: "Newest first" },
  created_asc: { col: posts.createdAt, dir: "asc" as const, label: "Oldest first" },
  updated_desc: { col: posts.updatedAt, dir: "desc" as const, label: "Recently updated" },
  updated_asc: { col: posts.updatedAt, dir: "asc" as const, label: "Least recently updated" },
};

export default async function PostsList({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  await requireStaff(["admin", "marketing"]);
  const sp = await searchParams;
  const q = (sp.q ?? "").trim();
  const status = sp.status ?? "";
  const categorySlug = sp.category ?? "";
  const sortKey = (sp.sort && sp.sort in SORTS ? sp.sort : "created_desc") as keyof typeof SORTS;
  const from = sp.from ?? "";
  const to = sp.to ?? "";
  const page = Math.max(1, parseInt(sp.page ?? "1", 10) || 1);

  // Resolve category filter to id (if any).
  const allCats = await db.select().from(categories).orderBy(asc(categories.name));
  const cat = categorySlug ? allCats.find((c) => c.slug === categorySlug) : null;

  const filters = [] as any[];
  if (q) {
    filters.push(or(ilike(posts.title, `%${q}%`), ilike(posts.slug, `%${q}%`)));
  }
  if (status === "draft" || status === "published" || status === "archived") {
    filters.push(eq(posts.status, status));
  }
  if (cat) {
    filters.push(eq(posts.categoryId, cat.id));
  }
  if (from) {
    const d = new Date(from);
    if (!isNaN(d.getTime())) filters.push(gte(posts.createdAt, d));
  }
  if (to) {
    // Inclusive end-of-day.
    const d = new Date(to);
    if (!isNaN(d.getTime())) {
      d.setHours(23, 59, 59, 999);
      filters.push(lte(posts.createdAt, d));
    }
  }
  const where = filters.length ? and(...filters) : undefined;

  const [{ count }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(posts)
    .where(where);
  const totalPages = Math.max(1, Math.ceil(count / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);

  const sortDef = SORTS[sortKey];
  const orderClause = sortDef.dir === "desc" ? desc(sortDef.col) : asc(sortDef.col);

  const list = await db
    .select()
    .from(posts)
    .where(where)
    .orderBy(orderClause)
    .limit(PAGE_SIZE)
    .offset((currentPage - 1) * PAGE_SIZE);

  // Fetch tags + categories for the visible rows in one query each.
  const visibleIds = list.map((p) => p.id);
  const catById = new Map(allCats.map((c) => [c.id, c]));

  const tagRows = visibleIds.length
    ? await db
        .select({
          postId: postTags.postId,
          tagId: tags.id,
          name: tags.name,
          slug: tags.slug,
        })
        .from(postTags)
        .innerJoin(tags, eq(tags.id, postTags.tagId))
        .where(inArray(postTags.postId, visibleIds))
    : [];
  const pipelineRows = visibleIds.length
    ? await db
        .select({ postId: blogWorkflow.postId, state: blogWorkflow.state })
        .from(blogWorkflow)
        .where(inArray(blogWorkflow.postId, visibleIds))
    : [];
  const pipelineById = new Map(pipelineRows.map((r) => [r.postId, STATE_LABEL[r.state as WorkflowState] ?? r.state]));
  const tagsByPostId = new Map<number, { name: string; slug: string }[]>();
  for (const t of tagRows) {
    const arr = tagsByPostId.get(t.postId) ?? [];
    arr.push({ name: t.name, slug: t.slug });
    tagsByPostId.set(t.postId, arr);
  }

  async function createPost() {
    "use server";
    await requireStaff(BLOG_STAFF);
    const s = await getAdminSession();
    const aId = s?.id ? Number(s.id) : null;
    const [p] = await db
      .insert(posts)
      .values({
        slug: `untitled-${Date.now()}`,
        title: "Untitled post",
        content: { type: "doc", content: [{ type: "paragraph" }] },
        status: "draft",
        authorId: aId && !Number.isNaN(aId) ? aId : null,
      })
      .returning();
    revalidatePath("/admin/posts");
    redirect(`/admin/posts/${p.id}/edit`);
  }

  async function deleteMany(ids: number[]) {
    "use server";
    await requireStaff(BLOG_STAFF);
    if (!Array.isArray(ids) || ids.length === 0) return;
    await db.delete(postTags).where(inArray(postTags.postId, ids));
    await db.delete(posts).where(inArray(posts.id, ids));
    revalidatePath("/admin/posts");
    revalidatePath("/blog");
    revalidatePath("/");
    revalidatePath("/sitemap.xml");
  }

  async function setFeatured(id: number, featured: boolean) {
    "use server";
    await requireStaff(BLOG_STAFF);
    if (!id) return;
    await db.update(posts).set({ featured }).where(eq(posts.id, id));
    revalidatePath("/admin/posts");
    revalidatePath("/");
    revalidatePath("/blog");
  }

  // Bulk status change, as on the storefront's blog grid. "review" sends the
  // posts to the Blog Pipeline; publishing or drafting takes them out of it.
  async function setStatusMany(ids: number[], next: "published" | "draft" | "review") {
    "use server";
    const s = await requireStaff(BLOG_STAFF);
    const clean = (Array.isArray(ids) ? ids : []).map(Number).filter((n) => Number.isInteger(n) && n > 0);
    if (clean.length === 0) return;
    if (next === "review") {
      for (const id of clean) {
        const [row] = await db.select({ status: posts.status }).from(posts).where(eq(posts.id, id)).limit(1);
        if (row && row.status !== "published") await submitForReview(id, { submittedBy: s.email });
      }
    } else {
      const now = new Date();
      await db
        .update(posts)
        .set({ status: next, updatedAt: now, ...(next === "published" ? { publishedAt: sql`coalesce(${posts.publishedAt}, ${now})` } : {}) })
        .where(inArray(posts.id, clean));
      for (const id of clean) await withdraw(id);
    }
    revalidatePath("/admin/posts");
    revalidatePath("/blog");
    revalidatePath("/");
    revalidatePath("/sitemap.xml");
  }

  const buildHref = (overrides: Partial<Search>) => {
    const params = new URLSearchParams();
    const merged: Search = { q, status, category: categorySlug, sort: sortKey, from, to, ...overrides };
    if (merged.q) params.set("q", merged.q);
    if (merged.status) params.set("status", merged.status);
    if (merged.category) params.set("category", merged.category);
    if (merged.sort && merged.sort !== "created_desc") params.set("sort", merged.sort);
    if (merged.from) params.set("from", merged.from);
    if (merged.to) params.set("to", merged.to);
    if (merged.page && merged.page !== "1") params.set("page", merged.page);
    const qs = params.toString();
    return qs ? `/admin/posts?${qs}` : "/admin/posts";
  };

  const hasAnyFilter = !!(q || status || categorySlug || from || to || sortKey !== "created_desc");

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h1 className="page-title">Posts</h1>
        <form action={createPost}>
          <button className="px-4 py-2 rounded bg-neon-blue/30 border border-neon-blue/50 hover:bg-neon-blue/40 text-sm font-medium">
            + New Post
          </button>
        </form>
      </div>

      <PostsFilterBar
        q={q}
        status={status}
        categorySlug={categorySlug}
        sortKey={sortKey}
        from={from}
        to={to}
        count={count}
        categories={allCats.map((c) => ({ id: c.id, slug: c.slug, name: c.name }))}
        sorts={Object.entries(SORTS).map(([k, v]) => ({ key: k, label: v.label }))}
        hasAnyFilter={hasAnyFilter}
      />

      <PostsBulkTable
        rows={list.map((p) => ({
          id: p.id,
          title: p.title,
          slug: p.slug,
          status: p.status,
          createdAt: p.createdAt.toISOString(),
          updatedAt: p.updatedAt.toISOString(),
          category: p.categoryId ? catById.get(p.categoryId)?.name ?? null : null,
          tags: tagsByPostId.get(p.id) ?? [],
          featured: p.featured,
          pipeline: pipelineById.get(p.id),
        }))}
        deleteMany={deleteMany}
        setFeatured={setFeatured}
        setStatusMany={setStatusMany}
      />

      {totalPages > 1 && (
        <div className="flex items-center justify-between mt-3 text-xs text-(--color-muted)">
          <div>
            Page {currentPage} of {totalPages}
          </div>
          <div className="flex items-center gap-1">
            <PageLink
              href={buildHref({ page: String(Math.max(1, currentPage - 1)) })}
              disabled={currentPage === 1}
            >
              ← Prev
            </PageLink>
            {pageNumbers(currentPage, totalPages).map((n, i) =>
              n === "…" ? (
                <span key={`e${i}`} className="px-2 text-(--color-muted)">
                  …
                </span>
              ) : (
                <Link
                  key={n}
                  href={buildHref({ page: String(n) })}
                  className={`px-2.5 py-1 rounded ${
                    n === currentPage
                      ? "bg-(--color-cyan)/20 text-(--color-cyan) border border-(--color-cyan)/40"
                      : "hover:bg-white/10 border border-white/10"
                  }`}
                >
                  {n}
                </Link>
              ),
            )}
            <PageLink
              href={buildHref({ page: String(Math.min(totalPages, currentPage + 1)) })}
              disabled={currentPage === totalPages}
            >
              Next →
            </PageLink>
          </div>
        </div>
      )}
    </div>
  );
}

function PageLink({
  href,
  disabled,
  children,
}: {
  href: string;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  if (disabled) {
    return (
      <span className="px-2.5 py-1 rounded border border-white/5 text-(--color-muted) cursor-not-allowed">
        {children}
      </span>
    );
  }
  return (
    <Link
      href={href}
      className="px-2.5 py-1 rounded border border-white/10 hover:bg-white/10"
    >
      {children}
    </Link>
  );
}

function pageNumbers(current: number, total: number): (number | "…")[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const out: (number | "…")[] = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  if (start > 2) out.push("…");
  for (let i = start; i <= end; i++) out.push(i);
  if (end < total - 1) out.push("…");
  out.push(total);
  return out;
}

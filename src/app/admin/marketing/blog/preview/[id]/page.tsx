import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { posts } from "@/db/schema";
import { blogWorkflow } from "@/db/staff-schema";
import { requireStaff } from "@/lib/admin-role";
import { STATE_LABEL, formatSgt, type WorkflowState } from "@/lib/blog-pipeline";

export const dynamic = "force-dynamic";

function esc(s: string): string {
  return s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
}

/** A self-contained article document for the sandboxed preview frame. */
function articleDoc(p: { title: string; excerpt: string | null; featuredImage: string | null; contentHtml: string | null }): string {
  return `<!doctype html><html><head><meta charset="utf-8"><base target="_blank">
<style>
body{margin:0;background:#f4fbf7;color:#0f1f17;font:17px/1.7 Inter,system-ui,sans-serif}
main{max-width:760px;margin:0 auto;padding:40px 24px 80px}
h1{font-size:2.1rem;line-height:1.2;margin:0 0 12px}
h2{font-size:1.45rem;margin:2.2em 0 .6em}h3{font-size:1.15rem;margin:1.6em 0 .4em}
.lead{color:#3c5a4b;font-size:1.05rem}
img.hero{width:100%;border-radius:12px;margin:20px 0}
a{color:#047857}table{border-collapse:collapse;width:100%;font-size:.95rem}
td,th{border:1px solid #cfe3d8;padding:8px;text-align:left}th{background:#e3f3ea}
</style></head><body><main>
<h1>${esc(p.title)}</h1>
${p.excerpt ? `<p class="lead">${esc(p.excerpt)}</p>` : ""}
${p.featuredImage ? `<img class="hero" src="${esc(p.featuredImage)}" alt="">` : ""}
${p.contentHtml ?? "<p><em>This post has no body yet.</em></p>"}
</main></body></html>`;
}

export default async function BlogPreviewPage({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff(["admin", "marketing"]);
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const [p] = await db.select().from(posts).where(eq(posts.id, id)).limit(1);
  if (!p) notFound();
  const [wf] = await db.select().from(blogWorkflow).where(eq(blogWorkflow.postId, id)).limit(1);
  const words = (p.contentHtml ?? "").replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <Link href={`/admin/marketing/blog#post-${id}`} className="text-sm text-(--color-cyan) hover:underline">
            ← Blog Pipeline
          </Link>
          <p className="text-xs text-(--color-muted) mt-1">
            {wf ? STATE_LABEL[wf.state as WorkflowState] : p.status}
            {wf?.scheduledFor ? ` · publishes ${formatSgt(wf.scheduledFor)}` : ""} · {words.toLocaleString()} words · /blog/{p.slug}
          </p>
        </div>
        <Link href={`/admin/posts/${id}/edit`} className="px-4 py-2 rounded-lg border border-white/15 text-sm hover:bg-white/5">
          Edit post
        </Link>
      </div>
      {p.seoTitle || p.seoDescription ? (
        <div className="glass p-4 mb-4 text-sm">
          <div className="text-xs text-(--color-muted) mb-1">Search result preview</div>
          <div className="text-(--color-cyan)">{p.seoTitle || p.title}</div>
          <div className="text-(--color-text)">{p.seoDescription}</div>
        </div>
      ) : null}
      {/* No allow-scripts: the article HTML is shown, never run. */}
      <iframe
        title={`Preview of ${p.title}`}
        sandbox="allow-popups allow-popups-to-escape-sandbox"
        srcDoc={articleDoc(p)}
        className="w-full h-[75vh] rounded-xl border border-white/10 bg-white"
      />
    </div>
  );
}

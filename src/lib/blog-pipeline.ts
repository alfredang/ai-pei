/**
 * Blog review pipeline, modelled on the storefront's auto-blog
 * (ai-mms MMD_Blog_Model_Cron_Autoblog):
 *
 *   Topic queue (course + brief) → "Write now" drafts an article with the
 *   Claude Agent SDK → Pending Review (reviewers emailed) → Approve books the
 *   next free Tue/Fri 09:00 SGT slot (or publish now) / Request changes
 *   regenerates the draft with the feedback → publishDue() flips due posts to
 *   published.
 *
 * Nothing runs on a timer: this project keeps background jobs off (see
 * src/instrumentation.ts). publishDue() runs when the Blog Pipeline page
 * loads and from POST /api/cron/blog-publish-due (Bearer SYNC_API_TOKEN),
 * which an external scheduler can call every 10 minutes.
 */
import { and, asc, eq, gte, inArray, lt, lte, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { courseModules, courses, postTags, posts, settings, tags } from "@/db/schema";
import { blogQueue, blogWorkflow } from "@/db/staff-schema";
import { runClaudeWithSystemPrompt } from "@/lib/ai/claude";
import { sendSystemEmail } from "@/lib/email";
import { escalate, resolveEscalation } from "@/lib/escalations";
import { renderAndUploadCover } from "@/lib/post-cover";
import { getR2Config } from "@/lib/r2";
import { slugify } from "@/lib/slugify";
import { htmlToTipTap } from "@/lib/tiptap-from-html";
import { ensureLinksOpenInNewTab } from "@/lib/blog-jobs/link-enforcer";

export type WorkflowState = "pending_review" | "changes_requested" | "scheduled";

export const STATE_LABEL: Record<WorkflowState, string> = {
  pending_review: "Pending review",
  changes_requested: "Changes requested",
  scheduled: "Scheduled",
};

// ─── Publish slots: Tuesday and Friday, 09:00 Singapore time ────────────────

const SGT_OFFSET_MS = 8 * 3600_000; // Singapore has no daylight saving.
const PUBLISH_HOUR_SGT = 9;
const PUBLISH_DAYS = new Set([2, 5]); // Tue, Fri

/** Start (UTC instant) of the Singapore calendar day containing `d`. */
function sgtDayStart(d: Date): Date {
  const local = new Date(d.getTime() + SGT_OFFSET_MS);
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) - SGT_OFFSET_MS);
}

async function slotTaken(slot: Date): Promise<boolean> {
  const dayStart = sgtDayStart(slot);
  const dayEnd = new Date(dayStart.getTime() + 86400_000);
  const [scheduled] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(blogWorkflow)
    .where(and(eq(blogWorkflow.state, "scheduled"), gte(blogWorkflow.scheduledFor, dayStart), lt(blogWorkflow.scheduledFor, dayEnd)));
  if (scheduled.n > 0) return true;
  const [published] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(posts)
    .where(and(eq(posts.status, "published"), gte(posts.publishedAt, dayStart), lt(posts.publishedAt, dayEnd)));
  return published.n > 0;
}

/** The next Tue/Fri 09:00 SGT that has no post published or booked that day. */
export async function nextPublishSlot(now = new Date(), maxDaysAhead = 42): Promise<Date | null> {
  const today = sgtDayStart(now);
  for (let i = 0; i <= maxDaysAhead; i++) {
    const dayStart = new Date(today.getTime() + i * 86400_000);
    const weekday = new Date(dayStart.getTime() + SGT_OFFSET_MS).getUTCDay();
    if (!PUBLISH_DAYS.has(weekday)) continue;
    const slot = new Date(dayStart.getTime() + PUBLISH_HOUR_SGT * 3600_000);
    if (slot <= now) continue;
    if (!(await slotTaken(slot))) return slot;
  }
  return null;
}

export function formatSgt(d: Date | null | undefined): string {
  if (!d) return "—";
  return new Intl.DateTimeFormat("en-SG", {
    timeZone: "Asia/Singapore",
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

// ─── Settings ───────────────────────────────────────────────────────────────

const REVIEWERS_KEY = "blog_pipeline_reviewers";

export async function getReviewers(): Promise<string[]> {
  const [row] = await db.select().from(settings).where(eq(settings.key, REVIEWERS_KEY)).limit(1);
  const raw = typeof row?.value === "string" ? row.value : "";
  return parseEmails(raw);
}

export function parseEmails(raw: string): string[] {
  return Array.from(
    new Set(
      raw
        .split(/[\s,;]+/)
        .map((e) => e.trim().toLowerCase())
        .filter((e) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)),
    ),
  );
}

export async function setReviewers(emails: string[]): Promise<void> {
  const value = emails.join(", ");
  await db
    .insert(settings)
    .values({ key: REVIEWERS_KEY, value })
    .onConflictDoUpdate({ target: settings.key, set: { value, updatedAt: new Date() } });
}

function siteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL || "https://www.tertiaryinfotech.edu.sg").replace(/\/+$/, "");
}

function esc(s: string): string {
  return s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
}

/** Email the reviewers that a post is waiting. Returns a short status for the UI; never throws. */
async function notifyReviewers(postId: number, title: string, isRevision: boolean): Promise<string> {
  const reviewers = await getReviewers();
  if (reviewers.length === 0) {
    await escalate("blog_review_not_sent", `post:${postId}`, `"${title}" is in Pending Review, but no reviewers are set.`, `/admin/marketing/blog#post-${postId}`);
    return "No reviewers set, so nobody was emailed.";
  }
  const link = `${siteUrl()}/admin/marketing/blog#post-${postId}`;
  const subject = `${isRevision ? "Revised blog post" : "Blog post"} for review: ${title}`;
  const html = `<p>A blog post is waiting for your review on the Tertiary Infotech Academy website.</p>
<p><strong>${esc(title)}</strong></p>
<p><a href="${link}">Review it in Marketing → Blog Pipeline</a> to approve it for the next Tuesday or Friday slot, or to request changes.</p>`;
  let sent = 0;
  let lastError = "";
  for (const to of reviewers) {
    try {
      await sendSystemEmail({ to, subject, html });
      sent++;
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    }
  }
  if (sent === reviewers.length) {
    await resolveEscalation("blog_review_not_sent", `post:${postId}`);
    return `Emailed ${sent} reviewer${sent === 1 ? "" : "s"}.`;
  }
  await escalate("blog_review_not_sent", `post:${postId}`, `"${title}": emailed ${sent} of ${reviewers.length} reviewers (${lastError.slice(0, 300)}).`, `/admin/marketing/blog#post-${postId}`);
  return `Emailed ${sent} of ${reviewers.length} reviewers (${lastError.slice(0, 120)}).`;
}

// ─── Workflow transitions ───────────────────────────────────────────────────

export async function submitForReview(
  postId: number,
  opts: { submittedBy?: string; courseId?: number | null; brief?: string | null } = {},
): Promise<string> {
  const [post] = await db.select({ title: posts.title, status: posts.status }).from(posts).where(eq(posts.id, postId)).limit(1);
  if (!post) throw new Error("That post no longer exists.");
  if (post.status === "published") throw new Error("That post is already published.");
  const values = {
    state: "pending_review" as const,
    scheduledFor: null,
    feedback: null,
    decisions: {},
    submittedBy: opts.submittedBy ?? null,
    updatedAt: new Date(),
    ...(opts.courseId !== undefined ? { courseId: opts.courseId } : {}),
    ...(opts.brief !== undefined ? { brief: opts.brief } : {}),
  };
  await db
    .insert(blogWorkflow)
    .values({ postId, ...values })
    .onConflictDoUpdate({ target: blogWorkflow.postId, set: values });
  await db.update(posts).set({ status: "draft", updatedAt: new Date() }).where(eq(posts.id, postId));
  return notifyReviewers(postId, post.title, false);
}

async function recordDecision(postId: number, who: string, decision: "approve" | "changes") {
  const [row] = await db.select().from(blogWorkflow).where(eq(blogWorkflow.postId, postId)).limit(1);
  if (!row) throw new Error("That post is not in the review pipeline.");
  return { row, decisions: { ...(row.decisions ?? {}), [who.toLowerCase()]: decision } };
}

/** Approve: book the next free Tue/Fri slot, or publish at once. */
export async function approve(postId: number, who: string, publishNow: boolean): Promise<string> {
  const { decisions } = await recordDecision(postId, who, "approve");
  if (publishNow) {
    await publishPost(postId, new Date());
    return "Approved and published.";
  }
  const slot = await nextPublishSlot();
  if (!slot) throw new Error("No free Tuesday or Friday slot in the next six weeks. Publish it now instead.");
  await db
    .update(blogWorkflow)
    .set({ state: "scheduled", scheduledFor: slot, decisions, updatedAt: new Date() })
    .where(eq(blogWorkflow.postId, postId));
  return `Approved. It will publish on ${formatSgt(slot)} (Singapore time).`;
}

/** Move a scheduled post to a specific time chosen by staff. */
export async function reschedule(postId: number, when: Date): Promise<string> {
  if (Number.isNaN(when.getTime()) || when <= new Date()) throw new Error("Pick a time in the future.");
  await db
    .update(blogWorkflow)
    .set({ state: "scheduled", scheduledFor: when, updatedAt: new Date() })
    .where(eq(blogWorkflow.postId, postId));
  return `Rescheduled for ${formatSgt(when)}.`;
}

/** Take a post out of the pipeline; it stays a draft. */
export async function withdraw(postId: number): Promise<void> {
  await db.delete(blogWorkflow).where(eq(blogWorkflow.postId, postId));
}

/**
 * Request changes. A post written from a course is rewritten with the
 * feedback and goes back for review; a hand-written post waits for its
 * author to edit and resubmit.
 */
export async function requestChanges(postId: number, who: string, feedback: string): Promise<string> {
  const { row, decisions } = await recordDecision(postId, who, "changes");
  await db
    .update(blogWorkflow)
    .set({ state: "changes_requested", feedback, decisions, scheduledFor: null, updatedAt: new Date() })
    .where(eq(blogWorkflow.postId, postId));
  if (!row.courseId) return "Changes requested. Edit the post, then send it for review again.";
  try {
    await writeCoursePost({ courseId: row.courseId, brief: row.brief, feedback, postId });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return `Changes recorded, but the rewrite failed: ${msg.slice(0, 200)}. Use "Rewrite" to try again.`;
  }
  await db
    .update(blogWorkflow)
    .set({ state: "pending_review", decisions: {}, updatedAt: new Date() })
    .where(eq(blogWorkflow.postId, postId));
  const [p] = await db.select({ title: posts.title }).from(posts).where(eq(posts.id, postId)).limit(1);
  const mail = await notifyReviewers(postId, p?.title ?? "", true);
  return `Rewritten with your feedback and sent back for review. ${mail}`;
}

async function publishPost(postId: number, at: Date): Promise<void> {
  await db
    .update(posts)
    .set({ status: "published", publishedAt: at, updatedAt: new Date() })
    .where(eq(posts.id, postId));
  await db.delete(blogWorkflow).where(eq(blogWorkflow.postId, postId));
}

/**
 * Publish every scheduled post whose slot has arrived, and drop pipeline rows
 * for posts published some other way (e.g. from the editor). Safe to call
 * often. The public blog pages are dynamic, so no cache revalidation is needed.
 */
export async function publishDue(now = new Date()): Promise<{ published: number }> {
  const due = await db
    .select({ postId: blogWorkflow.postId, scheduledFor: blogWorkflow.scheduledFor })
    .from(blogWorkflow)
    .where(and(eq(blogWorkflow.state, "scheduled"), lte(blogWorkflow.scheduledFor, now)));
  for (const d of due) await publishPost(d.postId, d.scheduledFor ?? now);

  const stale = await db
    .select({ postId: blogWorkflow.postId })
    .from(blogWorkflow)
    .innerJoin(posts, eq(posts.id, blogWorkflow.postId))
    .where(ne(posts.status, "draft"));
  if (stale.length) await db.delete(blogWorkflow).where(inArray(blogWorkflow.postId, stale.map((s) => s.postId)));
  return { published: due.length };
}

// ─── Topic queue ────────────────────────────────────────────────────────────

export async function queueAdd(courseId: number, topics: string, links: string, createdBy: string): Promise<void> {
  const [{ max }] = await db.select({ max: sql<number>`coalesce(max(${blogQueue.sortOrder}), 0)::int` }).from(blogQueue);
  await db.insert(blogQueue).values({
    courseId,
    topics: topics || null,
    links: links || null,
    sortOrder: max + 1,
    createdBy,
  });
}

/** Swap a queue item with its neighbour. */
export async function queueMove(id: number, dir: "up" | "down"): Promise<void> {
  const rows = await db.select({ id: blogQueue.id, sortOrder: blogQueue.sortOrder }).from(blogQueue).orderBy(asc(blogQueue.sortOrder), asc(blogQueue.id));
  const i = rows.findIndex((r) => r.id === id);
  const j = dir === "up" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= rows.length) return;
  // Renumber everything so equal sort orders can't stall a move.
  const order = rows.map((r) => r.id);
  [order[i], order[j]] = [order[j], order[i]];
  for (let k = 0; k < order.length; k++) {
    await db.update(blogQueue).set({ sortOrder: k + 1 }).where(eq(blogQueue.id, order[k]));
  }
}

/**
 * Write a post for a queued course and send it for review. The queue item is
 * removed only after the post is saved, so a failed run keeps the brief.
 */
export async function queueRun(id: number, author: { id: number | null; email: string }): Promise<string> {
  const [item] = await db.select().from(blogQueue).where(eq(blogQueue.id, id)).limit(1);
  if (!item) throw new Error("That queue item is gone.");
  const brief = [item.topics && `Topics/angle: ${item.topics}`, item.links && `Sources to use: ${item.links}`]
    .filter(Boolean)
    .join("\n");
  const postId = await writeCoursePost({ courseId: item.courseId, brief: brief || null, authorId: author.id });
  await db.delete(blogQueue).where(eq(blogQueue.id, id));
  const mail = await submitForReview(postId, { submittedBy: author.email, courseId: item.courseId, brief: brief || null });
  return `Draft written and sent for review. ${mail}`;
}

// ─── The writer ─────────────────────────────────────────────────────────────

const WRITER_SYSTEM_PROMPT = `You write blog articles for Tertiary Infotech Academy (www.tertiaryinfotech.edu.sg), a Private Education Institution (PEI) in Singapore that teaches Advanced Certificate programmes in AI, Cyber Security and Blockchain to international students.

Write one in-depth, accurate, up-to-date article (1,200–1,600 words) that is useful on its own and leads naturally to the course you are given. Audience: working adults and graduates outside Singapore who want a recognised Singapore qualification in a tech field.

Hard rules (never break them):
- Every programme is part-time and taught live online, three evenings a week, 7–10 PM Singapore time. Say students study from anywhere.
- Never promise or imply a Student's Pass, a visa, relocation, flying in, accommodation, or work rights. If you mention passes at all, say these online part-time programmes do not lead to a Student's Pass, which ICA issues only for approved full-time courses.
- Use only facts given to you or that are well established. Never invent statistics, salaries, testimonials, rankings, accreditation, fees or dates. No fake quotes.
- PEI vocabulary: say students (never learners), teachers (never trainers), exams (never assessments), and call the Academy a school led by its Principal (never a training provider).
- British/Singapore spelling. Plain, warm, specific. No hype words ("revolutionary", "game-changer").
- No <h1> (the title is the H1). Use <h2>, <h3>, <p>, <ul>/<ol>, <table> where helpful. No inline styles, scripts or images.
- Links: link the course page at least twice using its relative URL exactly as given. End with a short "Next steps" section linking /apply (to apply) and /contact (to ask a question). Link any source URLs you were given with descriptive anchor text. Do not invent other URLs.
- Include an FAQ section with 3–4 questions a prospective international student would really ask.

Return ONLY a JSON object, no code fences, no commentary:
{"title":"≤65 chars, the main keyword early","slug":"kebab-case ≤60 chars","excerpt":"150–220 chars, plain text","contentHtml":"the article body HTML","seoTitle":"≤70 chars ending with ' | Tertiary Infotech Academy'","seoDescription":"140–160 chars","seoKeywords":"comma-separated, ≤8 terms","kicker":"ONE all-caps word for the cover, e.g. AI, SECURITY, BLOCKCHAIN","tagSlugs":["3-6 kebab-case tags"]}`;

type WriterOutput = {
  title: string;
  slug: string;
  excerpt: string;
  contentHtml: string;
  seoTitle: string;
  seoDescription: string;
  seoKeywords: string;
  kicker: string;
  tagSlugs: string[];
};

function parseWriterJson(raw: string): WriterOutput {
  const cleaned = raw.replace(/^\s*```(?:json)?\s*/i, "").replace(/```\s*$/i, "").trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  let parsed: Partial<WriterOutput>;
  try {
    parsed = JSON.parse(cleaned.slice(start, end + 1));
  } catch {
    throw new Error(`The writer did not return valid JSON (starts: ${cleaned.slice(0, 80)})`);
  }
  if (!parsed.title || !parsed.contentHtml) throw new Error("The writer's reply had no title or body.");
  return {
    title: String(parsed.title).slice(0, 200),
    slug: String(parsed.slug || parsed.title),
    excerpt: String(parsed.excerpt ?? ""),
    contentHtml: String(parsed.contentHtml),
    seoTitle: String(parsed.seoTitle ?? ""),
    seoDescription: String(parsed.seoDescription ?? ""),
    seoKeywords: String(parsed.seoKeywords ?? ""),
    kicker: String(parsed.kicker ?? "").toUpperCase().slice(0, 20),
    tagSlugs: Array.isArray(parsed.tagSlugs) ? parsed.tagSlugs.map(String).slice(0, 6) : [],
  };
}

async function uniqueSlug(base: string, excludeId?: number): Promise<string> {
  const root = slugify(base).slice(0, 60).replace(/-+$/, "") || `post-${Date.now()}`;
  for (let n = 1; n < 50; n++) {
    const candidate = n === 1 ? root : `${root}-${n}`;
    const [hit] = await db.select({ id: posts.id }).from(posts).where(eq(posts.slug, candidate)).limit(1);
    if (!hit || hit.id === excludeId) return candidate;
  }
  return `${root}-${Date.now()}`;
}

async function setPostTags(postId: number, slugs: string[]): Promise<void> {
  const clean = Array.from(new Set(slugs.map((s) => slugify(s)).filter(Boolean)));
  await db.delete(postTags).where(eq(postTags.postId, postId));
  if (!clean.length) return;
  const existing = await db.select().from(tags).where(inArray(tags.slug, clean));
  const ids = new Map(existing.map((t) => [t.slug, t.id]));
  const missing = clean.filter((s) => !ids.has(s));
  if (missing.length) {
    const created = await db
      .insert(tags)
      .values(missing.map((s) => ({ slug: s, name: s.split("-").map((w) => w[0]?.toUpperCase() + w.slice(1)).join(" ") })))
      .onConflictDoNothing()
      .returning();
    for (const t of created) ids.set(t.slug, t.id);
  }
  const rows = clean.map((s) => ids.get(s)).filter((id): id is number => !!id).map((tagId) => ({ postId, tagId }));
  if (rows.length) await db.insert(postTags).values(rows).onConflictDoNothing();
}

/**
 * Draft (or, with postId, rewrite) an article about one course. Returns the
 * post id. A rewrite keeps the post's slug and cover so links stay stable.
 */
export async function writeCoursePost(opts: {
  courseId: number;
  brief?: string | null;
  feedback?: string | null;
  postId?: number;
  authorId?: number | null;
}): Promise<number> {
  // Only the fields the writer uses, so other course columns can evolve freely.
  const [course] = await db
    .select({
      id: courses.id,
      slug: courses.slug,
      title: courses.title,
      courseCode: courses.courseCode,
      certificate: courses.certificate,
      summary: courses.summary,
      overview: courses.overview,
      outcomes: courses.outcomes,
      whoShouldEnroll: courses.whoShouldEnroll,
    })
    .from(courses)
    .where(eq(courses.id, opts.courseId))
    .limit(1);
  if (!course) throw new Error("That course no longer exists.");
  const modules = await db
    .select({ title: courseModules.title, kind: courseModules.kind })
    .from(courseModules)
    .where(eq(courseModules.courseId, course.id))
    .orderBy(asc(courseModules.sortOrder));

  let previous: { title: string; contentHtml: string | null } | null = null;
  if (opts.postId) {
    const [p] = await db.select({ title: posts.title, contentHtml: posts.contentHtml }).from(posts).where(eq(posts.id, opts.postId)).limit(1);
    previous = p ?? null;
  }

  const context = [
    `COURSE TITLE: ${course.title}`,
    `COURSE PAGE (relative URL, link exactly this): /courses/${course.slug}`,
    course.courseCode && `COURSE CODE: ${course.courseCode}`,
    course.certificate && `CERTIFICATE AWARDED: ${course.certificate}`,
    course.summary && `SUMMARY: ${course.summary}`,
    course.overview && `OVERVIEW: ${course.overview}`,
    course.outcomes && `PROGRAMME OUTCOMES:\n${course.outcomes}`,
    course.whoShouldEnroll && `WHO SHOULD ENROL:\n${course.whoShouldEnroll}`,
    modules.length && `MODULES:\n${modules.map((m) => `- ${m.title}${m.kind ? ` (${m.kind})` : ""}`).join("\n")}`,
    opts.brief && `EDITOR'S BRIEF (follow it):\n${opts.brief}`,
    previous && `PREVIOUS DRAFT TITLE: ${previous.title}`,
    previous?.contentHtml && `PREVIOUS DRAFT BODY:\n${previous.contentHtml.slice(0, 12000)}`,
    opts.feedback && `REVIEWER FEEDBACK — revise the previous draft to address every point:\n${opts.feedback}`,
  ]
    .filter(Boolean)
    .join("\n\n");

  const raw = await runClaudeWithSystemPrompt(WRITER_SYSTEM_PROMPT, context, "blog-pipeline-writer");
  const out = parseWriterJson(raw);
  const contentHtml = ensureLinksOpenInNewTab(out.contentHtml);
  const fields = {
    title: out.title,
    excerpt: out.excerpt || null,
    content: htmlToTipTap(contentHtml),
    contentHtml,
    seoTitle: out.seoTitle || null,
    seoDescription: out.seoDescription || null,
    seoKeywords: out.seoKeywords || null,
    updatedAt: new Date(),
  };

  let postId = opts.postId;
  if (postId) {
    await db.update(posts).set(fields).where(eq(posts.id, postId));
  } else {
    const slug = await uniqueSlug(out.slug);
    let featuredImage: string | null = null;
    const r2 = await getR2Config().catch(() => null);
    if (r2) {
      try {
        featuredImage = (await renderAndUploadCover(r2, out.title, slug, out.kicker || undefined)).url;
      } catch (err) {
        console.warn("[blog-pipeline] cover render failed:", err);
      }
    }
    const [inserted] = await db
      .insert(posts)
      .values({ ...fields, slug, status: "draft", featuredImage, ogImage: featuredImage, authorId: opts.authorId ?? null })
      .returning({ id: posts.id });
    postId = inserted.id;
  }
  await setPostTags(postId, out.tagSlugs);
  return postId;
}

import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, asc, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { courses, posts } from "@/db/schema";
import { blogQueue, blogWorkflow } from "@/db/staff-schema";
import { requireStaff } from "@/lib/admin-role";
import {
  STATE_LABEL,
  approve,
  formatSgt,
  getReviewers,
  nextPublishSlot,
  parseEmails,
  publishDue,
  queueAdd,
  queueMove,
  queueRun,
  requestChanges,
  reschedule,
  setReviewers,
  submitForReview,
  withdraw,
  writeCoursePost,
  type WorkflowState,
} from "@/lib/blog-pipeline";
import { Notice, PageHeading, StatusPill } from "@/components/admin/StaffForm";

export const dynamic = "force-dynamic";
// Writing or rewriting an article with Claude can take a few minutes.
export const maxDuration = 300;

const PAGE = "/admin/marketing/blog";
const STAFF = ["admin", "marketing"] as const;

function goTo(k: "msg" | "err", text: string): never {
  redirect(`${PAGE}?${k}=${encodeURIComponent(text)}`);
}

function errText(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

function idOf(formData: FormData): number {
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id) || id <= 0) goTo("err", "Missing post.");
  return id;
}

/** `datetime-local` value typed in Singapore time → UTC instant. */
function parseSgtLocal(v: string): Date {
  return new Date(`${v}:00+08:00`);
}

// ─── Server actions (each re-checks the role; actions are callable directly) ─

async function approveAction(formData: FormData) {
  "use server";
  const s = await requireStaff(STAFF);
  const id = idOf(formData);
  let msg = "";
  try {
    msg = await approve(id, s.email, formData.get("now") === "1");
  } catch (err) {
    goTo("err", errText(err));
  }
  revalidatePath(PAGE);
  goTo("msg", msg);
}

async function changesAction(formData: FormData) {
  "use server";
  const s = await requireStaff(STAFF);
  const feedback = String(formData.get("feedback") ?? "").trim();
  if (!feedback) goTo("err", "Say what should change, so the rewrite can address it.");
  const id = idOf(formData);
  let msg = "";
  try {
    msg = await requestChanges(id, s.email, feedback.slice(0, 4000));
  } catch (err) {
    goTo("err", errText(err));
  }
  revalidatePath(PAGE);
  goTo("msg", msg);
}

async function rewriteAction(formData: FormData) {
  "use server";
  const s = await requireStaff(STAFF);
  const id = idOf(formData);
  const [row] = await db.select().from(blogWorkflow).where(eq(blogWorkflow.postId, id)).limit(1);
  if (!row?.courseId) goTo("err", "Only posts written from a course can be rewritten automatically.");
  let msg = "";
  try {
    await writeCoursePost({ courseId: row.courseId, brief: row.brief, feedback: row.feedback, postId: id });
    msg = await submitForReview(id, { submittedBy: s.email });
  } catch (err) {
    goTo("err", errText(err));
  }
  revalidatePath(PAGE);
  goTo("msg", `Rewritten and sent for review. ${msg}`);
}

async function submitAction(formData: FormData) {
  "use server";
  const s = await requireStaff(STAFF);
  const id = idOf(formData);
  let msg = "";
  try {
    msg = await submitForReview(id, { submittedBy: s.email });
  } catch (err) {
    goTo("err", errText(err));
  }
  revalidatePath(PAGE);
  goTo("msg", `Sent for review. ${msg}`);
}

async function withdrawAction(formData: FormData) {
  "use server";
  await requireStaff(STAFF);
  await withdraw(idOf(formData));
  revalidatePath(PAGE);
  goTo("msg", "Taken out of the pipeline. The post is a draft again.");
}

async function rescheduleAction(formData: FormData) {
  "use server";
  await requireStaff(STAFF);
  const id = idOf(formData);
  let msg = "";
  try {
    msg = await reschedule(id, parseSgtLocal(String(formData.get("when") ?? "")));
  } catch (err) {
    goTo("err", errText(err));
  }
  revalidatePath(PAGE);
  goTo("msg", msg);
}

async function queueAddAction(formData: FormData) {
  "use server";
  const s = await requireStaff(STAFF);
  const courseId = Number(formData.get("courseId"));
  if (!Number.isInteger(courseId) || courseId <= 0) goTo("err", "Choose a course.");
  const topics = String(formData.get("topics") ?? "").trim().slice(0, 2000);
  const links = String(formData.get("links") ?? "").trim().slice(0, 2000);
  await queueAdd(courseId, topics, links, s.email);
  revalidatePath(PAGE);
  goTo("msg", "Added to the topic queue.");
}

async function queueMoveAction(formData: FormData) {
  "use server";
  await requireStaff(STAFF);
  await queueMove(idOf(formData), formData.get("dir") === "up" ? "up" : "down");
  revalidatePath(PAGE);
}

async function queueRemoveAction(formData: FormData) {
  "use server";
  await requireStaff(STAFF);
  await db.delete(blogQueue).where(eq(blogQueue.id, idOf(formData)));
  revalidatePath(PAGE);
  goTo("msg", "Removed from the queue.");
}

async function queueRunAction(formData: FormData) {
  "use server";
  const s = await requireStaff(STAFF);
  const id = idOf(formData);
  let msg = "";
  try {
    msg = await queueRun(id, { id: Number(s.id) || null, email: s.email });
  } catch (err) {
    goTo("err", `Writing failed: ${errText(err)}`);
  }
  revalidatePath(PAGE);
  goTo("msg", msg);
}

async function reviewersAction(formData: FormData) {
  "use server";
  await requireStaff(STAFF);
  const raw = String(formData.get("reviewers") ?? "");
  const emails = parseEmails(raw);
  if (raw.trim() && emails.length === 0) goTo("err", "Those don't look like email addresses.");
  await setReviewers(emails);
  revalidatePath(PAGE);
  goTo("msg", emails.length ? `Reviewers saved (${emails.length}).` : "Reviewers cleared.");
}

// ─── Page ───────────────────────────────────────────────────────────────────

export default async function BlogPipelinePage({
  searchParams,
}: {
  searchParams: Promise<{ msg?: string; err?: string }>;
}) {
  await requireStaff(STAFF);
  const { msg, err } = await searchParams;

  // No background jobs in this project: catch up on due posts on every visit.
  const { published } = await publishDue();

  const [pipeline, queue, courseList, drafts, reviewers, nextSlot] = await Promise.all([
    db
      .select({
        postId: blogWorkflow.postId,
        state: blogWorkflow.state,
        scheduledFor: blogWorkflow.scheduledFor,
        feedback: blogWorkflow.feedback,
        decisions: blogWorkflow.decisions,
        courseId: blogWorkflow.courseId,
        submittedBy: blogWorkflow.submittedBy,
        updatedAt: blogWorkflow.updatedAt,
        title: posts.title,
        slug: posts.slug,
        excerpt: posts.excerpt,
        courseTitle: courses.title,
      })
      .from(blogWorkflow)
      .innerJoin(posts, eq(posts.id, blogWorkflow.postId))
      .leftJoin(courses, eq(courses.id, blogWorkflow.courseId))
      .orderBy(asc(blogWorkflow.scheduledFor), desc(blogWorkflow.updatedAt)),
    db
      .select({ id: blogQueue.id, topics: blogQueue.topics, links: blogQueue.links, courseTitle: courses.title, createdBy: blogQueue.createdBy })
      .from(blogQueue)
      .innerJoin(courses, eq(courses.id, blogQueue.courseId))
      .orderBy(asc(blogQueue.sortOrder), asc(blogQueue.id)),
    db.select({ id: courses.id, title: courses.title, status: courses.status }).from(courses).orderBy(asc(courses.sortOrder), asc(courses.title)),
    db
      .select({ id: posts.id, title: posts.title })
      .from(posts)
      .leftJoin(blogWorkflow, eq(blogWorkflow.postId, posts.id))
      .where(and(eq(posts.status, "draft"), isNull(blogWorkflow.postId)))
      .orderBy(desc(posts.updatedAt))
      .limit(100),
    getReviewers(),
    nextPublishSlot(),
  ]);

  const review = pipeline.filter((p) => p.state !== "scheduled");
  const scheduled = pipeline.filter((p) => p.state === "scheduled");

  return (
    <div className="space-y-10">
      <div>
        <Notice msg={msg} err={err} />
        {published > 0 && <Notice msg={`${published} scheduled post${published === 1 ? " was" : "s were"} published just now.`} />}
        <PageHeading
          title="Blog Pipeline"
          description={`Write articles from the topic queue, review them, and publish on Tuesdays and Fridays at 09:00 Singapore time. Next free slot: ${formatSgt(nextSlot)}.`}
        />
        <p className="text-xs text-(--color-muted) -mt-4">
          Edit, tag and delete posts in <Link href="/admin/posts" className="text-(--color-cyan) hover:underline">All posts</Link>.
          Scheduled posts go live when this page is opened after their time, or when POST /api/cron/blog-publish-due is called.
        </p>
      </div>

      {/* Waiting for review */}
      <section>
        <h3 className="font-semibold mb-3">Waiting for review ({review.length})</h3>
        {review.length === 0 && <p className="glass p-5 text-sm text-(--color-muted)">Nothing is waiting for review.</p>}
        <div className="space-y-4">
          {review.map((p) => (
            <div key={p.postId} id={`post-${p.postId}`} className="glass p-5 scroll-mt-24">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold">{p.title}</span>
                <StatusPill tone={p.state === "pending_review" ? "warn" : "off"}>{STATE_LABEL[p.state as WorkflowState]}</StatusPill>
              </div>
              <div className="text-xs text-(--color-muted) mt-1">
                {p.courseTitle ? `Course: ${p.courseTitle} · ` : ""}
                {p.submittedBy ? `Sent by ${p.submittedBy} · ` : ""}
                Updated {formatSgt(p.updatedAt)}
              </div>
              {p.excerpt && <p className="text-sm text-(--color-text) mt-2">{p.excerpt}</p>}
              {p.feedback && (
                <p className="text-sm mt-2 border-l-2 border-amber-300/60 pl-3 text-amber-100 whitespace-pre-line">
                  Feedback: {p.feedback}
                </p>
              )}
              {Object.keys(p.decisions ?? {}).length > 0 && (
                <p className="text-xs text-(--color-muted) mt-2">
                  {Object.entries(p.decisions).map(([who, d]) => `${who}: ${d === "approve" ? "approved" : "asked for changes"}`).join(" · ")}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-3 mt-4 text-sm">
                <Link href={`${PAGE}/preview/${p.postId}`} className="text-(--color-cyan) hover:underline">Preview</Link>
                <Link href={`/admin/posts/${p.postId}/edit`} className="text-(--color-cyan) hover:underline">Edit</Link>
                {p.state === "pending_review" ? (
                  <>
                    <form action={approveAction}>
                      <input type="hidden" name="id" value={p.postId} />
                      <button className="btn-primary text-sm px-4 py-1.5">Approve for next slot</button>
                    </form>
                    <form action={approveAction}>
                      <input type="hidden" name="id" value={p.postId} />
                      <input type="hidden" name="now" value="1" />
                      <button className="px-3 py-1.5 rounded-lg border border-white/15 hover:bg-white/5">Approve &amp; publish now</button>
                    </form>
                  </>
                ) : (
                  <>
                    {p.courseId && (
                      <form action={rewriteAction}>
                        <input type="hidden" name="id" value={p.postId} />
                        <button className="px-3 py-1.5 rounded-lg border border-white/15 hover:bg-white/5">Rewrite with feedback</button>
                      </form>
                    )}
                    <form action={submitAction}>
                      <input type="hidden" name="id" value={p.postId} />
                      <button className="px-3 py-1.5 rounded-lg border border-white/15 hover:bg-white/5">Send for review again</button>
                    </form>
                  </>
                )}
                <form action={withdrawAction}>
                  <input type="hidden" name="id" value={p.postId} />
                  <button className="text-red-300 hover:underline">Take out of pipeline</button>
                </form>
              </div>
              {p.state === "pending_review" && (
                <form action={changesAction} className="mt-4 flex flex-col sm:flex-row gap-2">
                  <input type="hidden" name="id" value={p.postId} />
                  <textarea
                    name="feedback"
                    rows={2}
                    required
                    placeholder={p.courseId ? "What should change? The article is rewritten with this and sent back for review." : "What should change? The author edits and resubmits."}
                    className="flex-1 px-3 py-2 bg-white/3 border border-white/10 rounded-lg text-sm focus:outline-none focus:border-(--color-cyan)"
                  />
                  <button className="px-4 py-2 rounded-lg border border-amber-300/40 text-amber-200 text-sm hover:bg-amber-300/10 self-start">
                    Request changes
                  </button>
                </form>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Scheduled */}
      <section>
        <h3 className="font-semibold mb-3">Scheduled ({scheduled.length})</h3>
        {scheduled.length === 0 ? (
          <p className="glass p-5 text-sm text-(--color-muted)">No posts are scheduled.</p>
        ) : (
          <div className="glass overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-(--color-muted)">
                <tr>
                  <th className="px-4 py-2 font-medium">Publishes</th>
                  <th className="px-4 py-2 font-medium">Post</th>
                  <th className="px-4 py-2 font-medium">Move to (SGT)</th>
                  <th className="px-4 py-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {scheduled.map((p) => (
                  <tr key={p.postId} id={`post-${p.postId}`}>
                    <td className="px-4 py-2 whitespace-nowrap">{formatSgt(p.scheduledFor)}</td>
                    <td className="px-4 py-2">
                      <Link href={`${PAGE}/preview/${p.postId}`} className="hover:text-(--color-cyan)">{p.title}</Link>
                    </td>
                    <td className="px-4 py-2">
                      <form action={rescheduleAction} className="flex gap-2">
                        <input type="hidden" name="id" value={p.postId} />
                        <input
                          type="datetime-local"
                          name="when"
                          required
                          className="px-2 py-1 bg-white/3 border border-white/10 rounded text-xs [color-scheme:dark]"
                        />
                        <button className="text-xs text-(--color-cyan) hover:underline">Move</button>
                      </form>
                    </td>
                    <td className="px-4 py-2 text-right whitespace-nowrap space-x-3">
                      <form action={approveAction} className="inline">
                        <input type="hidden" name="id" value={p.postId} />
                        <input type="hidden" name="now" value="1" />
                        <button className="text-xs text-(--color-cyan) hover:underline">Publish now</button>
                      </form>
                      <form action={withdrawAction} className="inline">
                        <input type="hidden" name="id" value={p.postId} />
                        <button className="text-xs text-red-300 hover:underline">Unschedule</button>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Topic queue */}
      <section className="grid lg:grid-cols-[1fr_360px] gap-6 items-start">
        <div>
          <h3 className="font-semibold mb-3">Topic queue ({queue.length})</h3>
          {queue.length === 0 && (
            <p className="glass p-5 text-sm text-(--color-muted)">
              The queue is empty. Add a course and, if you like, the angle and sources to use.
            </p>
          )}
          <div className="space-y-3">
            {queue.map((q, i) => (
              <div key={q.id} className="glass p-4">
                <div className="flex items-start gap-3">
                  <span className="text-xs font-mono text-(--color-muted) mt-0.5">{i + 1}</span>
                  <div className="flex-1 min-w-0">
                    <div className="font-medium">{q.courseTitle}</div>
                    {q.topics && <p className="text-sm text-(--color-text) mt-1 whitespace-pre-line">{q.topics}</p>}
                    {q.links && <p className="text-xs text-(--color-muted) mt-1 break-all whitespace-pre-line">{q.links}</p>}
                    <div className="flex flex-wrap items-center gap-3 mt-3 text-xs">
                      <form action={queueRunAction}>
                        <input type="hidden" name="id" value={q.id} />
                        <button className="btn-primary text-xs px-3 py-1.5">Write now</button>
                      </form>
                      <form action={queueMoveAction}>
                        <input type="hidden" name="id" value={q.id} />
                        <input type="hidden" name="dir" value="up" />
                        <button disabled={i === 0} className="text-(--color-cyan) hover:underline disabled:opacity-30">Move up</button>
                      </form>
                      <form action={queueMoveAction}>
                        <input type="hidden" name="id" value={q.id} />
                        <input type="hidden" name="dir" value="down" />
                        <button disabled={i === queue.length - 1} className="text-(--color-cyan) hover:underline disabled:opacity-30">
                          Move down
                        </button>
                      </form>
                      <form action={queueRemoveAction}>
                        <input type="hidden" name="id" value={q.id} />
                        <button className="text-red-300 hover:underline">Remove</button>
                      </form>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
          <p className="text-xs text-(--color-muted) mt-3">
            &ldquo;Write now&rdquo; drafts a 1,200–1,600 word article with Claude (a few minutes), then sends it for review.
            Articles say the programmes are part-time and live online, and never mention a Student&apos;s Pass or visa as a benefit.
          </p>
        </div>

        <div className="space-y-6">
          <form action={queueAddAction} className="glass p-5 space-y-4">
            <h3 className="font-semibold">Add to the queue</h3>
            <label className="block">
              <span className="kicker block mb-2">Course</span>
              <select
                name="courseId"
                required
                defaultValue=""
                className="w-full px-4 py-3 bg-white/3 border border-white/10 rounded-lg text-sm focus:outline-none focus:border-(--color-cyan) [color-scheme:dark]"
              >
                <option value="" disabled>
                  {courseList.length ? "Choose a course" : "No courses yet"}
                </option>
                {courseList.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                    {c.status !== "published" ? ` (${c.status})` : ""}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="kicker block mb-2">Angle / topics (optional)</span>
              <textarea
                name="topics"
                rows={3}
                placeholder="e.g. how agentic AI is changing SOC work in 2027"
                className="w-full px-4 py-3 bg-white/3 border border-white/10 rounded-lg text-sm focus:outline-none focus:border-(--color-cyan)"
              />
            </label>
            <label className="block">
              <span className="kicker block mb-2">Sources to cite (optional)</span>
              <textarea
                name="links"
                rows={2}
                placeholder="One https:// link per line"
                className="w-full px-4 py-3 bg-white/3 border border-white/10 rounded-lg text-sm focus:outline-none focus:border-(--color-cyan)"
              />
            </label>
            <button className="btn-primary w-full">Add to queue</button>
          </form>

          <form action={submitAction} className="glass p-5 space-y-4">
            <h3 className="font-semibold">Send a draft for review</h3>
            <select
              name="id"
              required
              defaultValue=""
              className="w-full px-4 py-3 bg-white/3 border border-white/10 rounded-lg text-sm focus:outline-none focus:border-(--color-cyan) [color-scheme:dark]"
            >
              <option value="" disabled>
                {drafts.length ? "Choose a draft" : "No drafts outside the pipeline"}
              </option>
              {drafts.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.title}
                </option>
              ))}
            </select>
            <button className="w-full px-4 py-2 rounded-lg border border-white/15 text-sm hover:bg-white/5">Send for review</button>
          </form>

          <form action={reviewersAction} className="glass p-5 space-y-3">
            <h3 className="font-semibold">Reviewers</h3>
            <textarea
              name="reviewers"
              rows={2}
              defaultValue={reviewers.join(", ")}
              placeholder="name@tertiaryinfotech.com, …"
              className="w-full px-4 py-3 bg-white/3 border border-white/10 rounded-lg text-sm focus:outline-none focus:border-(--color-cyan)"
            />
            <p className="text-xs text-(--color-muted)">Emailed when a post is sent for review. One approval books the next slot.</p>
            <button className="w-full px-4 py-2 rounded-lg border border-white/15 text-sm hover:bg-white/5">Save reviewers</button>
          </form>
        </div>
      </section>
    </div>
  );
}

import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { newsletterCampaigns } from "@/db/staff-schema";
import { requireStaff } from "@/lib/admin-role";
import { sendSystemEmail } from "@/lib/email";
import { composeFor, countPending, SEND_BATCH, sendCampaignBatch } from "@/lib/newsletter";
import { Notice, PageHeading, StatusPill, TextArea, TextField } from "@/components/admin/StaffForm";

export const dynamic = "force-dynamic";
// A batch of ~40 Gmail sends can take a while.
export const maxDuration = 300;

function goTo(base: string, k: "msg" | "err", text: string): never {
  redirect(`${base}?${k}=${encodeURIComponent(text)}`);
}

export default async function CampaignPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ msg?: string; err?: string }>;
}) {
  await requireStaff(["admin", "marketing"]);
  const id = Number((await params).id);
  const { msg, err } = await searchParams;
  if (!Number.isInteger(id)) notFound();
  const [c] = await db.select().from(newsletterCampaigns).where(eq(newsletterCampaigns.id, id)).limit(1);
  if (!c) notFound();

  const pending = await countPending(id);
  const preview = await composeFor(c, "preview");
  const base = `/admin/marketing/newsletter/${id}`;
  const editable = c.status === "draft";

  async function save(formData: FormData) {
    "use server";
    await requireStaff(["admin", "marketing"]);
    const [cur] = await db.select().from(newsletterCampaigns).where(eq(newsletterCampaigns.id, id)).limit(1);
    if (!cur || cur.status !== "draft") goTo(base, "err", "This newsletter has started sending and can no longer be edited.");
    const subject = String(formData.get("subject") ?? "").trim();
    const html = String(formData.get("html") ?? "");
    if (!subject) goTo(base, "err", "The subject is required.");
    await db
      .update(newsletterCampaigns)
      .set({ subject, html, updatedAt: new Date() })
      .where(eq(newsletterCampaigns.id, id));
    revalidatePath(base);
    goTo(base, "msg", "Saved.");
  }

  async function sendTest() {
    "use server";
    const s = await requireStaff(["admin", "marketing"]);
    const [cur] = await db.select().from(newsletterCampaigns).where(eq(newsletterCampaigns.id, id)).limit(1);
    if (!cur) notFound();
    let error: string | null = null;
    try {
      const mail = await composeFor(cur, "test");
      await sendSystemEmail({ to: s.email, subject: `[Test] ${mail.subject}`, html: mail.html });
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    }
    if (error) goTo(base, "err", `Test email failed: ${error}`);
    goTo(base, "msg", `Test sent to ${s.email}. (Its unsubscribe link is a dummy.)`);
  }

  async function sendBatch() {
    "use server";
    await requireStaff(["admin", "marketing"]);
    const r = await sendCampaignBatch(id);
    revalidatePath(base);
    revalidatePath("/admin/marketing/newsletter");
    if (r.firstError && r.sent === 0) goTo(base, "err", `Sending stopped: ${r.firstError}`);
    goTo(
      base,
      "msg",
      `Sent ${r.sent}${r.failed ? `, ${r.failed} failed` : ""}.` +
        (r.remaining ? ` ${r.remaining} still to send: click "Send next batch".` : " All subscribers have been sent this newsletter."),
    );
  }

  async function remove() {
    "use server";
    await requireStaff(["admin", "marketing"]);
    const [cur] = await db.select().from(newsletterCampaigns).where(eq(newsletterCampaigns.id, id)).limit(1);
    if (cur && cur.status !== "draft") goTo(base, "err", "Only drafts can be deleted.");
    await db.delete(newsletterCampaigns).where(eq(newsletterCampaigns.id, id));
    redirect("/admin/marketing/newsletter?msg=" + encodeURIComponent("Draft deleted."));
  }

  return (
    <div>
      <Link href="/admin/marketing/newsletter" className="text-sm text-(--color-cyan) hover:underline">
        ← All newsletters
      </Link>
      <div className="mt-4">
        <Notice msg={msg} err={err} />
        <div className="flex items-center gap-3 mb-1">
          <StatusPill tone={c.status === "sent" ? "ok" : c.status === "sending" ? "warn" : "off"}>
            {c.status === "sent" ? "Sent" : c.status === "sending" ? "Sending" : "Draft"}
          </StatusPill>
          <span className="text-xs text-(--color-muted)">
            {c.sentCount} sent{c.failedCount ? `, ${c.failedCount} failed` : ""} · {pending} waiting
          </span>
        </div>
        <PageHeading title={c.subject} />
      </div>

      <div className="grid lg:grid-cols-2 gap-6 items-start">
        <div className="space-y-4">
          {editable ? (
            <form action={save} className="glass p-6 space-y-5">
              <TextField name="subject" label="Subject" defaultValue={c.subject} required />
              <TextArea
                name="html"
                label="Body (HTML)"
                rows={18}
                mono
                defaultValue={c.html}
                hint="Use full https:// links for images (upload them in Media). The footer with the unsubscribe link is added automatically."
              />
              <button className="btn-primary">Save draft</button>
            </form>
          ) : (
            <p className="glass p-5 text-sm text-(--color-muted)">
              This newsletter has started sending, so it can no longer be edited.
            </p>
          )}

          <div className="glass p-5 space-y-3">
            <h3 className="font-semibold">Send</h3>
            <div className="flex flex-wrap gap-3">
              <form action={sendTest}>
                <button className="px-4 py-2 rounded-lg border border-white/15 text-sm hover:bg-white/5 transition">
                  Send test to me
                </button>
              </form>
              {c.status !== "sent" && pending > 0 && (
                <form action={sendBatch}>
                  <button className="btn-primary text-sm">
                    {c.status === "draft" ? `Send to ${pending} subscriber${pending === 1 ? "" : "s"}` : "Send next batch"}
                  </button>
                </form>
              )}
              {editable && (
                <form action={remove}>
                  <button className="px-4 py-2 rounded-lg border border-red-400/30 text-sm text-red-300 hover:bg-red-500/10 transition">
                    Delete draft
                  </button>
                </form>
              )}
            </div>
            <p className="text-xs text-(--color-muted)">
              Emails go out from the site&apos;s Gmail account, {SEND_BATCH} per click, so a big list never hits Gmail&apos;s
              daily limit in one go. Saving first is required: sending uses the last saved version. Nobody is ever sent
              the same newsletter twice.
            </p>
          </div>
        </div>

        <div className="glass p-4">
          <h3 className="kicker mb-2">Preview (last saved version)</h3>
          <iframe
            title="Newsletter preview"
            sandbox=""
            srcDoc={`<!doctype html><html><body style="margin:0;padding:16px;background:#fff">${preview.html}</body></html>`}
            className="w-full h-[640px] rounded-lg bg-white"
          />
        </div>
      </div>
    </div>
  );
}

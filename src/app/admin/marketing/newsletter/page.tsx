import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { count, desc, eq, ilike, or } from "drizzle-orm";
import { db } from "@/db";
import { newsletterCampaigns, newsletterSubscribers } from "@/db/staff-schema";
import { requireStaff } from "@/lib/admin-role";
import { addSubscribers, parseSubscriberLines } from "@/lib/newsletter";
import { Notice, PageHeading, StatusPill, TextArea, TextField } from "@/components/admin/StaffForm";

export const dynamic = "force-dynamic";

const PAGE = "/admin/marketing/newsletter";
const go = (k: "msg" | "err", text: string): never => redirect(`${PAGE}?${k}=${encodeURIComponent(text)}`);

export default async function NewsletterPage({
  searchParams,
}: {
  searchParams: Promise<{ msg?: string; err?: string; q?: string }>;
}) {
  await requireStaff(["admin", "marketing"]);
  const { msg, err, q } = await searchParams;
  const term = (q ?? "").trim();

  const [campaigns, [subCount], [unsubCount], subscribers] = await Promise.all([
    db.select().from(newsletterCampaigns).orderBy(desc(newsletterCampaigns.createdAt)).limit(50),
    db.select({ n: count() }).from(newsletterSubscribers).where(eq(newsletterSubscribers.status, "subscribed")),
    db.select({ n: count() }).from(newsletterSubscribers).where(eq(newsletterSubscribers.status, "unsubscribed")),
    db
      .select()
      .from(newsletterSubscribers)
      .where(
        term
          ? or(ilike(newsletterSubscribers.email, `%${term}%`), ilike(newsletterSubscribers.name, `%${term}%`))
          : undefined,
      )
      .orderBy(desc(newsletterSubscribers.createdAt))
      .limit(200),
  ]);

  async function createCampaign(formData: FormData) {
    "use server";
    const s = await requireStaff(["admin", "marketing"]);
    const subject = String(formData.get("subject") ?? "").trim();
    if (!subject) go("err", "Give the newsletter a subject.");
    const [row] = await db
      .insert(newsletterCampaigns)
      .values({ subject, html: "<h1>Headline</h1>\n<p>Write your newsletter here.</p>", createdBy: s.email })
      .returning({ id: newsletterCampaigns.id });
    redirect(`${PAGE}/${row.id}`);
  }

  async function importSubscribers(formData: FormData) {
    "use server";
    await requireStaff(["admin", "marketing"]);
    const { entries, bad } = parseSubscriberLines(String(formData.get("lines") ?? ""));
    if (entries.length === 0) go("err", "No valid email addresses found.");
    const added = await addSubscribers(entries, String(formData.get("source") ?? "").trim() || "admin import");
    revalidatePath(PAGE);
    const skipped = entries.length - added;
    go(
      "msg",
      `Added ${added} subscriber${added === 1 ? "" : "s"}` +
        (skipped ? `; ${skipped} already on the list` : "") +
        (bad.length ? `; ${bad.length} line${bad.length === 1 ? "" : "s"} skipped (not an email)` : "") +
        ".",
    );
  }

  async function setStatus(formData: FormData) {
    "use server";
    await requireStaff(["admin", "marketing"]);
    const id = Number(formData.get("id"));
    const status = String(formData.get("status"));
    if (!Number.isInteger(id) || !["subscribed", "unsubscribed"].includes(status)) return;
    await db
      .update(newsletterSubscribers)
      .set({ status, unsubscribedAt: status === "unsubscribed" ? new Date() : null })
      .where(eq(newsletterSubscribers.id, id));
    revalidatePath(PAGE);
  }

  async function remove(formData: FormData) {
    "use server";
    await requireStaff(["admin", "marketing"]);
    const id = Number(formData.get("id"));
    if (!Number.isInteger(id)) return;
    await db.delete(newsletterSubscribers).where(eq(newsletterSubscribers.id, id));
    revalidatePath(PAGE);
  }

  return (
    <div className="space-y-10">
      <Notice msg={msg} err={err} />

      <section>
        <PageHeading
          title="Newsletters"
          description="Write a newsletter, preview it, send yourself a test, then send it to every subscriber. Each one ends with the footer and unsubscribe link from Company Settings → Email Templates."
        />
        <div className="grid lg:grid-cols-[1fr_320px] gap-6 items-start">
          <div className="glass divide-y divide-white/10">
            {campaigns.length === 0 && <p className="p-5 text-sm text-(--color-muted)">No newsletters yet.</p>}
            {campaigns.map((c) => (
              <Link key={c.id} href={`${PAGE}/${c.id}`} className="p-4 flex items-center gap-4 hover:bg-white/3 transition">
                <div className="flex-1 min-w-0">
                  <div className="font-medium truncate">{c.subject}</div>
                  <div className="text-xs text-(--color-muted) mt-0.5">
                    {c.status === "draft"
                      ? `Draft · created ${c.createdAt.toISOString().slice(0, 10)}`
                      : `${c.sentCount} sent${c.failedCount ? `, ${c.failedCount} failed` : ""}${
                          c.sentAt ? ` · ${c.sentAt.toISOString().slice(0, 10)}` : ""
                        }`}
                  </div>
                </div>
                <StatusPill tone={c.status === "sent" ? "ok" : c.status === "sending" ? "warn" : "off"}>
                  {c.status === "sent" ? "Sent" : c.status === "sending" ? "Sending" : "Draft"}
                </StatusPill>
              </Link>
            ))}
          </div>
          <form action={createCampaign} className="glass p-5 space-y-4">
            <h3 className="font-semibold">New newsletter</h3>
            <TextField name="subject" label="Subject" placeholder="January intake: AI and cybersecurity" required />
            <button className="btn-primary w-full">Create draft</button>
          </form>
        </div>
      </section>

      <section>
        <PageHeading
          title="Subscribers"
          description={`${subCount.n} subscribed · ${unsubCount.n} unsubscribed. Unsubscribed people are never emailed and stay unsubscribed if imported again.`}
        />
        <div className="grid lg:grid-cols-[1fr_320px] gap-6 items-start">
          <div className="glass overflow-hidden">
            <form className="p-4 border-b border-white/10 flex gap-2" action={PAGE}>
              <input
                name="q"
                defaultValue={term}
                placeholder="Search email or name"
                className="flex-1 px-3 py-2 bg-white/3 border border-white/10 rounded-lg text-sm focus:outline-none focus:border-(--color-cyan)"
              />
              <button className="px-4 py-2 rounded-lg border border-white/15 text-sm hover:bg-white/5">Search</button>
            </form>
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-(--color-muted)">
                <tr>
                  <th className="px-4 py-2 font-medium">Email</th>
                  <th className="px-4 py-2 font-medium hidden md:table-cell">Name</th>
                  <th className="px-4 py-2 font-medium hidden md:table-cell">Source</th>
                  <th className="px-4 py-2 font-medium">Status</th>
                  <th className="px-4 py-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {subscribers.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-6 text-(--color-muted)">
                      {term ? "No subscribers match." : "No subscribers yet. Add some on the right."}
                    </td>
                  </tr>
                )}
                {subscribers.map((s) => (
                  <tr key={s.id}>
                    <td className="px-4 py-2 break-all">{s.email}</td>
                    <td className="px-4 py-2 hidden md:table-cell">{s.name ?? ""}</td>
                    <td className="px-4 py-2 hidden md:table-cell text-(--color-muted)">{s.source ?? ""}</td>
                    <td className="px-4 py-2">
                      <StatusPill tone={s.status === "subscribed" ? "ok" : "off"}>
                        {s.status === "subscribed" ? "Subscribed" : "Unsubscribed"}
                      </StatusPill>
                    </td>
                    <td className="px-4 py-2 text-right whitespace-nowrap">
                      <form action={setStatus} className="inline">
                        <input type="hidden" name="id" value={s.id} />
                        <input
                          type="hidden"
                          name="status"
                          value={s.status === "subscribed" ? "unsubscribed" : "subscribed"}
                        />
                        <button className="text-xs text-(--color-cyan) hover:underline mr-3">
                          {s.status === "subscribed" ? "Unsubscribe" : "Resubscribe"}
                        </button>
                      </form>
                      <form action={remove} className="inline">
                        <input type="hidden" name="id" value={s.id} />
                        <button className="text-xs text-red-300 hover:underline">Delete</button>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {subscribers.length === 200 && (
              <p className="px-4 py-3 text-xs text-(--color-muted) border-t border-white/10">
                Showing the latest 200. Search to find others.
              </p>
            )}
          </div>
          <form action={importSubscribers} className="glass p-5 space-y-4">
            <h3 className="font-semibold">Add subscribers</h3>
            <TextArea
              name="lines"
              label="One per line"
              rows={7}
              mono
              placeholder={"jane@example.com, Jane Tan\nAhmad Ali <ahmad@example.com>\nlee@example.com"}
              hint="Only add people who agreed to receive emails from the academy."
            />
            <TextField name="source" label="Source (optional)" placeholder="Open day Jan 2027" />
            <button className="btn-primary w-full">Add</button>
          </form>
        </div>
      </section>
    </div>
  );
}

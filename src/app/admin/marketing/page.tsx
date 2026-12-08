import Link from "next/link";
import { and, count, desc, eq, gte, sql, sum } from "drizzle-orm";
import { db } from "@/db";
import { affiliateReferrals, affiliates, leads, posts } from "@/db/schema";
import { affiliatePayouts, newsletterCampaigns, newsletterSubscribers } from "@/db/staff-schema";
import { requireStaff } from "@/lib/admin-role";

export const dynamic = "force-dynamic";

function Kpi({ label, value, sub, href }: { label: string; value: string | number; sub?: string; href?: string }) {
  const body = (
    <div className="glass p-5 h-full">
      <div className="text-sm text-(--color-muted)">{label}</div>
      <div className="text-3xl font-display font-bold mt-1">{value}</div>
      {sub && <div className="text-xs text-(--color-muted) mt-1">{sub}</div>}
    </div>
  );
  return href ? (
    <Link href={href} className="block card-hover rounded-xl">
      {body}
    </Link>
  ) : (
    body
  );
}

export default async function MarketingDashboard() {
  await requireStaff(["admin", "marketing"]);
  const since = new Date(Date.now() - 30 * 24 * 3600 * 1000);

  const [
    [leads30],
    [leadsNew],
    [leadsWon30],
    [apps30],
    [subs],
    [postsLive],
    [posts30],
    [campaignsSent],
    [affActive],
    [paid],
    bySource,
    recent,
  ] = await Promise.all([
    db.select({ n: count() }).from(leads).where(gte(leads.createdAt, since)),
    db.select({ n: count() }).from(leads).where(eq(leads.status, "new")),
    db.select({ n: count() }).from(leads).where(and(eq(leads.status, "converted"), gte(leads.createdAt, since))),
    db.select({ n: count() }).from(affiliateReferrals).where(gte(affiliateReferrals.createdAt, since)),
    db.select({ n: count() }).from(newsletterSubscribers).where(eq(newsletterSubscribers.status, "subscribed")),
    db.select({ n: count() }).from(posts).where(eq(posts.status, "published")),
    db
      .select({ n: count() })
      .from(posts)
      .where(and(eq(posts.status, "published"), gte(posts.publishedAt, since))),
    db.select({ n: count() }).from(newsletterCampaigns).where(eq(newsletterCampaigns.status, "sent")),
    db.select({ n: count() }).from(affiliates).where(eq(affiliates.active, true)),
    db.select({ total: sum(affiliatePayouts.amount) }).from(affiliatePayouts),
    db
      .select({ source: leads.source, n: count() })
      .from(leads)
      .where(gte(leads.createdAt, since))
      .groupBy(leads.source)
      .orderBy(desc(sql`count(*)`))
      .limit(8),
    db
      .select({ id: leads.id, name: leads.name, email: leads.email, source: leads.source, status: leads.status, createdAt: leads.createdAt })
      .from(leads)
      .orderBy(desc(leads.createdAt))
      .limit(6),
  ]);

  const paidTotal = Number(paid?.total ?? 0);

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Kpi label="Leads, last 30 days" value={leads30.n} sub={`${leadsNew.n} still new`} href="/admin/leads" />
        <Kpi label="Leads converted, 30 days" value={leadsWon30.n} href="/admin/leads" />
        <Kpi label="Applications, 30 days" value={apps30.n} sub="From the apply form" href="/admin/affiliates/referrals" />
        <Kpi label="Newsletter subscribers" value={subs.n} href="/admin/marketing/newsletter" />
        <Kpi label="Blog posts published" value={postsLive.n} sub={`${posts30.n} in the last 30 days`} href="/admin/posts" />
        <Kpi label="Newsletters sent" value={campaignsSent.n} href="/admin/marketing/newsletter" />
        <Kpi label="Active affiliates" value={affActive.n} href="/admin/affiliates" />
        <Kpi
          label="Affiliate payouts to date"
          value={paidTotal.toLocaleString("en-SG", { style: "currency", currency: "SGD" })}
          href="/admin/marketing/affiliate-payouts"
        />
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="glass p-6">
          <h2 className="font-display text-lg font-bold mb-4">Leads by source, last 30 days</h2>
          {bySource.length === 0 ? (
            <p className="text-sm text-(--color-muted)">No leads in the last 30 days.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {bySource.map((r) => (
                <li key={r.source ?? "unknown"} className="flex justify-between gap-4">
                  <span className="truncate">{r.source || "Unknown"}</span>
                  <span className="font-mono">{r.n}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="glass p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-lg font-bold">Latest leads</h2>
            <Link href="/admin/leads" className="text-sm text-(--color-cyan) hover:underline">
              All leads →
            </Link>
          </div>
          {recent.length === 0 ? (
            <p className="text-sm text-(--color-muted)">No leads yet.</p>
          ) : (
            <ul className="divide-y divide-white/10 text-sm">
              {recent.map((l) => (
                <li key={l.id} className="py-2 flex justify-between gap-4">
                  <span className="min-w-0">
                    <span className="block truncate">{l.name}</span>
                    <span className="block text-xs text-(--color-muted) truncate">
                      {l.email} · {l.source || "unknown"}
                    </span>
                  </span>
                  <span className="text-xs text-(--color-muted) shrink-0 text-right">
                    {l.status}
                    <br />
                    {l.createdAt.toISOString().slice(0, 10)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { asc, count, desc, eq, max, sql, sum } from "drizzle-orm";
import { db } from "@/db";
import { affiliateReferrals, affiliates } from "@/db/schema";
import { affiliatePayouts } from "@/db/staff-schema";
import { requireStaff } from "@/lib/admin-role";
import { Notice, PageHeading, TextField } from "@/components/admin/StaffForm";

export const dynamic = "force-dynamic";

const PAGE = "/admin/marketing/affiliate-payouts";
function goTo(k: "msg" | "err", text: string): never {
  redirect(`${PAGE}?${k}=${encodeURIComponent(text)}`);
}

const money = (n: number, cur = "SGD") => n.toLocaleString("en-SG", { style: "currency", currency: cur });

export default async function AffiliatePayoutsPage({
  searchParams,
}: {
  searchParams: Promise<{ msg?: string; err?: string }>;
}) {
  await requireStaff(["admin", "marketing"]);
  const { msg, err } = await searchParams;

  const [list, refStats, paidStats, history] = await Promise.all([
    db.select().from(affiliates).orderBy(asc(affiliates.name)),
    db
      .select({
        affiliateId: affiliateReferrals.affiliateId,
        total: count(),
        enrolled: sql<number>`count(*) filter (where ${affiliateReferrals.status} = 'enrolled')`,
      })
      .from(affiliateReferrals)
      .groupBy(affiliateReferrals.affiliateId),
    db
      .select({
        affiliateId: affiliatePayouts.affiliateId,
        paid: sum(affiliatePayouts.amount),
        paidReferrals: sum(affiliatePayouts.referralCount),
        last: max(affiliatePayouts.paidAt),
      })
      .from(affiliatePayouts)
      .groupBy(affiliatePayouts.affiliateId),
    db
      .select({
        id: affiliatePayouts.id,
        amount: affiliatePayouts.amount,
        currency: affiliatePayouts.currency,
        referralCount: affiliatePayouts.referralCount,
        reference: affiliatePayouts.reference,
        notes: affiliatePayouts.notes,
        paidAt: affiliatePayouts.paidAt,
        createdBy: affiliatePayouts.createdBy,
        name: affiliates.name,
        code: affiliates.code,
      })
      .from(affiliatePayouts)
      .innerJoin(affiliates, eq(affiliates.id, affiliatePayouts.affiliateId))
      .orderBy(desc(affiliatePayouts.paidAt))
      .limit(100),
  ]);

  const refBy = new Map(refStats.map((r) => [r.affiliateId, r]));
  const paidBy = new Map(paidStats.map((p) => [p.affiliateId, p]));
  const today = new Date().toISOString().slice(0, 10);

  async function record(formData: FormData) {
    "use server";
    const s = await requireStaff(["admin", "marketing"]);
    const affiliateId = Number(formData.get("affiliateId"));
    const amount = Number(String(formData.get("amount") ?? "").replace(/[, ]/g, ""));
    const referralCount = Number(formData.get("referralCount") || 0);
    const currency = String(formData.get("currency") ?? "SGD").toUpperCase().trim() || "SGD";
    const paidOn = String(formData.get("paidAt") ?? "").trim();
    if (!Number.isInteger(affiliateId) || affiliateId <= 0) goTo("err", "Choose an affiliate.");
    if (!Number.isFinite(amount) || amount <= 0) goTo("err", "Enter an amount above zero.");
    if (!Number.isInteger(referralCount) || referralCount < 0) goTo("err", "Referrals paid must be a whole number.");
    if (!/^[A-Z]{3}$/.test(currency)) goTo("err", "Currency must be a 3-letter code, e.g. SGD.");
    const paidAt = paidOn ? new Date(`${paidOn}T00:00:00+08:00`) : new Date();
    if (Number.isNaN(paidAt.getTime())) goTo("err", "The payment date is not valid.");
    await db.insert(affiliatePayouts).values({
      affiliateId,
      amount: amount.toFixed(2),
      currency,
      referralCount,
      reference: String(formData.get("reference") ?? "").trim() || null,
      notes: String(formData.get("notes") ?? "").trim() || null,
      paidAt,
      createdBy: s.email,
    });
    revalidatePath(PAGE);
    revalidatePath("/admin/marketing");
    goTo("msg", `Payout of ${money(amount, currency)} recorded.`);
  }

  async function remove(formData: FormData) {
    "use server";
    await requireStaff(["admin"]);
    const id = Number(formData.get("id"));
    if (!Number.isInteger(id)) return;
    await db.delete(affiliatePayouts).where(eq(affiliatePayouts.id, id));
    revalidatePath(PAGE);
    goTo("msg", "Payout deleted.");
  }

  return (
    <div className="space-y-10">
      <Notice msg={msg} err={err} />
      <section>
        <PageHeading
          title="Affiliate Payouts"
          description="Commission paid to affiliates for the students they refer. Record each payment here once it has been made."
        />
        <div className="grid lg:grid-cols-[1fr_340px] gap-6 items-start">
          <div className="glass overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-(--color-muted)">
                <tr>
                  <th className="px-4 py-3 font-medium">Affiliate</th>
                  <th className="px-4 py-3 font-medium text-right">Referrals</th>
                  <th className="px-4 py-3 font-medium text-right">Enrolled</th>
                  <th className="px-4 py-3 font-medium text-right">Paid for</th>
                  <th className="px-4 py-3 font-medium text-right">Total paid</th>
                  <th className="px-4 py-3 font-medium">Last paid</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {list.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-6 text-(--color-muted)">
                      No affiliates yet.{" "}
                      <Link href="/admin/affiliates" className="text-(--color-cyan) underline">
                        Add one
                      </Link>
                      .
                    </td>
                  </tr>
                )}
                {list.map((a) => {
                  const r = refBy.get(a.id);
                  const p = paidBy.get(a.id);
                  const enrolled = Number(r?.enrolled ?? 0);
                  const paidFor = Number(p?.paidReferrals ?? 0);
                  return (
                    <tr key={a.id} className={a.active ? "" : "opacity-60"}>
                      <td className="px-4 py-2">
                        <div>{a.name}</div>
                        <div className="text-xs font-mono text-(--color-muted)">{a.code}</div>
                      </td>
                      <td className="px-4 py-2 text-right font-mono">{r?.total ?? 0}</td>
                      <td className="px-4 py-2 text-right font-mono">{enrolled}</td>
                      <td className={`px-4 py-2 text-right font-mono ${enrolled > paidFor ? "text-amber-300" : ""}`}>
                        {paidFor}
                      </td>
                      <td className="px-4 py-2 text-right font-mono">{money(Number(p?.paid ?? 0))}</td>
                      <td className="px-4 py-2 text-(--color-muted)">{p?.last ? p.last.toISOString().slice(0, 10) : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p className="px-4 py-3 text-xs text-(--color-muted) border-t border-white/10">
              &quot;Paid for&quot; in amber means more students have enrolled than have been paid for.
            </p>
          </div>

          <form action={record} className="glass p-5 space-y-4">
            <h3 className="font-semibold">Record a payout</h3>
            <label className="block">
              <span className="kicker block mb-2">Affiliate</span>
              <select
                name="affiliateId"
                required
                defaultValue=""
                className="w-full px-4 py-3 bg-white/3 border border-white/10 rounded-lg focus:outline-none focus:border-(--color-cyan)"
              >
                <option value="" disabled>
                  Choose…
                </option>
                {list.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.code})
                  </option>
                ))}
              </select>
            </label>
            <div className="grid grid-cols-[1fr_90px] gap-3">
              <TextField name="amount" label="Amount" placeholder="500.00" required />
              <TextField name="currency" label="Currency" defaultValue="SGD" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <TextField name="referralCount" label="Students paid for" type="number" defaultValue="1" />
              <TextField name="paidAt" label="Paid on" type="date" defaultValue={today} />
            </div>
            <TextField name="reference" label="Payment reference" placeholder="Bank transfer ref" />
            <TextField name="notes" label="Notes" />
            <button className="btn-primary w-full">Record payout</button>
          </form>
        </div>
      </section>

      <section>
        <PageHeading title="Payout history" />
        <div className="glass overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-(--color-muted)">
              <tr>
                <th className="px-4 py-3 font-medium">Paid on</th>
                <th className="px-4 py-3 font-medium">Affiliate</th>
                <th className="px-4 py-3 font-medium text-right">Amount</th>
                <th className="px-4 py-3 font-medium text-right">Students</th>
                <th className="px-4 py-3 font-medium">Reference</th>
                <th className="px-4 py-3 font-medium hidden md:table-cell">Recorded by</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {history.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-6 text-(--color-muted)">
                    No payouts recorded yet.
                  </td>
                </tr>
              )}
              {history.map((h) => (
                <tr key={h.id}>
                  <td className="px-4 py-2 whitespace-nowrap">{h.paidAt.toISOString().slice(0, 10)}</td>
                  <td className="px-4 py-2">
                    {h.name} <span className="text-xs font-mono text-(--color-muted)">{h.code}</span>
                  </td>
                  <td className="px-4 py-2 text-right font-mono">{money(Number(h.amount), h.currency)}</td>
                  <td className="px-4 py-2 text-right font-mono">{h.referralCount}</td>
                  <td className="px-4 py-2 text-(--color-text)">
                    {h.reference ?? ""}
                    {h.notes ? <div className="text-xs text-(--color-muted)">{h.notes}</div> : null}
                  </td>
                  <td className="px-4 py-2 text-(--color-muted) hidden md:table-cell">{h.createdBy ?? ""}</td>
                  <td className="px-4 py-2 text-right">
                    <form action={remove}>
                      <input type="hidden" name="id" value={h.id} />
                      <button className="text-xs text-red-300 hover:underline">Delete</button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

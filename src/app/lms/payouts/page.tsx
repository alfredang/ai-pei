import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { classes, teacherPayouts } from "@/db/schema";
import { formatDate, formatMoney, requirePortalUser } from "@/lib/lms";

export const metadata = { title: "Payouts" };

export default async function PayoutsPage() {
  const user = await requirePortalUser("/lms/payouts");
  const list = await db
    .select({ p: teacherPayouts, runCode: classes.runCode, classTitle: classes.title })
    .from(teacherPayouts)
    .leftJoin(classes, eq(classes.id, teacherPayouts.classId))
    .where(eq(teacherPayouts.userId, user.id))
    .orderBy(desc(teacherPayouts.createdAt));
  const sum = (status: string) => {
    const m = new Map<string, number>();
    for (const r of list) if (r.p.status === status) m.set(r.p.currency, (m.get(r.p.currency) ?? 0) + r.p.amountCents);
    return [...m].map(([cur, cents]) => formatMoney(cents, cur)).join(" + ") || formatMoney(0);
  };

  return (
    <div className="grid gap-4">
      <div>
        <h1 className="font-display text-[clamp(1.4rem,2.3vw,1.9rem)] font-bold">Payouts</h1>
        <p className="text-(--color-muted)">Teaching fees recorded by the academy, by class.</p>
      </div>
      <section className="portal-panel p-5 flex flex-wrap gap-8">
        <div>
          <div className="text-sm text-(--color-muted)">Pending</div>
          <div className="font-display text-2xl font-bold">{sum("pending")}</div>
        </div>
        <div>
          <div className="text-sm text-(--color-muted)">Paid</div>
          <div className="font-display text-2xl font-bold">{sum("paid")}</div>
        </div>
      </section>
      <section className="portal-panel overflow-x-auto">
        {list.length === 0 ? (
          <p className="p-5 text-(--color-muted)">No payouts recorded yet.</p>
        ) : (
          <table className="portal-table">
            <thead><tr><th>Class</th><th>Description</th><th className="text-right">Amount</th><th>Status</th><th>Reference</th></tr></thead>
            <tbody>
              {list.map(({ p, runCode, classTitle }) => (
                <tr key={p.id}>
                  <td className="max-w-[18rem] truncate">{runCode ? <><span className="font-mono">{runCode}</span> {classTitle ?? ""}</> : ""}</td>
                  <td className="max-w-[20rem] truncate">{p.description}</td>
                  <td className="text-right whitespace-nowrap">{formatMoney(p.amountCents, p.currency)}</td>
                  <td>
                    <span className={`status-text ${p.status === "paid" ? "status-ok" : "status-warn"}`}>{p.status === "paid" ? "● Paid" : "◐ Pending"}</span>
                    {p.status === "paid" && p.paidOn && <div className="text-xs text-(--color-muted)">{formatDate(p.paidOn)}</div>}
                  </td>
                  <td className="font-mono text-sm">{p.reference ?? ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}

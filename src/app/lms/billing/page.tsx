import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { classes, courses, invoices } from "@/db/schema";
import { formatDate, formatMoney, requirePortalUser } from "@/lib/lms";

export const metadata = { title: "Invoices" };

const STATUS: Record<string, { cls: string; label: string }> = {
  paid: { cls: "status-ok", label: "● Paid" },
  unpaid: { cls: "status-warn", label: "◐ Unpaid" },
  void: { cls: "status-muted", label: "○ Void" },
};

export default async function BillingPage() {
  const user = await requirePortalUser("/lms/billing");
  const list = await db
    .select({ i: invoices, runCode: classes.runCode, courseTitle: courses.title })
    .from(invoices)
    .leftJoin(classes, eq(classes.id, invoices.classId))
    .leftJoin(courses, eq(courses.id, classes.courseId))
    .where(eq(invoices.userId, user.id))
    .orderBy(desc(invoices.issuedOn), desc(invoices.id));
  const outstanding = list.filter((r) => r.i.status === "unpaid");
  const owed = new Map<string, number>();
  for (const r of outstanding) owed.set(r.i.currency, (owed.get(r.i.currency) ?? 0) + r.i.amountCents);

  return (
    <div className="grid gap-4">
      <div>
        <h1 className="page-title">Invoices</h1>
        <p className="text-(--color-muted)">
          Your invoices and payments. For billing questions, write to the academy and quote the invoice number.
        </p>
      </div>
      {outstanding.length > 0 && (
        <p className="portal-panel p-4">
          <span className="status-text status-warn">Outstanding: {[...owed].map(([cur, cents]) => formatMoney(cents, cur)).join(" + ")}</span>
          <span className="text-(--color-muted)"> across {outstanding.length} unpaid {outstanding.length === 1 ? "invoice" : "invoices"}.</span>
        </p>
      )}
      <section className="portal-panel overflow-x-auto">
        {list.length === 0 ? (
          <p className="p-5 text-(--color-muted)">No invoices yet.</p>
        ) : (
          <table className="portal-table">
            <thead>
              <tr><th>Invoice no.</th><th>Date</th><th>Course</th><th>Description</th><th className="text-right">Amount</th><th>Status</th><th className="text-right">Document</th></tr>
            </thead>
            <tbody>
              {list.map(({ i, runCode, courseTitle }) => (
                <tr key={i.id}>
                  <td className="font-mono">{i.invoiceNo}</td>
                  <td>{formatDate(i.issuedOn)}</td>
                  <td className="max-w-[18rem] truncate">{courseTitle ? `${courseTitle}${runCode ? ` (${runCode})` : ""}` : ""}</td>
                  <td className="max-w-[18rem] truncate">{i.description}</td>
                  <td className="text-right whitespace-nowrap">{formatMoney(i.amountCents, i.currency)}</td>
                  <td>
                    <span className={`status-text ${STATUS[i.status]?.cls ?? "status-muted"}`}>{STATUS[i.status]?.label ?? i.status}</span>
                    {i.status === "paid" && i.paidOn && <div className="text-xs text-(--color-muted)">{formatDate(i.paidOn)}</div>}
                  </td>
                  <td className="text-right whitespace-nowrap">
                    <Link href={`/lms/billing/${i.id}`} className="portal-btn-sm">View</Link>
                    <a href={`/api/lms/document/invoice/${i.id}`} download className="portal-btn-ghost ml-2">Download PDF</a>
                    {i.documentUrl && (
                      <a href={i.documentUrl} target="_blank" rel="noopener noreferrer" className="portal-btn-ghost ml-2">Attachment</a>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}

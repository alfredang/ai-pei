import Link from "next/link";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { invoices } from "@/db/schema";
import { formatDate, formatMoney, requirePortalUser } from "@/lib/lms";

export const metadata = { title: "Receipts" };

/** A receipt for each of the student's paid invoices. */
export default async function ReceiptsPage() {
  const user = await requirePortalUser("/lms/receipts");
  const list = await db
    .select()
    .from(invoices)
    .where(and(eq(invoices.userId, user.id), eq(invoices.status, "paid")))
    .orderBy(desc(invoices.paidOn), desc(invoices.id));

  return (
    <div className="grid gap-4">
      <div>
        <h1 className="page-title">Receipts</h1>
        <p className="text-(--color-muted)">A receipt for each payment received. Open it to print or save it as a PDF.</p>
      </div>
      <section className="portal-panel overflow-x-auto">
        {list.length === 0 ? (
          <p className="p-5 text-(--color-muted)">No receipts yet. A receipt appears here once a payment is recorded.</p>
        ) : (
          <table className="portal-table">
            <thead><tr><th>Invoice no.</th><th>Paid on</th><th>Description</th><th className="text-right">Amount</th><th className="text-right">Receipt</th></tr></thead>
            <tbody>
              {list.map((i) => (
                <tr key={i.id}>
                  <td className="font-mono">{i.invoiceNo}</td>
                  <td>{i.paidOn ? formatDate(i.paidOn) : ""}</td>
                  <td className="max-w-[26rem] truncate">{i.description}</td>
                  <td className="text-right whitespace-nowrap">{formatMoney(i.amountCents, i.currency)}</td>
                  <td className="text-right whitespace-nowrap">
                    <Link href={`/lms/receipts/${i.id}`} className="portal-btn-ghost">View</Link>
                    <a href={`/api/lms/document/receipt/${i.id}`} download className="portal-btn-sm ml-2">Download PDF</a>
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

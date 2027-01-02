import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { classes, courses, invoices, users } from "@/db/schema";
import { ORG_LEGAL_NAME, ORG_UEN, canSeeIdentity } from "@/lib/attendance-sheet";
import { formatDate, formatMoney, requirePortalUser } from "@/lib/lms";
import { getCompanyContact } from "@/lib/site-settings";
import { PrintButton } from "@/components/portal/PrintButton";

/**
 * A student's invoice, or the receipt of a paid one, for printing or saving as
 * PDF. Only the student it belongs to and the Admin or Principal can open it.
 */
export async function BillingDocument({ id, kind }: { id: string; kind: "invoice" | "receipt" }) {
  const back = kind === "invoice" ? "/lms/billing" : "/lms/receipts";
  const user = await requirePortalUser(`${back}/${id}`);
  const n = Number(id);
  if (!Number.isInteger(n) || n < 1) notFound();
  const [row] = await db
    .select({ i: invoices, name: users.name, email: users.email, runCode: classes.runCode, courseTitle: courses.title })
    .from(invoices)
    .innerJoin(users, eq(users.id, invoices.userId))
    .leftJoin(classes, eq(classes.id, invoices.classId))
    .leftJoin(courses, eq(courses.id, classes.courseId))
    .where(eq(invoices.id, n))
    .limit(1);
  if (!row || (row.i.userId !== user.id && !canSeeIdentity(user.roles))) notFound();
  const { i } = row;
  if (kind === "receipt" && i.status !== "paid") notFound();
  const contact = await getCompanyContact();
  const amount = formatMoney(i.amountCents, i.currency);
  const details: [string, string][] = [
    [kind === "invoice" ? "Invoice no." : "Receipt for invoice", i.invoiceNo],
    ["Invoice date", formatDate(i.issuedOn)],
    ...(kind === "invoice" && i.dueOn ? ([["Due date", formatDate(i.dueOn)]] as [string, string][]) : []),
    ...(kind === "receipt" && i.paidOn ? ([["Paid on", formatDate(i.paidOn)]] as [string, string][]) : []),
    ["Status", i.status === "paid" ? "Paid" : i.status === "void" ? "Void" : "Unpaid"],
  ];

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap justify-between gap-3 print:hidden">
        <Link href={back} className="portal-btn-ghost">← Back</Link>
        <div className="flex gap-2">
          <a href={`/api/lms/document/${kind}/${i.id}`} download className="portal-btn-ghost">Download PDF</a>
          <PrintButton label="Print" />
        </div>
      </div>
      <article className="mx-auto grid w-full max-w-3xl gap-6 rounded-xl bg-[#fff] p-8 text-[#16233a] print:max-w-none print:p-0">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-lg font-bold">{ORG_LEGAL_NAME}</p>
            <p className="text-sm">UEN {ORG_UEN}</p>
            <p className="max-w-xs text-sm">{contact.address}</p>
          </div>
          <p className="text-2xl font-bold uppercase">{kind}</p>
        </header>
        <div className="flex flex-wrap justify-between gap-4 text-sm">
          <div>
            <p className="font-semibold">{kind === "invoice" ? "Bill to" : "Received from"}</p>
            <p>{row.name}</p>
            <p>{row.email}</p>
          </div>
          <dl className="grid grid-cols-[auto_auto] gap-x-4 gap-y-1">
            {details.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="font-semibold">{k}</dt>
                <dd className="text-right">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-[#16233a] text-left">
              <th className="py-2">Description</th>
              <th className="py-2 text-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-[#d5dbe6]">
              <td className="py-3 pr-4">
                {i.description}
                {row.courseTitle && <div>{row.courseTitle}{row.runCode ? ` (${row.runCode})` : ""}</div>}
              </td>
              <td className="py-3 text-right whitespace-nowrap">{amount}</td>
            </tr>
            <tr>
              <td className="py-3 text-right font-bold">{kind === "invoice" ? "Total" : "Amount received"}</td>
              <td className="py-3 text-right font-bold whitespace-nowrap">{amount}</td>
            </tr>
          </tbody>
        </table>
      </article>
    </div>
  );
}

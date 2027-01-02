import { like, sql } from "drizzle-orm";
import { db } from "@/db";
import { invoices } from "@/db/schema";

/**
 * Next invoice number, TC<YY>-<MMDD>-<seq> in Singapore time (as on the
 * academy's invoices, e.g. TC25-0827-30). Shared by every invoice writer
 * (class billing, student contracts); the unique index on invoice_no is the
 * final guard, so callers retry on a conflict.
 */
/** TC<yy>-<mmdd>-<n> for invoices raised here; QuickBooks student invoices use PEI (src/lib/quickbooks-invoices.ts). */
export async function nextInvoiceNo(base: "TC" | "PEI" = "TC"): Promise<string> {
  const d = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Singapore" }); // YYYY-MM-DD
  const prefix = `${base}${d.slice(2, 4)}-${d.slice(5, 7)}${d.slice(8, 10)}-`;
  const [row] = await db
    .select({ n: sql<number>`coalesce(max(nullif(regexp_replace(substring(${invoices.invoiceNo} from ${prefix.length + 1}::int), '[^0-9]', '', 'g'), '')::int), 0)::int` })
    .from(invoices)
    .where(like(invoices.invoiceNo, `${prefix}%`));
  return `${prefix}${(row?.n ?? 0) + 1}`;
}

export const INVOICE_STATUSES = ["unpaid", "paid", "void"] as const;

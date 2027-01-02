import { eq } from "drizzle-orm";
import { db } from "@/db";
import { certificates, invoices } from "@/db/schema";
import { canSeeIdentity } from "@/lib/attendance-sheet";
import { renderCertificatePdf } from "@/lib/certificate-pdf";
import { chromiumPath, selfOrigin } from "@/lib/contract-pdf";
import { qboInvoicePdf, qboReceiptPdf } from "@/lib/quickbooks";
import { getCurrentUser } from "@/lib/session";

export const dynamic = "force-dynamic";

/** Print an /lms page as the signed-in user sees it, with only their portal cookies, sent to this server alone. */
async function renderOwnPage(req: Request, path: string): Promise<Buffer> {
  const puppeteer = (await import("puppeteer-core")).default;
  const browser = await puppeteer.launch({
    executablePath: chromiumPath(),
    headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu", "--font-render-hinting=none"],
  });
  try {
    const page = await browser.newPage();
    const url = `${selfOrigin()}${path}`;
    const cookies = (req.headers.get("cookie") ?? "")
      .split(";")
      .map((c) => c.trim())
      .filter((c) => /^(ti_admin_session|ti_role|ti_view)=/.test(c))
      .map((c) => ({ name: c.slice(0, c.indexOf("=")), value: c.slice(c.indexOf("=") + 1), url }));
    if (cookies.length) await page.setCookie(...cookies);
    const res = await page.goto(url, { waitUntil: "networkidle0", timeout: 60_000 });
    if (!res || !res.ok() || new URL(page.url()).pathname !== path) throw new Error(`the page answered ${res?.status() ?? "nothing"}`);
    await page.emulateMediaType("print");
    return Buffer.from(await page.pdf({ format: "A4", printBackground: true, margin: { top: "16mm", bottom: "16mm", left: "14mm", right: "14mm" } }));
  } finally {
    await browser.close();
  }
}

/**
 * A student's own invoice, receipt or certificate as a PDF download (a signed contract is /api/contracts/<id>/pdf).
 * Only the owner, or the Admin or Principal, gets it; anything else is a 404.
 */
export async function GET(req: Request, { params }: { params: Promise<{ kind: string; id: string }> }) {
  const { kind, id } = await params;
  const user = await getCurrentUser();
  if (!user) return new Response("Sign in to download this document.", { status: 401 });
  const n = Number(id);
  const staff = canSeeIdentity(user.roles);
  const notFound = new Response("Not found", { status: 404 });
  if (!Number.isInteger(n) || n < 1) return notFound;

  try {
    let name: string;
    let pdf: Buffer;
    if (kind === "certificate") {
      const [row] = await db.select().from(certificates).where(eq(certificates.id, n)).limit(1);
      if (!row || (row.userId !== user.id && !staff)) return notFound;
      name = `Certificate-${row.certNo}`;
      pdf = await renderCertificatePdf(n);
    } else if (kind === "invoice" || kind === "receipt") {
      const [row] = await db.select().from(invoices).where(eq(invoices.id, n)).limit(1);
      if (!row || (row.userId !== user.id && !staff) || (kind === "receipt" && row.status !== "paid")) return notFound;
      name = `${kind === "invoice" ? "Invoice" : "Receipt"}-${row.invoiceNo}`;
      // QuickBooks' own PDF when the invoice is there; the portal's page otherwise.
      const official = row.qboInvoiceId
        ? await (kind === "invoice" ? qboInvoicePdf(row.qboInvoiceId) : qboReceiptPdf(row.qboInvoiceId)).catch((err) => {
            console.error(`[documents] QuickBooks ${kind} ${n}:`, err instanceof Error ? err.message : err);
            return null;
          })
        : null;
      pdf = official ?? (await renderOwnPage(req, `/lms/${kind === "invoice" ? "billing" : "receipts"}/${n}`));
    } else {
      return notFound;
    }
    return new Response(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${name.replace(/[^A-Za-z0-9._-]+/g, "-")}.pdf"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    console.error(`[documents] ${kind} ${n}:`, err instanceof Error ? err.message : err);
    return new Response("The PDF could not be made just now. Open the document and use Print or save as PDF.", { status: 500 });
  }
}

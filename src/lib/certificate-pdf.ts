/**
 * A certificate as a PDF, for the module certificate email: the certificate page
 * itself (/certificate-view/<id>/<exp>.<sig>, as the mobile app opens it), printed
 * by headless Chromium on letter landscape, as the page's own @page rule sets.
 */
import { certificateViewPath } from "@/lib/mobile-auth";
import { chromiumPath, selfOrigin } from "@/lib/contract-pdf";

export async function renderCertificatePdf(certId: number): Promise<Buffer> {
  const puppeteer = (await import("puppeteer-core")).default;
  const browser = await puppeteer.launch({
    executablePath: chromiumPath(),
    headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu", "--font-render-hinting=none"],
  });
  try {
    const page = await browser.newPage();
    const res = await page.goto(`${selfOrigin()}${certificateViewPath(certId)}`, { waitUntil: "networkidle0", timeout: 60_000 });
    if (!res || !res.ok()) throw new Error(`certificate page answered ${res?.status() ?? "nothing"}`);
    await page.emulateMediaType("print");
    return Buffer.from(await page.pdf({ preferCSSPageSize: true, printBackground: true }));
  } finally {
    await browser.close();
  }
}

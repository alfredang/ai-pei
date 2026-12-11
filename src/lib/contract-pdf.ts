/**
 * The signed PEI-Student Contract as a PDF: filed in Google Drive and emailed.
 *
 * The PDF is the contract page itself, printed by headless Chromium from a
 * short-lived signed link (/contract-view/<id>/<exp>.<sig>), so it carries the
 * regulator's clause wording exactly as the student read it. Chromium comes
 * from the system (the Docker image installs Alpine's `chromium`); locally it
 * is Google Chrome, or CHROMIUM_PATH.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { studentContracts } from "@/db/schema";
import { loadContract, normaliseContract } from "@/lib/contracts";
import { fileContractInDrive } from "@/lib/drive-contracts";
import { sendSystemEmail } from "@/lib/email";
import { renderEmailTemplate } from "@/lib/email-templates";
import { formatDate } from "@/lib/lms";

/** The academy's copies of every signed contract (owner, 11 Dec 2026): the Principal and Admissions. */
export const SIGNED_CONTRACT_CC = ["angch@tertiaryinfotech.com", "tansc@tertiaryinfotech.com"];

const VIEW_TTL_SEC = 5 * 60;

function sign(payload: string): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET is required to sign contract links");
  return crypto.createHmac("sha256", secret).update(payload).digest("base64url");
}

/** "<exp>.<sig>" for a payload: the dot keeps the path out of the public pages' ".html" redirect. */
export function mintLinkToken(payload: string, ttlSec: number): string {
  const exp = Math.floor(Date.now() / 1000) + ttlSec;
  return `${exp}.${sign(`${payload}.${exp}`)}`;
}

export function linkTokenValid(payload: string, token: string): boolean {
  const [exp, sig, ...rest] = token.split(".");
  if (!exp || !sig || rest.length) return false;
  const expiresAt = Number(exp);
  if (!Number.isFinite(expiresAt) || expiresAt < Date.now() / 1000) return false;
  let expected: string;
  try {
    expected = sign(`${payload}.${exp}`);
  } catch {
    return false;
  }
  return sig.length === expected.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
}

export function contractViewToken(contractId: number): string {
  return mintLinkToken(`contract-view.${contractId}`, VIEW_TTL_SEC);
}

export function contractViewValid(contractId: number, token: string): boolean {
  return Number.isInteger(contractId) && linkTokenValid(`contract-view.${contractId}`, token);
}

function chromiumPath(): string {
  const candidates = [
    process.env.CHROMIUM_PATH,
    "/usr/bin/chromium-browser",
    "/usr/bin/chromium",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ].filter((p): p is string => Boolean(p));
  const found = candidates.find((p) => fs.existsSync(p));
  if (!found) throw new Error("No Chromium found to print the contract PDF (set CHROMIUM_PATH)");
  return found;
}

/** The server's own address: the page is fetched over loopback, never through the public proxy. */
function selfOrigin(): string {
  return process.env.CONTRACT_RENDER_ORIGIN || `http://127.0.0.1:${process.env.PORT || 3068}`;
}

/** Print one contract to an A4 PDF. */
export async function renderContractPdf(contractId: number): Promise<Buffer> {
  const puppeteer = (await import("puppeteer-core")).default;
  const browser = await puppeteer.launch({
    executablePath: chromiumPath(),
    headless: true,
    // The container has no user namespaces for Chromium's sandbox, and a small /dev/shm.
    args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu", "--font-render-hinting=none"],
  });
  try {
    const page = await browser.newPage();
    const url = `${selfOrigin()}/contract-view/${contractId}/${contractViewToken(contractId)}`;
    const res = await page.goto(url, { waitUntil: "networkidle0", timeout: 60_000 });
    if (!res || !res.ok()) throw new Error(`contract page answered ${res?.status() ?? "nothing"}`);
    await page.emulateMediaType("print");
    const pdf = await page.pdf({ format: "A4", printBackground: true, preferCSSPageSize: true });
    return Buffer.from(pdf);
  } finally {
    await browser.close();
  }
}

/**
 * After the student signs: print the contract to PDF once, file it in Google
 * Drive (class folder → Student Contracts) and email it to the student, copied
 * to the academy. The PDF only passes through memory. Never throws: each step's
 * failure is logged and reported.
 */
export async function deliverSignedContract(contractId: number, origin: string): Promise<{ filed: boolean; emailed: boolean }> {
  const row = await loadContract(contractId);
  if (!row || row.contract.status !== "signed") return { filed: false, emailed: false };
  const { contract, cls, course, student } = row;
  let pdf: Buffer;
  try {
    pdf = await renderContractPdf(contractId);
  } catch (err) {
    console.error(`[contracts] PDF of ${contract.contractNo} failed:`, err instanceof Error ? err.message : err);
    return { filed: false, emailed: false };
  }
  const signedIso = contract.signedAt ? contract.signedAt.toLocaleDateString("en-CA", { timeZone: "Asia/Singapore" }) : "";
  const fileName = `${contract.contractNo} - ${student.name} - signed ${signedIso}.pdf`.replace(/[\\/:*?"<>|]/g, "-");

  let filed = false;
  try {
    const url = await fileContractInDrive({ course, cls, fileName, pdf });
    // Keep the Drive link on the (frozen) contract: re-read so only this field changes.
    const fresh = await loadContract(contractId);
    if (fresh) {
      await db
        .update(studentContracts)
        .set({ data: { ...normaliseContract(fresh.contract.data), signedPdfUrl: url } })
        .where(eq(studentContracts.id, contractId));
    }
    filed = true;
    console.log(`[contracts] ${contract.contractNo} filed in Google Drive`);
  } catch (err) {
    console.error(`[contracts] ${contract.contractNo} Drive filing failed:`, err instanceof Error ? err.message : err);
  }

  let emailed = false;
  try {
    const { subject, html } = await renderEmailTemplate("student_contract_signed", {
      NAME: student.name,
      COURSE: course.title,
      CLASS: cls.runCode,
      CONTRACT_NO: contract.contractNo,
      SIGNED_DATE: signedIso ? formatDate(signedIso) : "",
      CONTRACT_URL: `${origin}/lms/contracts/${contractId}`,
    });
    await sendSystemEmail({
      to: student.email,
      cc: SIGNED_CONTRACT_CC.filter((e) => e.toLowerCase() !== student.email.toLowerCase()),
      subject,
      html,
      attachments: [{ filename: fileName, content: pdf, contentType: "application/pdf" }],
    });
    emailed = true;
    console.log(`[contracts] ${contract.contractNo} emailed with PDF (${pdf.length} bytes)`);
  } catch (err) {
    console.error(`[contracts] ${contract.contractNo} email failed:`, err instanceof Error ? err.message : err);
  }
  return { filed, emailed };
}

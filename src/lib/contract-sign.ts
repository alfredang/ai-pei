/**
 * Signing a released PEI-Student Contract. Two doors, one rule: the LMS page
 * (/lms/contracts/<id>, after sign-in) and the private link
 * (/contract-sign/<id>/<exp>.<sig>, no sign-in; owner, 11 Dec 2026), which the
 * academy sends to the student. Whoever holds the private link can read the
 * contract, with the ID number, and sign it: it expires, shows nothing once the
 * contract is signed, and dies when the contract is voided or released afresh.
 */
import { after } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { studentContracts } from "@/db/schema";
import { validateSignature } from "@/lib/attendance";
import { certificateSignatory } from "@/lib/certificates";
import { deliverSignedContract, linkTokenValid, mintLinkToken } from "@/lib/contract-pdf";
import { loadContract, normaliseContract } from "@/lib/contracts";
import { formatDate, todaySgt } from "@/lib/lms";
import { invoiceSignedContract } from "@/lib/quickbooks-invoices";

export const SIGN_LINK_DAYS = 14;

type LinkContract = { id: number; userId: number; sentAt: Date | null };

// sentAt is cleared when a void contract is reopened, so a link to the earlier release stops working.
const payload = (c: LinkContract) => `contract-sign.${c.id}.${c.userId}.${c.sentAt?.getTime() ?? 0}`;

/** Path of the private signing link, valid for SIGN_LINK_DAYS from now. */
export function contractSignPath(c: LinkContract): string {
  return `/contract-sign/${c.id}/${mintLinkToken(payload(c), SIGN_LINK_DAYS * 24 * 60 * 60)}`;
}

/** The released or signed contract a private link opens; null when the link is wrong, expired or withdrawn. */
export async function contractForSignLink(id: string, token: string) {
  const contractId = Number(id);
  if (!Number.isInteger(contractId) || contractId < 1) return null;
  const row = await loadContract(contractId);
  if (!row || !linkTokenValid(payload(row.contract), token)) return null;
  return row.contract.status === "sent" || row.contract.status === "signed" ? row : null;
}

export const SIGN_ERRORS: Record<string, string> = {
  acknowledge: "Please tick both boxes to confirm you have read the Advisory Note (Form 12) and agree to the contract.",
  name: "Type your full name as in your NRIC, FIN or passport.",
  signature: "We could not read your signature. Please sign again inside the box.",
  closed: "This contract can no longer be signed. Please contact the academy.",
};

/** Sign a released contract for its student. Returns a SIGN_ERRORS key, or null when signed. */
export async function signContract(contractId: number, userId: number, formData: FormData, origin: string): Promise<string | null> {
  if (formData.get("form12") !== "on" || formData.get("agree") !== "on") return "acknowledge";
  const name = String(formData.get("signedName") ?? "").trim().slice(0, 255);
  if (name.length < 2) return "name";
  const image = validateSignature(formData.get("signature"));
  if (!image) return "signature";
  const now = new Date();
  const today = formatDate(todaySgt());
  // The Principal countersigns for the PEI as the student signs (owner's rule, 11 Dec 2026).
  const principal = await certificateSignatory();
  // Only the student's own released contract can be signed, and only once.
  const [done] = await db
    .update(studentContracts)
    .set({
      status: "signed",
      studentSignature: image,
      signedName: name,
      signedAt: now,
      form12AcknowledgedAt: now,
      // The contract is dated the day it is signed: the cooling-off period runs from that date.
      data: {
        ...normaliseContract((await loadContract(contractId))?.contract.data),
        contractDate: today,
        ...(principal.name ? { peiSignatory: principal.name, peiTitle: principal.title } : {}),
        peiSignature: principal.signatureUrl,
        peiSignedDate: today,
      },
      updatedAt: now,
    })
    .where(and(eq(studentContracts.id, contractId), eq(studentContracts.userId, userId), eq(studentContracts.status, "sent")))
    .returning({ id: studentContracts.id });
  if (!done) return "closed";
  // After the response (printing takes a few seconds): the PDF is filed in Google Drive and emailed,
  // and, with Auto invoice on, QuickBooks invoices the Schedule B fees (QuickBooks Invoice Subflow).
  after(async () => {
    await deliverSignedContract(contractId, origin);
    await invoiceSignedContract(contractId, { auto: true });
  });
  return null;
}

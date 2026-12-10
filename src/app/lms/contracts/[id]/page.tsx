import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { studentContracts } from "@/db/schema";
import { validateSignature } from "@/lib/attendance";
import { ORG_LEGAL_NAME, ORG_UEN, canSeeIdentity } from "@/lib/attendance-sheet";
import { certificateSignatory } from "@/lib/certificates";
import { deliverSignedContract } from "@/lib/contract-pdf";
import { loadContract, normaliseContract } from "@/lib/contracts";
import { requestOrigin } from "@/lib/request-origin";
import { formatDate, requirePortalUser, todaySgt } from "@/lib/lms";
import { getCompanyContact, getSiteBrand } from "@/lib/site-settings";
import { ContractDocument } from "@/components/portal/ContractDocument";
import { PrintButton } from "@/components/portal/PrintButton";
import { SignaturePad } from "@/components/portal/SignaturePad";

export const metadata = { title: "Student contract" };

/**
 * The PEI-Student Contract with the Form 12 Advisory Note: the student reads
 * it, acknowledges Form 12 and signs; anyone allowed prints it or saves a PDF.
 * Only the student it belongs to (once released) and the Admin or Principal
 * can open it: it carries the student's identity document number.
 */
export default async function ContractPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ err?: string; signed?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const path = `/lms/contracts/${id}`;
  const user = await requirePortalUser(path);
  const row = await loadContract(Number(id));
  if (!row) notFound();
  const { contract, cls, student } = row;
  const owner = contract.userId === user.id;
  const staff = canSeeIdentity(user.roles);
  if (!staff && !(owner && (contract.status === "sent" || contract.status === "signed"))) notFound();

  const [brand, contact] = await Promise.all([getSiteBrand(), getCompanyContact()]);
  const data = normaliseContract(contract.data);
  const signed =
    contract.status === "signed" && contract.signedAt
      ? { name: contract.signedName ?? student.name, image: contract.studentSignature, date: formatDate(contract.signedAt.toLocaleDateString("en-CA", { timeZone: "Asia/Singapore" })) }
      : null;
  const canSign = owner && contract.status === "sent";

  async function sign(formData: FormData) {
    "use server";
    const me = await requirePortalUser(path);
    const contractId = Number(id);
    const name = String(formData.get("signedName") ?? "").trim().slice(0, 255);
    if (formData.get("form12") !== "on" || formData.get("agree") !== "on") redirect(`${path}?err=acknowledge#sign`);
    if (name.length < 2) redirect(`${path}?err=name#sign`);
    const image = validateSignature(formData.get("signature"));
    if (!image) redirect(`${path}?err=signature#sign`);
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
      .where(and(eq(studentContracts.id, contractId), eq(studentContracts.userId, me.id), eq(studentContracts.status, "sent")))
      .returning({ id: studentContracts.id });
    if (!done) redirect(`${path}?err=closed`);
    // After the response (printing takes a few seconds): the PDF is filed in Google Drive and emailed.
    const origin = await requestOrigin();
    after(() => deliverSignedContract(contractId, origin));
    revalidatePath(path);
    redirect(`${path}?signed=1`);
  }

  const ERRORS: Record<string, string> = {
    acknowledge: "Please tick both boxes to confirm you have read the Advisory Note (Form 12) and agree to the contract.",
    name: "Type your full name as in your NRIC, FIN or passport.",
    signature: "We could not read your signature. Please sign again inside the box.",
    closed: "This contract can no longer be signed. Please contact the academy.",
  };

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <nav className="text-sm text-(--color-muted)" aria-label="Breadcrumb">
          {owner ? <Link href="/lms/contracts" className="hover:text-(--color-cyan)">My Contract</Link> : <Link href={`/admin/enrolments/${contract.id}`} className="hover:text-(--color-cyan)">Enrolments</Link>}{" "}
          <span aria-hidden>›</span> <span className="font-mono">{contract.contractNo}</span>
        </nav>
        <div className="flex flex-wrap gap-2">
          {contract.status === "signed" && <a href={`/api/contracts/${contract.id}/pdf`} className="portal-btn px-6">Download PDF</a>}
          <PrintButton />
        </div>
      </div>

      <section className="portal-panel p-5 grid gap-1 print:hidden">
        <h1 className="page-title">PEI-Student Contract · <span className="font-mono">{cls.runCode}</span></h1>
        {sp.signed && <p className="status-text status-ok">Thank you. Your contract is signed and countersigned by the academy. A PDF copy is on its way to your email.</p>}
        {contract.status === "signed" ? (
          <p className="text-sm text-(--color-muted)">Signed by {signed?.name} on {signed?.date}. You have a cooling-off period of 7 working days from that date.</p>
        ) : contract.status === "sent" ? (
          <p className="text-sm text-(--color-muted)">
            {canSign
              ? "Read the Advisory Note to Students (Form 12, the last page) and the contract, then sign at the bottom of this page."
              : "Released to the student and waiting for their signature."}
          </p>
        ) : (
          <p className="text-sm status-text status-warn">
            {contract.status === "void" ? "This contract is void." : "Draft: the student cannot see this contract until it is released."}
          </p>
        )}
      </section>

      {/* min-w-0: the A4 sheet scrolls on its own on a phone instead of widening the whole page. */}
      <div className="min-w-0 overflow-x-auto print:overflow-visible">
        <ContractDocument
          data={data}
          pei={{ name: brand.fullName || ORG_LEGAL_NAME, uen: brand.uen || ORG_UEN, address: contact.address }}
          contractNo={contract.contractNo}
          signed={signed}
        />
      </div>

      {canSign && (
        <form id="sign" action={sign} className="portal-panel p-5 grid gap-4 max-w-2xl mx-auto w-full print:hidden">
          <div>
            <h2 className="font-display text-lg font-semibold">Sign the contract</h2>
            <p className="text-sm text-(--color-muted)">Your signature is placed on the contract and on the Form 12 Advisory Note, dated today.</p>
          </div>
          {sp.err && ERRORS[sp.err] && <p className="status-text status-bad">{ERRORS[sp.err]}</p>}
          <label className="flex items-start gap-3 cursor-pointer">
            <input type="checkbox" name="form12" required className="mt-1 w-5 h-5 accent-[#047857]" />
            <span>I have read and understood the Advisory Note to Students (Form 12), and the academy has explained it to me.</span>
          </label>
          <label className="flex items-start gap-3 cursor-pointer">
            <input type="checkbox" name="agree" required className="mt-1 w-5 h-5 accent-[#047857]" />
            <span>I have read the PEI-Student Contract and its Schedules A to E, and I agree to its terms.</span>
          </label>
          <div>
            <label htmlFor="signedName" className="portal-label">Full name (as in NRIC, FIN or passport)</label>
            <input id="signedName" name="signedName" required minLength={2} maxLength={255} defaultValue={data.guardianName || data.studentName} className="portal-input" />
          </div>
          <SignaturePad submitLabel="Sign the contract" />
        </form>
      )}
    </div>
  );
}

import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { ORG_LEGAL_NAME, ORG_UEN, canSeeIdentity } from "@/lib/attendance-sheet";
import { SIGN_ERRORS, signContract } from "@/lib/contract-sign";
import { loadContract, normaliseContract } from "@/lib/contracts";
import { requestOrigin } from "@/lib/request-origin";
import { formatDate, requirePortalUser } from "@/lib/lms";
import { getCompanyContact, getSiteBrand } from "@/lib/site-settings";
import { ContractDocument } from "@/components/portal/ContractDocument";
import { ContractSignForm } from "@/components/portal/ContractSignForm";
import { PrintButton } from "@/components/portal/PrintButton";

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
    const err = await signContract(Number(id), me.id, formData, await requestOrigin());
    if (err) redirect(`${path}?err=${err}#sign`);
    revalidatePath(path);
    redirect(`${path}?signed=1`);
  }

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
        <ContractSignForm action={sign} error={sp.err ? SIGN_ERRORS[sp.err] : undefined} defaultName={data.guardianName || data.studentName} />
      )}
    </div>
  );
}

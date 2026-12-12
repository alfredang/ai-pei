import { notFound } from "next/navigation";
import { ORG_LEGAL_NAME, ORG_UEN } from "@/lib/attendance-sheet";
import { contractViewValid } from "@/lib/contract-pdf";
import { loadContract, normaliseContract } from "@/lib/contracts";
import { formatDate } from "@/lib/lms";
import { getCompanyContact, getSiteBrand } from "@/lib/site-settings";
import { ContractDocument } from "@/components/portal/ContractDocument";

export const dynamic = "force-dynamic";
export const metadata = { title: "Student contract", robots: { index: false, follow: false } };

/**
 * One contract as paper only, for the server's own PDF printer (src/lib/contract-pdf.ts).
 * Opened with a 5-minute signed link, never shown to a browser user: it carries the ID number.
 */
export default async function ContractViewPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; token: string }>;
  searchParams: Promise<{ part?: string }>;
}) {
  const { id, token } = await params;
  const { part: partParam } = await searchParams;
  const part = partParam === "contract" || partParam === "form12" ? partParam : "all";
  const contractId = Number(id);
  if (!contractViewValid(contractId, decodeURIComponent(token))) notFound();
  const row = await loadContract(contractId);
  if (!row || row.contract.status === "void") notFound();
  const { contract, student } = row;
  const [brand, contact] = await Promise.all([getSiteBrand(), getCompanyContact()]);
  const signed =
    contract.status === "signed" && contract.signedAt
      ? { name: contract.signedName ?? student.name, image: contract.studentSignature, date: formatDate(contract.signedAt.toLocaleDateString("en-CA", { timeZone: "Asia/Singapore" })) }
      : null;
  return (
    <main className="bg-[#fff]">
      <ContractDocument
        data={normaliseContract(contract.data)}
        pei={{ name: brand.fullName || ORG_LEGAL_NAME, uen: brand.uen || ORG_UEN, address: contact.address }}
        contractNo={contract.contractNo}
        signed={signed}
        part={part}
      />
    </main>
  );
}

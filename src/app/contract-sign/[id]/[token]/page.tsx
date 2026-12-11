import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ORG_LEGAL_NAME, ORG_UEN } from "@/lib/attendance-sheet";
import { SIGN_ERRORS, contractForSignLink, signContract } from "@/lib/contract-sign";
import { normaliseContract } from "@/lib/contracts";
import { requestOrigin } from "@/lib/request-origin";
import { getCompanyContact, getSiteBrand } from "@/lib/site-settings";
import { ContractDocument } from "@/components/portal/ContractDocument";
import { ContractSignForm } from "@/components/portal/ContractSignForm";

export const dynamic = "force-dynamic";
// same-origin: the link itself must never reach another site as a referrer.
export const metadata: Metadata = { title: "Sign your student contract", robots: { index: false, follow: false }, referrer: "same-origin" };

/** The student's contract from the private link the academy sent: read it and sign, with no sign-in. */
export default async function ContractSignPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; token: string }>;
  searchParams: Promise<{ err?: string }>;
}) {
  const { id, token: rawToken } = await params;
  const { err } = await searchParams;
  const token = decodeURIComponent(rawToken);
  const path = `/contract-sign/${id}/${token}`;
  const row = await contractForSignLink(id, token);
  const [brand, contact] = await Promise.all([getSiteBrand(), getCompanyContact()]);

  async function sign(formData: FormData) {
    "use server";
    const current = await contractForSignLink(id, token);
    const error = current ? await signContract(current.contract.id, current.contract.userId, formData, await requestOrigin()) : "closed";
    redirect(error ? `${path}?err=${error}#sign` : path);
  }

  return (
    <main data-ui="backend" data-theme="light" className="min-h-screen bg-(--color-bg) text-(--color-text)">
      <div className="portal-shell grid gap-4 py-6">
        <p className="font-semibold">{brand.shortName}</p>
        {!row ? (
          <section className="portal-panel p-5 grid gap-1">
            <h1 className="page-title">This link does not work any more</h1>
            <p className="text-(--color-muted)">It has expired or was replaced. Please ask the academy for a new link to your student contract.</p>
          </section>
        ) : row.contract.status === "signed" ? (
          // Only the confirmation: an old link must not keep showing the student's ID number.
          <section className="portal-panel p-5 grid gap-1">
            <h1 className="page-title">Your contract is signed</h1>
            <p>
              Thank you. Contract <span className="font-mono">{row.contract.contractNo}</span> is signed and countersigned by the academy. A PDF copy is sent to your email.
            </p>
            <p className="text-sm text-(--color-muted)">You have a cooling-off period of 7 working days from the date you signed.</p>
          </section>
        ) : (
          <>
            <section className="portal-panel p-5 grid gap-1">
              <h1 className="page-title">Your student contract</h1>
              <p className="font-semibold">{row.course.title}</p>
              <p className="text-sm text-(--color-muted)">
                Read the contract and the Advisory Note to Students (Form 12, the last page), then sign at the bottom of this page. This link is private to you: please do not share it.
              </p>
              <a href="#sign" className="portal-btn mt-2 w-fit px-6">Go to the signature</a>
            </section>
            {/* min-w-0: the A4 sheet scrolls on its own on a phone instead of widening the whole page. */}
            <div className="min-w-0 overflow-x-auto">
              <ContractDocument
                data={normaliseContract(row.contract.data)}
                pei={{ name: brand.fullName || ORG_LEGAL_NAME, uen: brand.uen || ORG_UEN, address: contact.address }}
                contractNo={row.contract.contractNo}
                signed={null}
              />
            </div>
            <ContractSignForm
              action={sign}
              error={err ? SIGN_ERRORS[err] : undefined}
              defaultName={normaliseContract(row.contract.data).guardianName || normaliseContract(row.contract.data).studentName}
            />
          </>
        )}
      </div>
    </main>
  );
}

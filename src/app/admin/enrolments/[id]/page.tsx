import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import QRCode from "qrcode";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { studentContracts } from "@/db/schema";
import { requireStaff } from "@/lib/admin-role";
import { INSTALMENT_CAPS, contractDefaults, contractWarnings, loadContract, normaliseContract, type ContractData } from "@/lib/contracts";
import { SIGN_LINK_DAYS, contractSignPath } from "@/lib/contract-sign";
import { releaseContract } from "@/lib/enrolment";
import { CopyButton } from "@/components/admin/CopyButton";
import { SIGNED_CONTRACT_CC, deliverSignedContract } from "@/lib/contract-pdf";
import { requestOrigin } from "@/lib/request-origin";
import { SavedToast } from "@/app/admin/_components/SavedToast";
import { ContractStatusText } from "../ContractStatusText";
import { contractInvoices, invoiceSignedContract, sendInvoice } from "@/lib/quickbooks-invoices";
import { StatusPill } from "@/components/admin/StaffForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Student contract" };

const NOTES: Record<string, string> = {
  "welcome-email": "The student is enrolled. The welcome email could not be sent: check the Gmail credentials in Settings → Credentials.",
  "contract-email": "The contract is released and the student can open it in the LMS, but the email could not be sent: check the Gmail credentials in Settings → Credentials, or copy the contract link below to the student.",
  emailed: "The contract was emailed to the student.",
  "pdf-sent": "The signed contract PDF was filed in Google Drive and emailed to the student, copied to the academy.",
  "pdf-partial": "Only part of it worked: check the Drive link and the server log ([contracts]); the Google OAuth account in Settings → Credentials does both.",
  "pdf-failed": "The signed contract PDF could not be made, filed or emailed: check the server log ([contracts]).",
  locked: "A signed or void contract cannot be changed.",
};

/** QuickBooks results come back as ?qbo=<message> (ok) or ?qboerr=<message>. */
function qboNote(sp: { qbo?: string; qboerr?: string }) {
  if (sp.qboerr) return <p role="alert" className="text-sm text-(--ui-bad)">{sp.qboerr}</p>;
  if (sp.qbo) return <p role="status" className="text-sm text-emerald-300">{sp.qbo}</p>;
  return null;
}

/** "a | b | c" lines → objects with the given keys. */
function lines<K extends string>(v: FormDataEntryValue | null, keys: readonly K[]): Record<K, string>[] {
  return String(v ?? "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const parts = l.split("|").map((p) => p.trim());
      return Object.fromEntries(keys.map((k, i) => [k, parts[i] ?? ""])) as Record<K, string>;
    });
}

const SIMPLE: (keyof ContractData)[] = [
  "studentName", "studentId", "guardianName", "guardianId", "courseTitle", "durationMonths", "studyMode", "commencementDate",
  "completionDate", "studiesStartDate", "qualification", "developer", "awardingBody", "entryRequirements", "courseSchedule",
  "holidays", "assessmentPeriods", "resultsDate", "conferDate", "industrialAttachment", "attachmentDuration", "totalFee",
  "instalmentCap", "latePaymentDays", "contractDate", "peiSignatory",
];

/** The contract, re-read, when it may still be changed (module scope: a server action cannot close over a function). */
async function editableContract(contractId: number) {
  await requireStaff(["admin", "principal"]);
  const current = await loadContract(contractId);
  if (!current || (current.contract.status !== "draft" && current.contract.status !== "sent")) redirect(`/admin/enrolments/${contractId}?note=locked`);
  return current;
}

export default async function ContractEditorPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ note?: string; qbo?: string; qboerr?: string }>;
}) {
  await requireStaff(["admin", "principal"]);
  const { id } = await params;
  const sp = await searchParams;
  const contractId = Number(id);
  const row = await loadContract(contractId);
  if (!row) notFound();
  const { contract, cls, course, student } = row;
  const d = normaliseContract(contract.data);
  const warnings = contractWarnings(d);
  const editable = contract.status === "draft" || contract.status === "sent";
  const self = `/admin/enrolments/${contractId}`;
  // The private signing link (no sign-in) and its QR code, once the contract is released.
  const link = contract.status === "sent" ? `${await requestOrigin()}${contractSignPath(contract)}` : "";
  const qr = link && await QRCode.toDataURL(link, { margin: 1, width: 480, errorCorrectionLevel: "M" });
  const qboInvoices = contract.status === "signed" || contract.status === "void" ? await contractInvoices(contractId).catch(() => []) : [];

  async function save(formData: FormData) {
    "use server";
    await editableContract(contractId);
    const raw: Record<string, unknown> = Object.fromEntries(SIMPLE.map((k) => [k, String(formData.get(k) ?? "")]));
    raw.feeLines = lines(formData.get("feeLines"), ["item", "amount"] as const);
    raw.instalments = lines(formData.get("instalments"), ["label", "amount", "due"] as const);
    raw.miscFees = lines(formData.get("miscFees"), ["item", "amount"] as const);
    raw.refund = lines(formData.get("refund"), ["pct", "when"] as const);
    await db.update(studentContracts).set({ data: normaliseContract(raw), updatedAt: new Date() }).where(eq(studentContracts.id, contractId));
    revalidatePath(self);
    redirect(`${self}?saved=1`);
  }

  async function resetFromClass() {
    "use server";
    const current = await editableContract(contractId);
    const data = await contractDefaults(current.cls.id, current.student.id);
    if (data) await db.update(studentContracts).set({ data, updatedAt: new Date() }).where(eq(studentContracts.id, contractId));
    revalidatePath(self);
    redirect(`${self}?saved=1`);
  }

  async function release() {
    "use server";
    await editableContract(contractId);
    const result = await releaseContract(contractId, await requestOrigin());
    revalidatePath(self);
    redirect(`${self}?note=${result.emailed ? "emailed" : "contract-email"}`);
  }

  async function resendSigned() {
    "use server";
    await requireStaff(["admin", "principal"]);
    const r = await deliverSignedContract(contractId, await requestOrigin());
    revalidatePath(self);
    redirect(`${self}?note=${r.filed && r.emailed ? "pdf-sent" : r.filed || r.emailed ? "pdf-partial" : "pdf-failed"}`);
  }

  async function createQboInvoices() {
    "use server";
    await requireStaff(["admin", "principal"]);
    const r = await invoiceSignedContract(contractId);
    revalidatePath(self);
    redirect(`${self}?${r.status === "done" ? "qbo" : "qboerr"}=${encodeURIComponent(r.message || "Nothing to do.")}#invoices`);
  }

  async function sendQboInvoice(formData: FormData) {
    "use server";
    await requireStaff(["admin", "principal"]);
    const r = await sendInvoice(Number(formData.get("invoiceId")));
    revalidatePath(self);
    redirect(`${self}?${r.ok ? "qbo" : "qboerr"}=${encodeURIComponent(r.message)}#invoices`);
  }

  async function setVoid(formData: FormData) {
    "use server";
    await requireStaff(["admin"]);
    const to = formData.get("to") === "draft" ? "draft" : "void";
    const current = await loadContract(contractId);
    // Reopening clears the signature, so the student signs the corrected contract afresh.
    if (current && (to === "void" || current.contract.status === "void")) {
      await db
        .update(studentContracts)
        .set({
          status: to,
          updatedAt: new Date(),
          ...(to === "draft"
            ? {
                studentSignature: null, signedName: null, signedAt: null, form12AcknowledgedAt: null, sentAt: null,
                // The Principal countersigns again when the student signs the corrected contract.
                data: { ...normaliseContract(current.contract.data), peiSignature: "", peiSignedDate: "", signedPdfUrl: "" },
              }
            : {}),
        })
        .where(eq(studentContracts.id, contractId));
    }
    revalidatePath(self);
    redirect(`${self}?saved=1`);
  }

  const F = ({ k, label, wide, rows, hint }: { k: keyof ContractData; label: string; wide?: boolean; rows?: number; hint?: string }) => (
    <div className={wide ? "md:col-span-2" : ""}>
      <label htmlFor={`f-${k}`} className="admin-label">{label}</label>
      {rows ? (
        <textarea id={`f-${k}`} name={k} rows={rows} defaultValue={String(d[k] ?? "")} disabled={!editable} className="admin-input" />
      ) : (
        <input id={`f-${k}`} name={k} defaultValue={String(d[k] ?? "")} disabled={!editable} className="admin-input" />
      )}
      {hint && <p className="mt-1 text-xs text-(--color-muted)">{hint}</p>}
    </div>
  );
  const L = ({ name, label, value, hint, rows = 4 }: { name: string; label: string; value: string; hint: string; rows?: number }) => (
    <div className="md:col-span-2">
      <label htmlFor={`f-${name}`} className="admin-label">{label}</label>
      <textarea id={`f-${name}`} name={name} rows={rows} defaultValue={value} disabled={!editable} className="admin-input font-mono text-sm" />
      <p className="mt-1 text-xs text-(--color-muted)">{hint}</p>
    </div>
  );

  return (
    <div className="grid gap-5">
      <SavedToast />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <Link href="/admin/enrolments" className="text-sm text-(--color-muted) hover:text-(--color-cyan)">← Enrolments</Link>
          <h1 className="page-title truncate">Student contract <span className="font-mono text-2xl">{contract.contractNo}</span></h1>
          <p className="mt-1 text-(--color-muted) meta-line">
            <span>{student.name}</span>
            <span>{student.email}</span>
            <span><span className="font-mono">{cls.runCode}</span> · {course.title}</span>
            <ContractStatusText status={contract.status} />
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={`/lms/contracts/${contractId}`} className="admin-btn-ghost">View and print contract</Link>
          <Link href={`/admin/classes/${cls.id}`} className="admin-btn-ghost">Class</Link>
        </div>
      </div>

      {sp.note && NOTES[sp.note] && <p role="status" className={sp.note === "emailed" ? "text-emerald-300" : "text-amber-300"}>{NOTES[sp.note]}</p>}

      <section className="glass p-5 grid gap-3">
        <h2 className="font-display text-lg font-semibold">Release to the student</h2>
        {contract.status === "signed" ? (
          <>
            <p className="text-sm">
              Signed by <strong>{contract.signedName}</strong> on{" "}
              {contract.signedAt?.toLocaleString("en-SG", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Singapore" })} (SGT), after acknowledging the Form 12 Advisory Note,
              and countersigned for the academy by {d.peiSignatory}{d.peiTitle ? `, ${d.peiTitle}` : ""}. The 7-working-day cooling-off period runs from that date.
            </p>
            <p className="text-sm text-(--color-muted)">
              The signed PDF is filed in Google Drive (35 Tertiary PEI Projects → course → class → Student Contracts) and emailed to the student, copied to {SIGNED_CONTRACT_CC.join(" and ")}.
              {d.signedPdfUrl ? "" : " It is not in Drive yet."}
            </p>
            <div className="flex flex-wrap gap-2">
              {d.signedPdfUrl && <a href={d.signedPdfUrl} target="_blank" rel="noopener noreferrer" className="admin-btn-ghost">Open in Google Drive</a>}
              <a href={`/api/contracts/${contractId}/pdf`} className="admin-btn-ghost">Download PDF</a>
              <form action={resendSigned}><button className="admin-btn">File in Drive and email again</button></form>
            </div>
          </>
        ) : contract.status === "void" ? (
          <p className="text-sm text-(--color-muted)">This contract is void and the student can no longer open it.</p>
        ) : (
          <>
            {warnings.length > 0 ? (
              <div>
                <p className="text-sm font-semibold text-amber-300">Check before releasing ({warnings.length})</p>
                <ul className="mt-1 list-disc pl-5 text-sm text-amber-200">{warnings.map((w) => <li key={w}>{w}</li>)}</ul>
              </div>
            ) : (
              <p className="text-sm text-emerald-300">● The contract is complete and ready to release.</p>
            )}
            <p className="text-sm text-(--color-muted)">
              Releasing lets the student open the contract in the LMS, read the Form 12 Advisory Note and sign online, and emails them the link.
              {contract.sentAt ? ` Last released ${contract.sentAt.toLocaleDateString("en-SG", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Singapore" })}.` : ""}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <form action={release}><button className="admin-btn">{contract.status === "sent" ? "Email the contract again" : "Release and email to student"}</button></form>
            </div>
            {qr && <div className="flex flex-wrap items-center gap-4">
              <img src={qr} alt={`QR code to open and sign contract ${contract.contractNo}`} width={176} height={176} className="rounded-lg bg-[#fff] p-2" />
              <div className="grid gap-2 text-sm text-(--color-muted) max-w-md">
                <p>
                  Private signing link: the student opens it, or scans the QR code, and signs with no sign-in. Anyone who has it can read the contract, with the ID number, and sign it, so send it only to the student.
                  It works for {SIGN_LINK_DAYS} days and closes once the contract is signed.
                </p>
                <code className="text-xs break-all">{link}</code>
                <div className="flex flex-wrap items-center gap-3">
                  <a href={qr} download={`${contract.contractNo}-sign-QR.png`} className="admin-btn-ghost w-fit">Download QR code</a>
                  <CopyButton text={link} />
                </div>
              </div>
            </div>}
          </>
        )}
        <form action={setVoid} className="pt-3 border-t border-(--color-border) flex items-center justify-between gap-3">
          <span className="text-sm text-(--color-muted)">
            {contract.status === "void" ? "Reopen as a draft to correct and release it again." : "Void a contract issued by mistake or after a withdrawal (Admin only)."}
          </span>
          {contract.status === "void" ? (
            <button name="to" value="draft" className="admin-btn-ghost">Reopen as draft</button>
          ) : (
            <button name="to" value="void" className="admin-btn-danger">Void contract</button>
          )}
        </form>
      </section>

      {(contract.status === "signed" || qboInvoices.length > 0) && (
        <section id="invoices" className="glass p-5 grid gap-3" aria-labelledby="qbo-invoices">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="qbo-invoices" className="font-display text-lg font-semibold">QuickBooks invoices</h2>
            <Link href="/admin/agentic-workflows/quickbooks-invoice" className="text-sm text-(--color-cyan) hover:underline">How it works →</Link>
          </div>
          {qboNote(sp)}
          <p className="text-sm text-(--color-muted)">
            One invoice per Schedule B instalment, made in QuickBooks when the student signs (Auto invoice on Company Settings → QuickBooks). QuickBooks emails the first at once and
            each later one before it falls due; a payment recorded in QuickBooks marks it paid here.
          </p>
          {qboInvoices.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-(--color-muted)">
                  <tr>
                    <th className="py-1.5 pr-3 font-medium">Instalment</th>
                    <th className="py-1.5 pr-3 font-medium">Invoice</th>
                    <th className="py-1.5 pr-3 font-medium">Amount</th>
                    <th className="py-1.5 pr-3 font-medium">Due</th>
                    <th className="py-1.5 pr-3 font-medium">Status</th>
                    <th className="py-1.5 font-medium"><span className="sr-only">Action</span></th>
                  </tr>
                </thead>
                <tbody>
                  {qboInvoices.map((inv) => (
                    <tr key={inv.id} className="border-t border-(--color-border) align-top">
                      <td className="py-2 pr-3">{inv.instalment}</td>
                      <td className="py-2 pr-3 font-mono">
                        {inv.documentUrl ? <a href={inv.documentUrl} target="_blank" rel="noopener noreferrer" className="text-(--color-cyan) hover:underline">{inv.invoiceNo}</a> : inv.invoiceNo}
                      </td>
                      <td className="py-2 pr-3">S${(inv.amountCents / 100).toLocaleString("en-SG", { minimumFractionDigits: 2 })}</td>
                      <td className="py-2 pr-3">{inv.dueOn ?? "no date"}</td>
                      <td className="py-2 pr-3">
                        <StatusPill tone={inv.status === "paid" || inv.qboStatus === "sent" ? "ok" : "warn"}>
                          {inv.status === "paid" ? "Paid" : inv.status === "void" ? "Void" : inv.qboStatus === "sent" ? `Emailed ${inv.qboSentAt?.toLocaleDateString("en-SG", { day: "numeric", month: "short", timeZone: "Asia/Singapore" }) ?? ""}` : inv.qboStatus === "creating" ? "Being made" : "Not emailed yet"}
                        </StatusPill>
                        {inv.qboError && <p className="mt-1 text-xs text-amber-300">{inv.qboError}</p>}
                      </td>
                      <td className="py-2">
                        {inv.qboInvoiceId && inv.status === "unpaid" && contract.status === "signed" && (
                          <form action={sendQboInvoice}>
                            <input type="hidden" name="invoiceId" value={inv.id} />
                            <button className="admin-btn-ghost">{inv.qboStatus === "sent" ? "Email again" : "Send now"}</button>
                          </form>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {contract.status === "signed" && (
            <form action={createQboInvoices}>
              <button className="admin-btn">{qboInvoices.length ? "Create any missing QuickBooks invoices" : "Create QuickBooks invoices"}</button>
            </form>
          )}
        </section>
      )}

      <form action={save} className="glass p-5 grid gap-4 md:grid-cols-2">
        <div className="md:col-span-2 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display text-lg font-semibold">Contract details</h2>
          <span className="text-sm text-(--color-muted)">{editable ? "The standard clauses are fixed; only these details change." : "Read only."}</span>
        </div>

        <h3 className="md:col-span-2 font-semibold text-(--color-muted)">Parties</h3>
        <F k="studentName" label="Student's full name (as in NRIC / passport)" />
        <F k="studentId" label="NRIC, FIN or passport number" />
        <F k="guardianName" label="Parent or legal guardian (only if the student is under 18)" />
        <F k="guardianId" label="Parent or guardian's NRIC, FIN or passport number" />

        <h3 className="md:col-span-2 font-semibold text-(--color-muted)">Schedule A: course details</h3>
        <F k="courseTitle" label="1. Course title" wide />
        <F k="durationMonths" label="2. Course duration (months)" />
        <F k="studyMode" label="3. Full-time or part-time" />
        <F k="commencementDate" label="4. Course commencement date (DD/MM/YYYY)" />
        <F k="completionDate" label="5. Course completion date (DD/MM/YYYY)" />
        <F k="studiesStartDate" label="6. Date of commencement of studies (if different)" />
        <F k="qualification" label="7. Qualification awarded" />
        <F k="developer" label="8. Organisation which develops the course" />
        <F k="awardingBody" label="9. Organisation which awards the qualification" />
        <F k="entryRequirements" label="10. Course entry requirements" wide rows={4} />
        <F k="courseSchedule" label="11. Course schedule with modules" wide rows={8} />
        <F k="holidays" label="12. Scheduled holidays" wide rows={2} />
        <F k="assessmentPeriods" label="13. Examination and assessment periods" wide rows={4} />
        <F k="resultsDate" label="14. Expected date of release of final results" />
        <F k="conferDate" label="15. Expected date of conferment of award" />
        <F k="industrialAttachment" label="16. Industrial attachment (Yes or No)" />
        <F k="attachmentDuration" label="Duration of industrial attachment" />

        <h3 className="md:col-span-2 font-semibold text-(--color-muted)">Schedule B: course fees</h3>
        <L name="feeLines" label="Fees breakdown" value={d.feeLines.map((f) => `${f.item} | ${f.amount}`).join("\n")} hint="One per line: Item | Amount (with GST)." />
        <F k="totalFee" label="Total course fees payable" />
        <div>
          <label htmlFor="f-instalmentCap" className="admin-label">Instalment limit that applies</label>
          <select id="f-instalmentCap" name="instalmentCap" defaultValue={d.instalmentCap} disabled={!editable} className="admin-input">
            {(Object.keys(INSTALMENT_CAPS) as ContractData["instalmentCap"][]).map((k) => <option key={k} value={k}>{INSTALMENT_CAPS[k]}</option>)}
          </select>
        </div>
        <L name="instalments" label="Instalment schedule" rows={5} value={d.instalments.map((i) => `${i.label} | ${i.amount} | ${i.due}`).join("\n")} hint="One per line: Instalment | Amount (with GST) | Date due. They must add up to the total." />

        <h3 className="md:col-span-2 font-semibold text-(--color-muted)">Schedules C and D: other fees and refunds</h3>
        <L name="miscFees" label="Miscellaneous fees" rows={3} value={d.miscFees.map((f) => `${f.item} | ${f.amount}`).join("\n")} hint="One per line: Purpose of fee | Amount (with GST). Leave empty when there are none." />
        <L name="refund" label="Refund policy" value={d.refund.map((r) => `${r.pct} | ${r.when}`).join("\n")} hint="One per line: % of fees refunded | If the student's written notice of withdrawal is received…" />
        <F k="latePaymentDays" label="Days after which a late payment lets the PEI end the contract" />

        <h3 className="md:col-span-2 font-semibold text-(--color-muted)">Signing</h3>
        <F k="contractDate" label="Date of contract" />
        <F k="peiSignatory" label="PEI's authorised signatory" />

        {editable && (
          <div className="md:col-span-2 flex justify-end">
            <button className="admin-btn">Save contract details</button>
          </div>
        )}
      </form>
      {editable && (
        <form action={resetFromClass} className="flex items-center justify-end gap-3">
          <span className="text-sm text-(--color-muted)">Discard the edits and fill the contract again from the class, its sessions and the course proposal.</span>
          <button className="admin-btn-ghost">Fill again from class</button>
        </form>
      )}
    </div>
  );
}

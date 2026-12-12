/* eslint-disable @next/next/no-img-element */
import { INSTALMENT_CAPS, type ContractData } from "@/lib/contracts";

/**
 * The Standard PEI-Student Contract (Version 4.1, 1 July 2026) and the Form 12 advisory
 * note, on paper-white pages that print to A4. The clause wording is the
 * regulator's standard text: change the Schedule fields, never the clauses.
 */

type Pei = { name: string; uen: string; address: string };
type Signed = { name: string; image: string | null; date: string } | null;

const VERSION = "Standard PEI-Student Contract Version 4.1";

const DEFINITIONS: [string, string][] = [
  ["“Cooling-Off Period”", "Shall refer to the period of ten (10) calendar days commencing from and including the date of this Contract."],
  ["“Course”", "Shall refer to the course described in Schedule A."],
  ["“Course Fee”", "Shall refer to the compulsory fees to be charged by the PEI on account of the Student’s undertaking of the Course and as stated in Schedule B."],
  ["“Course Commencement Date”", "Shall refer to the date of commencement of the Course as scheduled by the PEI and shall be as stated in Item 4 of Schedule A."],
  ["“Course Completion Date”", "Shall refer to the date of completion of the Course as scheduled by the PEI, and shall be as stated in Item 5 of Schedule A."],
  ["“Developer/Proprietor”", "Shall refer to the person who developed the Course, or who is the proprietor of the Course, as stated in Item 8 of Schedule A."],
  ["“ICA”", "Shall have the meaning assigned to it in Clause 3.1(e)."],
  ["“Miscellaneous Fees”", "Shall refer to non-compulsory fees potentially chargeable by the PEI on account of, or arising from, the Student’s undertaking of the Course, and as described in Schedule C."],
  ["“Permitted Course Duration”", "Shall refer to the permitted duration of the Course starting on and from the Course Commencement Date and ending on the Course Completion Date (both dates inclusive)."],
  ["“Private Education Mediation-Arbitration Scheme”", "Shall refer to the dispute resolution scheme under the Private Education (Dispute Resolution Schemes) Regulations 2016."],
  ["“Refund Event”", "Shall have the meaning assigned to it in Clause 3.1."],
  ["“SWDA”", "Shall refer to the Skills and Workforce Development Agency established pursuant to Section 3 of the Skills and Workforce Development Agency Act 2026."],
  ["“Student Pass”", "Shall be as described on www.ica.gov.sg or such other website which operates in lieu thereof."],
];

function Page({ children, footer, onePage }: { children: React.ReactNode; footer?: string; onePage?: boolean }) {
  // onePage: tighter type in print, for a form that must stay on a single sheet (Form 12).
  return (
    <section className={`contract-page relative mx-auto w-full max-w-[210mm] bg-[#fff] text-[#111] shadow-lg print:shadow-none px-4 sm:px-[18mm] print:px-[18mm] py-[16mm] text-[11pt] leading-[1.45] ${onePage ? "print:py-[9mm] print:text-[10pt] print:leading-[1.27]" : ""}`}>
      <div className="page-head text-right text-[8.5pt] text-[#555] mb-4">{footer ?? VERSION}</div>
      {children}
    </section>
  );
}

function Clause({ n, children }: { n: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[2.6rem_1fr] gap-x-2 mt-2.5">
      <div>{n}</div>
      <div>{children}</div>
    </div>
  );
}

function Sub({ items }: { items: [string, React.ReactNode][] }) {
  return (
    <div className="mt-1 grid gap-1">
      {items.map(([k, v]) => (
        <div key={k} className="grid grid-cols-[2rem_1fr] gap-x-1">
          <span>{k}</span>
          <span>{v}</span>
        </div>
      ))}
    </div>
  );
}

function H({ children }: { children: React.ReactNode }) {
  return <h3 className="mt-5 font-bold">{children}</h3>;
}

function Row({ label, note, value }: { label: string; note?: string; value: string }) {
  return (
    <tr className="align-top">
      <td className="border border-[#333] p-2 w-[42%]">
        {label}
        {note && <div className="mt-1 text-[8.5pt] italic text-[#444]">{note}</div>}
      </td>
      <td className="border border-[#333] p-2 whitespace-pre-line">{value || "N.A."}</td>
    </tr>
  );
}

/** A Form 12 blank with its caption underneath, as on the regulator's form. */
function Field({ value, caption }: { value: string; caption: string }) {
  return (
    <span className="inline-flex flex-col align-top">
      <span className="min-w-[13rem] border-b border-[#333] px-1 font-semibold leading-[1.5]">{value || "\u00a0"}</span>
      <span className="text-center text-[8pt] italic text-[#444] leading-tight">{caption}</span>
    </span>
  );
}

const NAME_NOTE = "(The name has to be as per NRIC for Singapore Citizen (SC) and Permanent Resident (PR) and as in passport for foreigners.)";

function idNote(who: "Contracting Party" | "Student") {
  return `(NRIC number is meant to be stated where the ${who} is an SC/PR. FIN/Passport Number is meant to be stated where the ${who} is not an SC/PR. Please delete as appropriate by striking through.)`;
}

/** Which of NRIC, FIN or passport an ID number is: the other two are struck through, as the template asks. */
function idKind(id: string): "NRIC" | "FIN" | "Passport" | null {
  const v = id.trim().toUpperCase();
  if (!v) return null;
  if (/^[ST]\d{7}[A-Z]$/.test(v)) return "NRIC";
  if (/^[FGM]\d{7}[A-Z]$/.test(v)) return "FIN";
  return "Passport";
}

function IdLabel({ id }: { id: string }) {
  const kind = idKind(id);
  const parts = ["NRIC", "FIN", "Passport"] as const;
  return (
    <>
      {parts.map((p, i) => (
        <span key={p}>
          {i > 0 && "/"}
          {kind && kind !== p ? <s>{p}</s> : p}
        </span>
      ))}{" "}
      Number
    </>
  );
}

function PartyRow({ n, label, note, value, after }: { n?: string; label: React.ReactNode; note: string; value: string; after?: string }) {
  return (
    <tr className="align-top">
      <td className={`py-1.5 pr-3 w-[60%] ${n ? "" : "pl-6"}`}>
        {n && <>{n} </>}
        {label}
        <div className="text-[8.5pt] italic text-[#444]">{note}</div>
        {after}
      </td>
      <td className="py-1.5 font-semibold">: {value}</td>
    </tr>
  );
}

/**
 * part: "all" for the screen; the server's PDF printer asks for "contract" (its page header and
 * "N of M" come from the printer, on every sheet, as in the template) and "form12" separately.
 */
export function ContractDocument({ data: d, pei, signed, part = "all" }: { data: ContractData; pei: Pei; contractNo: string; signed: Signed; part?: "all" | "contract" | "form12" }) {
  const minor = Boolean(d.guardianName);
  const party = minor ? d.guardianName : d.studentName;
  const cells = "border border-[#333] p-2";

  return (
    <div className="contract-doc grid gap-6 print:gap-0">
      <style>
        {part === "contract"
          ? "html, body { background: #fff !important } @media print { .contract-page { break-after: page; max-width: none; width: 210mm; padding-top: 0; padding-bottom: 0 } .contract-page:last-child { break-after: auto } .page-head { display: none } }"
          : "@page { size: A4; margin: 0 } html, body { background: #fff } @media print { .contract-page { break-after: page; max-width: none; width: 210mm; min-height: 297mm } .contract-page:last-child { break-after: auto } }"}
      </style>

      {part !== "form12" && (
        <>
      {/* Parties */}
      <Page>
        <h1 className="text-center font-bold text-[13pt]">PRIVATE EDUCATION INSTITUTION-STUDENT CONTRACT</h1>
        <p className="mt-6">This contract (“Contract”) is made BETWEEN:</p>
        <table className="mt-4 w-full border-collapse">
          <tbody>
            <tr className="align-top">
              <td className="py-1.5 pr-3 w-[55%]">(1) Registered Name of Private Education Institution (PEI):</td>
              <td className="py-1.5 font-semibold">{pei.name}</td>
            </tr>
            <tr className="align-top">
              <td className="py-1.5 pr-3 pl-6">Registration Number:</td>
              <td className="py-1.5 font-semibold">{pei.uen}</td>
            </tr>
            <tr className="align-top">
              <td className="py-1.5 pr-3 pl-6">(the “PEI”)<br />Registered Address:</td>
              <td className="py-1.5 font-semibold">{pei.address}</td>
            </tr>
          </tbody>
        </table>

        <p className="mt-6 italic text-[9.5pt]">(To be used if the Student is 18 and above years of age).</p>
        <table className="mt-2 w-full border-collapse">
          <tbody>
            <PartyRow n="(2)" label="Full Name of Contracting Party" note={NAME_NOTE} value={minor ? "" : d.studentName} />
            <PartyRow label={<IdLabel id={minor ? "" : d.studentId} />} note={idNote("Contracting Party")} value={minor ? "" : d.studentId} after="(the “Contracting Party”)" />
          </tbody>
        </table>
        <p className="mt-4">OR</p>
        <p className="mt-2 italic text-[9.5pt]">(To be used if the Student is under 18 years of age).</p>
        <table className="mt-2 w-full border-collapse">
          <tbody>
            <PartyRow n="(2)" label="Full Name of Contracting Party (Parent/Legal Guardian)" note={NAME_NOTE} value={minor ? d.guardianName : ""} />
            <PartyRow label={<IdLabel id={minor ? d.guardianId : ""} />} note={idNote("Contracting Party")} value={minor ? d.guardianId : ""} after="(the “Contracting Party”) on behalf of" />
            <PartyRow label="Full Name of Student" note={NAME_NOTE} value={minor ? d.studentName : ""} />
            <PartyRow label={<IdLabel id={minor ? d.studentId : ""} />} note={idNote("Student")} value={minor ? d.studentId : ""} after="(the “Student”)" />
          </tbody>
        </table>
      </Page>

      {/* Clauses 1–2 */}
      <Page>
        <H>1. DEFINITIONS</H>
        <Clause n="1.1">In the Contract, the following words and expressions shall have the following meanings:</Clause>
        <table className="mt-3 w-full border-collapse text-[10.5pt]">
          <tbody>
            {DEFINITIONS.map(([term, meaning]) => (
              <tr key={term} className="align-top">
                <td className="py-1 pr-3 w-[36%]">{term}</td>
                <td className="py-1">{meaning}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <H>2. COURSE INFORMATION AND FEES</H>
        <Clause n="2.1">
          The PEI shall provide the Course as set out in Schedule A to the Student. The PEI shall not make any change to any detail of the Course set out in Schedule A unless it has obtained the prior written consent of the Contracting Party and, where required under the Private Education Act 2009 or the subsidiary legislation thereunder, the prior written consent of SWDA.
          <p className="mt-1.5">For the avoidance of doubt, if it is stated in Schedule A that the Course includes industrial attachment, the PEI shall use reasonable endeavours to ensure that such industrial attachment is provided to the Student.</p>
        </Clause>
        <Clause n="2.2">
          The PEI represents and warrants that:
          <Sub
            items={[
              ["(a)", "The person stated in Item 8 of Schedule A is the Developer/Proprietor of the Course and that the PEI has obtained all necessary permissions, licenses and approvals for the provision of the Course to the Student."],
              ["(b)", "It has obtained SWDA’s permission to conduct the Course and that it has not made any such changes to the Course which would require it to re-apply to SWDA for permission to conduct the Course."],
              ["(c)", "The PEI has verified that the Student meets the Course entry requirements set out in Item 10 of Schedule A."],
              ["(d)", "The information set out in Items 1 to 5 and 7 to 17 of Schedule A is correct, complete and not inconsistent with the details submitted to the SWDA to obtain its permission to provide the Course."],
            ]}
          />
        </Clause>
        <Clause n="2.3">PEI undertakes that the Student will be awarded or conferred the qualification stated in Item 7 of Schedule A by the organisation named in Item 9 of Schedule A upon the Student’s successful completion of the Course, and having met all the requirements of the award/qualification.</Clause>
        <Clause n="2.4">The parties agree that Schedule B and Schedule C set out all fees payable (potentially or otherwise) by the Contracting Party to the PEI for the Course or arising from the Student’s undertaking of the Course.</Clause>
        <Clause n="2.5">
          The Contracting Party shall pay the Course Fees in the amount and by the timelines as stated in the instalment schedule in Schedule B and the Miscellaneous Fees as per the timelines stated in each invoice for the Miscellaneous Fees issued by the PEI to the Contracting Party.
          <p className="mt-1.5">
            The PEI considers a payment made [{d.latePaymentDays}] days after the scheduled due date(s) in Schedule B for the Course Fees and [{d.latePaymentDays}] days after the scheduled due date(s) in the invoices for the Miscellaneous Fees as late. The PEI will explain to the Student its policy for the late payment of Course Fees and Miscellaneous Fees, and any impact on the Course/module completion (if applicable).
          </p>
        </Clause>
      </Page>

      {/* Clause 3 */}
      <Page>
        <H>3. TERMINATION AND REFUND POLICY (Please refer to the diagram in Schedule E)</H>
        <Clause n="3.1">
          The PEI will notify the Student in writing within three (3) working days after becoming aware of any of the following (each a “Refund Event”):
          <Sub
            items={[
              ["(a)", "It cannot commence the provision of the Course on the Course Commencement Date;"],
              ["(b)", "It cannot complete the provision of the Course by the Course Completion Date;"],
              ["(c)", "The Course will be terminated before the Course Completion Date;"],
              ["(d)", "The Student does not meet the course entry or matriculation requirements as stated in Schedule A; or"],
              ["(e)", "The Immigration & Checkpoints Authority of Singapore (the “ICA”) rejects the Student’s application for the Student Pass."],
            ]}
          />
        </Clause>
        <Clause n="3.2">
          Where any of the Refund Events in Clause 3.1(a) to (c) above has occurred:
          <Sub
            items={[
              ["(a)", "The PEI shall use reasonable efforts to make alternative study arrangements for the Student and shall propose such alternative study arrangements in writing to the Contracting Party, within ten (10) working days of informing the Contracting Party of the Refund Event."],
              ["(b)", "If the Contracting Party accepts such alternative study arrangements, the PEI shall set forth such alternative study arrangements in a written contract and this Contract shall automatically terminate on the date that such new written contract comes into effect."],
              ["(c)", "If the PEI does not propose alternative study arrangements to the Contracting Party within the time stipulated in Clause 3.2(a) above, or the Contracting Party does not accept such alternative study arrangements, the Contracting Party may forthwith terminate this Contract by way of a written notice to the PEI."],
            ]}
          />
        </Clause>
        <Clause n="3.3">Where any of the Refund Events in Clauses 3.1(d) to (e) has occurred, the PEI shall forthwith terminate this Contract by way of a written notice to the Contracting Party.</Clause>
        <Clause n="3.4">If the Contract is terminated pursuant to Clause 3.2(b) read with Clause 3.1(a), the PEI shall refund all Course Fees and Miscellaneous Fees paid by the Contracting Party within seven (7) working days of the termination.</Clause>
        <Clause n="3.5">If the Contract is terminated pursuant to Clause 3.2(b) read with either Clause 3.1(b) or Clause 3.1(c), the PEI shall refund the Course Fees and Miscellaneous Fees in proportion to the uncompleted portion or duration of the Course, whichever is higher, to the Contracting Party within seven (7) working days of the termination.</Clause>
        <Clause n="3.6">If the Contract is terminated pursuant to Clause 3.3 or Clause 3.2(c) read with Clause 3.1(a), the PEI shall refund all Course Fees and Miscellaneous Fees paid by the Contracting Party within seven (7) working days of the termination.</Clause>
        <Clause n="3.7">If the Contract is terminated pursuant to Clause 3.2(c) read with either Clause 3.1(b) or Clause 3.1(c), the PEI shall refund the Course Fees and Miscellaneous Fees in proportion to the uncompleted portion or duration of the Course, whichever is higher, to the Contracting Party within seven (7) working days of the termination.</Clause>
        <Clause n="3.8">
          <span className="font-semibold">Refund for Withdrawal During the Cooling-Off Period:</span>
          <p className="mt-1">Notwithstanding anything herein contained, the Contracting Party shall be entitled to, without any liability whatsoever to the PEI, forthwith terminate the Contract at any time within the Cooling-Off Period by way of a written notice to the PEI. The PEI shall return all Course Fees and Miscellaneous Fees paid to it within seven (7) working days of the receipt of the written notice.</p>
        </Clause>
        <Clause n="3.9">
          <span className="font-semibold">Refund for Withdrawal Outside the Cooling-Off Period:</span>
          <p className="mt-1">Without prejudice to Clauses 3.1 to 3.8 above, the Contracting Party may terminate the Contract at any time before the Course Completion Date by providing a written notice to the PEI. Upon receipt of such notice, the PEI shall within seven (7) working days, refund to the Contracting Party such amount (if any) as determined in accordance with Schedule D.</p>
        </Clause>
      </Page>

      {/* Clause 4 */}
      <Page>
        <H>4. ADDITIONAL INFORMATION</H>
        <Clause n="4.1">This Contract shall be interpreted in accordance with the laws of Singapore. Subject to the Private Education (Dispute Resolution Schemes) Regulations 2016, the courts of Singapore shall have exclusive jurisdiction to settle any claim, dispute or disagreement arising out of or relating to this Contract.</Clause>
        <Clause n="4.2">If any provision of this Contract is adjudged to be illegal, invalid or unenforceable, in whole or in part, such provision or part of it shall, to the extent that it is illegal, invalid or unenforceable, be deemed not to form part of this Contract and shall not affect the validity, legality and enforceability of the remainder of this Contract.</Clause>
        <Clause n="4.3">The PEI shall treat all personal information provided by the Student or Contracting Party as strictly confidential and shall not disclose any such personal information to any third-party, unless it has obtained the prior written consent of the Contracting Party or such disclosure is required under the law.</Clause>
        <Clause n="4.4">This Contract contains the whole agreement between the parties in respect of its subject matter and supersedes all previous discussions, correspondences and understanding between the parties in respect of such subject matter.</Clause>
        <Clause n="4.5">In no event shall any delay, failure or omission on the part of either party in exercising any right, power, privilege, claim or remedy arising under or pursuant to this Contract constitute a waiver of that right, power, privilege, claim or remedy, unless expressly given in writing. No waiver of a breach of this Contract shall be deemed to be a waiver of any other or subsequent breach of this Contract.</Clause>
        <Clause n="4.6">If this Contract is also signed in or translated into any language other than English, the English language version shall prevail in the event of any inconsistency.</Clause>
        <Clause n="4.7">A person who is not a party to this Contract shall have no right under the Contracts (Right of Third Parties) Act 2001 to enforce any of its terms.</Clause>
      </Page>

      {/* Schedule A */}
      <Page>
        <h2 className="text-center font-bold">SCHEDULE A<br />COURSE DETAILS</h2>
        <table className="mt-4 w-full border-collapse text-[10.5pt]">
          <tbody>
            <Row label="1) Course title" value={d.courseTitle} />
            <Row label="2) Permitted Course Duration (in months)" note="Note: This does not include the period of the industrial attachment, if any." value={d.durationMonths} />
            <Row label="3) Whether the Course is a full-time or part-time Course" value={d.studyMode} />
            <Row label="4) Course Commencement Date (DD/MM/YYYY)" value={d.commencementDate} />
            <Row label="5) Course Completion Date (DD/MM/YYYY)" value={d.completionDate} />
            <Row label="6) Date of Commencement of studies if later than Course Commencement Date" note="Note: “N.A.” if both dates are the same" value={d.studiesStartDate} />
            <Row label="7) Qualification" note="(Name of qualification to be conferred on the Student upon the successful completion of the Course)" value={d.qualification} />
            <Row label="8) Developer/Proprietor of the Course" value={d.developer} />
            <Row label="9) Organisation which awards/confers the qualification" value={d.awardingBody} />
            <Row label="10) Course entry requirement(s)" value={d.entryRequirements} />
            <Row label="11) Course schedule (with modules and/or subjects referred to)" note="Note: Attachment(s) may be included to show the information." value={d.courseSchedule} />
            <Row label="12) Scheduled holidays (public and school) and/or semester/term breaks relevant to the Course" note="Note: Attachment(s) may be included to show the information." value={d.holidays} />
            <Row label="13) Examination and/or other assessment and/or assignment period(s)" note="Note: Attachment(s) may be included to show the information." value={d.assessmentPeriods} />
            <Row label="14) Expected final examination results release date (DD/MM/YYYY)" note="Note: The date shall not be more than three (3) months after the completion of the final examination, unless otherwise permitted by SWDA." value={d.resultsDate} />
            <Row label="15) Expected date of conferment of the qualification (DD/MM/YYYY)" value={d.conferDate} />
            <Row label="16) Does the Course include any industrial attachment?" value={d.industrialAttachment} />
            <Row label="17) Duration of the industrial attachment" value={d.attachmentDuration} />
          </tbody>
        </table>
      </Page>

      {/* Schedules B and C */}
      <Page>
        <h2 className="text-center font-bold">SCHEDULE B<br />COURSE FEES</h2>
        <table className="mt-4 w-full border-collapse text-[10.5pt]">
          <thead>
            <tr>
              <th className={`${cells} text-left`}>Fees Breakdown<div className="font-normal italic text-[8.5pt]">Note: Show full breakdown of total payable course fees.</div></th>
              <th className={`${cells} w-[32%]`}>Total Payable (with GST, if any) (S$)</th>
            </tr>
          </thead>
          <tbody>
            {d.feeLines.map((f, i) => (
              <tr key={i}>
                <td className={cells}>{f.item}</td>
                <td className={`${cells} text-right`}>{f.amount}</td>
              </tr>
            ))}
            <tr className="font-bold">
              <td className={cells}>Total Course Fees Payable</td>
              <td className={`${cells} text-right`}>{d.totalFee}</td>
            </tr>
          </tbody>
        </table>

        <h3 className="mt-6 text-center font-bold">INSTALMENT SCHEDULE</h3>
        <table className="mt-3 w-full border-collapse text-[10.5pt]">
          <thead>
            <tr>
              <th className={`${cells} text-left`}>Instalment<sup>1</sup> Schedule</th>
              <th className={cells}>Amount (with GST, if any) (S$)</th>
              <th className={cells}>Date Due<sup>2</sup></th>
            </tr>
          </thead>
          <tbody>
            {d.instalments.map((it, i) => (
              <tr key={i}>
                <td className={cells}>{it.label || `Instalment ${i + 1}`}</td>
                <td className={`${cells} text-right`}>{it.amount}</td>
                <td className={`${cells} text-center`}>{it.due || "N.A."}</td>
              </tr>
            ))}
            <tr className="font-bold">
              <td className={cells}>Total Course Fees Payable:</td>
              <td className={`${cells} text-right`}>{d.totalFee}</td>
              <td className={cells} />
            </tr>
          </tbody>
        </table>
        <div className="mt-3 text-[9pt] grid gap-1">
          <p>1. Each instalment amount shall not exceed the following:</p>
          {(Object.keys(INSTALMENT_CAPS) as (keyof typeof INSTALMENT_CAPS)[]).map((k) => (
            <p key={k} className="pl-5">
              •&nbsp;&nbsp;<span className={d.instalmentCap === k ? "" : "line-through"}>{INSTALMENT_CAPS[k]}*</span>{k === "none" ? "." : "; or"}
            </p>
          ))}
          <p>* Delete as appropriate by striking through.</p>
          <p>2. Each instalment after the first shall be collected within one week before the next payment scheduled.</p>
        </div>

        <h2 className="mt-8 text-center font-bold">SCHEDULE C<br />MISCELLANEOUS FEES</h2>
        <table className="mt-4 w-full border-collapse text-[10.5pt]">
          <thead>
            <tr>
              <th className={`${cells} text-left`}>Type and Purpose of Fees<div className="font-normal italic text-[8.5pt]">Examples include late payment fees, replacement of student ID, re-taking examinations</div></th>
              <th className={`${cells} w-[32%]`}>Amount (with GST, if any) (S$)</th>
            </tr>
          </thead>
          <tbody>
            {d.miscFees.length === 0 ? (
              <tr>
                <td className={cells}>No collection of miscellaneous fees</td>
                <td className={`${cells} text-center`}>Nil</td>
              </tr>
            ) : (
              d.miscFees.map((f, i) => (
                <tr key={i}>
                  <td className={cells}>{f.item}</td>
                  <td className={`${cells} text-right`}>{f.amount}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </Page>

      {/* Schedules D and E */}
      <Page>
        <h2 className="text-center font-bold">SCHEDULE D<br />REFUND POLICY</h2>
        <table className="mt-4 w-full border-collapse text-[10.5pt]">
          <thead>
            <tr>
              <th className={`${cells} w-[38%]`}>% of [the amount of Course Fees and Miscellaneous Fees paid under Schedules B and C]</th>
              <th className={cells}>If the Contracting Party’s written notice of withdrawal is received:</th>
            </tr>
          </thead>
          <tbody>
            {d.refund.map((r, i) => (
              <tr key={i}>
                <td className={`${cells} text-center`}>[{r.pct}]</td>
                <td className={cells}>{r.when}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <h2 className="mt-8 text-center font-bold">SCHEDULE E<br />SECTION 3: REFUND EVENTS</h2>
        <table className="mt-4 w-full border-collapse text-[9.5pt] text-center">
          <tbody>
            <tr className="align-top">
              <td className={cells}><b>Section 3.1(a):</b> PEI cannot commence Course on the Course Commencement Date</td>
              <td className={cells}><b>Section 3.1(b):</b> PEI cannot complete the Course on the Course Completion Date</td>
              <td className={cells}><b>Section 3.1(c):</b> PEI terminates the Course before the Course Completion Date</td>
              <td className={cells}><b>Section 3.1(d):</b> Student does not meet entry or matriculation requirements in Schedule A</td>
              <td className={cells}><b>Section 3.1(e):</b> Student’s Student Pass application rejected by the ICA.</td>
            </tr>
            <tr>
              <td className={cells} colSpan={3}>↓ PEI to recommend alternative study arrangements</td>
              <td className={cells} colSpan={2} rowSpan={3}>↓ Immediate termination of the Contract by the PEI and full refund</td>
            </tr>
            <tr className="align-top">
              <td className={cells} colSpan={2}>PEI cannot recommend alternative study arrangements or such arrangements are not accepted by the Student</td>
              <td className={cells}>PEI recommends alternative study arrangements and these are accepted by the Student</td>
            </tr>
            <tr className="align-top text-left">
              <td className={cells} colSpan={2}>
                <b>Clause 3.1(a)</b> – Termination of Contract by Contracting Party and full refund
                <br />
                <b>Clauses 3.1(b) and (c)</b> – Termination of Contract by Contracting Party and pro-rata refund
              </td>
              <td className={cells}>
                <b>Clause 3.1(a)</b> – Automatic termination of this Contract and full refund. New contract to be signed
                <br />
                <b>Clauses 3.1(b) and (c)</b> – Automatic termination of this Contract and pro-rata refund. New contract to be signed
              </td>
            </tr>
          </tbody>
        </table>
      </Page>

      {/* Signatures */}
      <Page>
        <p>The parties hereby acknowledge and agree to the terms stated in this Contract.</p>
        <p className="mt-8 font-bold">SIGNED by the PEI</p>
        <div className="mt-3 h-16 flex items-end">
          {d.peiSignature && <img src={d.peiSignature} alt={`Signature of ${d.peiSignatory}`} className="h-16 w-auto" />}
        </div>
        <div className="border-t border-[#333] w-[18rem] pt-1">Authorised Signatory of the PEI</div>
        <p className="mt-1">Name: {d.peiSignatory}</p>
        <p>Date: {d.peiSignedDate || d.contractDate}</p>

        <p className="mt-12 font-bold">SIGNED by the Contracting Party</p>
        <div className="mt-3 h-16 flex items-end">
          {signed?.image && <img src={signed.image} alt={`Signature of ${signed.name}`} className="h-16 w-auto" />}
        </div>
        <div className="border-t border-[#333] w-[18rem] pt-1" />
        <p className="mt-1">Name of Contracting Party: {signed?.name || party}</p>
        <p>Date: {signed?.date ?? ""}</p>
      </Page>

        </>
      )}

      {/* Form 12 */}
      {part !== "contract" && (
      <Page footer="Regulation 25(5)(b)" onePage>
        <h2 className="text-center font-bold">
          FORM 12<br />PRIVATE EDUCATION ACT<br />(No. 21 of 2009)
        </h2>
        <h2 className="mt-3 text-center font-bold">PRIVATE EDUCATION REGULATIONS</h2>
        <h2 className="mt-3 text-center font-bold">ADVISORY NOTE TO STUDENTS</h2>
        <p className="mt-5">This note is for a prospective student.</p>
        <p className="mt-3">You are strongly encouraged to thoroughly research on the private education institution (PEI) conducting the course before signing up for any course. You should consider, for example, the reputation of the PEI, the teacher-student ratio of its classes, the qualifications of the teaching staff, and the course materials provided by the PEI.</p>
        <p className="mt-3">By signing and returning the Student Contract (the “Contract”), you agree to the terms and conditions which will bind you and the PEI, if you accept the PEI’s offer of a place in a course of study offered or provided by the PEI.</p>
        <p className="mt-3">You should ask the PEI to allow you to read a copy of the Contract (with all blanks filled in and options selected) in both English and the official language of your home country, if necessary. For your own protection, you should review all the PEI’s policies, and check carefully that you agree to all the terms of the Contract, including the details relating to each of the following sections, before signing the Contract:</p>
        <Sub
          items={[
            ["a.", "The duration of the course, including holidays and examination schedules, and contact hours by days and week;"],
            ["b.", "The total fees payable, including course fees and other related costs;"],
            ["c.", "Dates when respective payments are due;"],
            ["d.", "The refund policy in the event of voluntary withdrawal (by you) or enforced dismissal from the course or programme (by PEI);"],
            ["e.", "The Fee Protection Scheme you are subscribed to and its coverage;"],
            ["f.", "The dispute resolution methods available; and"],
            ["g.", "Information about the PEI's policies on academic and disciplinary matters."],
            ["h.", "The degree or diploma or qualification which will be awarded to you upon successful completion of the course."],
          ]}
        />
        <p className="mt-3">If you have any doubt about the contents of the Contract, or if the terms are different from what the agent or the PEI have informed you previously, or advertised, you should always seek advice and/or clarifications before signing the Contract.</p>
        <hr className="my-5 print:my-3 border-dashed border-[#333]" />
        <p className="italic">This portion below is to be completed by the signatory of the Student Contract, i.e. either the student, or if the student is below the age of 18, his parent or guardian.</p>
        {/* Laid out as the regulator's Form 12: captions under the blanks, the inapplicable choice struck through. */}
        <p className="mt-4 leading-[1.6]">
          I, <Field value={party} caption="(name of student/parent/guardian)" />, NRIC/Passport number <Field value={minor ? d.guardianId : d.studentId} caption="(NRIC/passport no.)" />;
        </p>
        <p className="mt-2 leading-[1.6]">
          have read and understood this advisory note before signing the Student Contract for {minor ? <s>myself</s> : "myself"} / {minor ? "my ward" : <s>my ward</s>}** (
          <Field value={minor ? d.studentName : ""} caption="(name of ward)" /> <Field value={minor ? d.studentId : ""} caption="(NRIC/passport)" />)
        </p>
        <p className="mt-2 leading-[1.6]">
          with <Field value={pei.name} caption="(name of PEI)" />
        </p>
        <div className="mt-4 print:mt-1 h-14 flex items-end justify-end">
          {signed?.image && <img src={signed.image} alt={`Signature of ${signed.name}`} className="h-14 w-auto" />}
        </div>
        <div className="ml-auto w-[18rem] border-t border-[#333] pt-1 text-center text-[9.5pt] italic">(signature of student or parent / guardian)</div>
        <p className="mt-2 text-right">Date: {signed?.date ?? "________________"}</p>
        <p className="mt-4 print:mt-2 text-[9pt]">*Please delete whichever is inapplicable.</p>
      </Page>
      )}
    </div>
  );
}

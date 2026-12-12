/**
 * PEI-Student Contract (Standard PEI-Student Contract Version 4.0) and the
 * Form 12 advisory note, generated for one student in one class.
 *
 * The clauses are the regulator's standard text and are rendered by
 * src/components/portal/ContractDocument.tsx; only the Schedule A–D fields
 * below vary. An admin or the Principal prepares the contract, the student
 * reads the advisory note and signs in the LMS, and the fields are frozen
 * once signed.
 */
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { classSessions, classes, courseModules, courses, studentContracts, users } from "@/db/schema";
import { GST_RATE, courseFee } from "@/lib/course-fee";
import { proposalFor } from "@/lib/course-proposals";
import { formatDate } from "@/lib/lms";
import { certificateSignatory } from "@/lib/certificates";
import { AI_GOVERNANCE_OFFER, AI_GOVERNANCE_SLUG } from "@/lib/ai-governance-intake";

export const CONTRACT_STATUSES = ["draft", "sent", "signed", "void"] as const;
export type ContractStatus = (typeof CONTRACT_STATUSES)[number];

export type Instalment = { label: string; amount: string; due: string };
export type FeeLine = { item: string; amount: string };
export type RefundRow = { pct: string; when: string };

export type ContractData = {
  // Parties
  studentName: string;
  studentId: string; // NRIC / FIN / passport number
  guardianName: string; // only when the student is under 18
  guardianId: string;
  // Schedule A
  courseTitle: string;
  durationMonths: string;
  studyMode: string; // Full-time | Part-time
  commencementDate: string; // DD/MM/YYYY
  completionDate: string;
  studiesStartDate: string;
  qualification: string;
  developer: string;
  awardingBody: string;
  entryRequirements: string;
  courseSchedule: string;
  holidays: string;
  assessmentPeriods: string;
  resultsDate: string;
  conferDate: string;
  industrialAttachment: string; // Yes | No
  attachmentDuration: string;
  // Schedule B
  feeLines: FeeLine[];
  totalFee: string;
  instalments: Instalment[];
  instalmentCap: "edutrust" | "iwc" | "none";
  // Schedule C
  miscFees: FeeLine[];
  // Schedule D
  refund: RefundRow[];
  // Clause 2.5
  latePaymentDays: string;
  // Signing
  contractDate: string;
  peiSignatory: string;
  // Stamped when the student signs: the Principal's signature, countersigning for the PEI.
  peiTitle: string;
  peiSignature: string; // data:image/… URL or https:// link; empty until countersigned
  peiSignedDate: string;
  // The signed PDF's Google Drive link (the PDF itself is never kept on the server).
  signedPdfUrl: string;
};

export const INSTALMENT_CAPS: Record<ContractData["instalmentCap"], string> = {
  edutrust: "12 months’ worth of Course Fees for EduTrust certified PEIs",
  iwc: "6 months’ worth of Course Fees for non-EduTrust-certified PEIs with Industry-Wide Course Fee Insurance Scheme (IWC)",
  none: "2 months’ worth of Course Fees for non-EduTrust-certified PEIs without IWC",
};

/** Schedule D as on the academy's approved sample contract. */
export const DEFAULT_REFUND: RefundRow[] = [
  { pct: "100%", when: "more than 30 working days before the Course Commencement Date" },
  { pct: "50%", when: "on or before, but not more than 10 working days before the Course Commencement Date" },
  { pct: "0%", when: "after, but not more than 10 working days after the Course Commencement Date" },
  { pct: "0%", when: "more than 10 working days after the Course Commencement Date" },
];

const text = (v: unknown, max = 2000): string => (typeof v === "string" ? v.trim().slice(0, max) : "");

function rows<T>(v: unknown, map: (r: Record<string, unknown>) => T | null, max = 12): T[] {
  if (!Array.isArray(v)) return [];
  return v
    .slice(0, max)
    .map((r) => (r && typeof r === "object" ? map(r as Record<string, unknown>) : null))
    .filter((r): r is T => r !== null);
}

/** Clean stored or submitted JSON into a full ContractData (never trusts shape). */
export function normaliseContract(raw: unknown): ContractData {
  const d = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const cap = text(d.instalmentCap);
  const refund = rows<RefundRow>(d.refund, (r) => {
    const when = text(r.when, 300);
    return when ? { pct: text(r.pct, 16), when } : null;
  });
  return {
    studentName: text(d.studentName, 255),
    studentId: text(d.studentId, 32),
    guardianName: text(d.guardianName, 255),
    guardianId: text(d.guardianId, 32),
    courseTitle: text(d.courseTitle, 500),
    durationMonths: text(d.durationMonths, 64),
    studyMode: text(d.studyMode, 32) || "Part-time",
    commencementDate: text(d.commencementDate, 32),
    completionDate: text(d.completionDate, 64),
    studiesStartDate: text(d.studiesStartDate, 32) || "N.A.",
    qualification: text(d.qualification, 500),
    developer: text(d.developer, 255),
    awardingBody: text(d.awardingBody, 255),
    entryRequirements: text(d.entryRequirements),
    courseSchedule: text(d.courseSchedule, 6000),
    holidays: text(d.holidays),
    assessmentPeriods: text(d.assessmentPeriods),
    resultsDate: text(d.resultsDate, 32),
    conferDate: text(d.conferDate, 32),
    industrialAttachment: text(d.industrialAttachment, 8) === "Yes" ? "Yes" : "No",
    attachmentDuration: text(d.attachmentDuration, 64) || "N.A.",
    feeLines: rows<FeeLine>(d.feeLines, (r) => {
      const item = text(r.item, 255);
      return item ? { item, amount: text(r.amount, 32) } : null;
    }),
    totalFee: text(d.totalFee, 32),
    instalments: rows<Instalment>(d.instalments, (r) => {
      const amount = text(r.amount, 32);
      return amount ? { label: text(r.label, 64), amount, due: text(r.due, 64) } : null;
    }),
    instalmentCap: cap === "edutrust" || cap === "iwc" ? cap : "none",
    miscFees: rows<FeeLine>(d.miscFees, (r) => {
      const item = text(r.item, 255);
      return item ? { item, amount: text(r.amount, 32) } : null;
    }),
    refund: refund.length ? refund : DEFAULT_REFUND,
    latePaymentDays: text(d.latePaymentDays, 8) || "7",
    contractDate: text(d.contractDate, 32),
    peiSignatory: text(d.peiSignatory, 255),
    peiTitle: text(d.peiTitle, 255),
    peiSignature: signatureImage(d.peiSignature),
    peiSignedDate: text(d.peiSignedDate, 32),
    signedPdfUrl: /^https:\/\/drive\.google\.com\//.test(text(d.signedPdfUrl, 500)) ? text(d.signedPdfUrl, 500) : "",
  };
}

/** A signature image the contract may show: a PNG/JPEG data URL or an https link; anything else is dropped. */
function signatureImage(v: unknown): string {
  const s = typeof v === "string" ? v.trim() : "";
  if (s.length > 400_000) return "";
  return /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(s) || /^https:\/\/\S+$/.test(s) ? s : "";
}

/** "2026-12-08" → "08/12/2026" (the contract's DD/MM/YYYY). */
export function dmy(iso: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? "");
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
}

function addMonths(iso: string, months: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + months);
  return d.toISOString().slice(0, 10);
}

/**
 * The AI Security and Governance full-certificate promotion (S$1,000 + GST,
 * two equal instalments: before the first class and after Module 1).
 * It applies to a whole-course class (no module) starting within the offer
 * period, or with no start date yet while the offer has not ended.
 */
function promotionApplies(slug: string, moduleId: number | null, startIso: string | null, todayIso: string): boolean {
  if (slug !== AI_GOVERNANCE_SLUG || moduleId) return false;
  if (startIso) return startIso >= AI_GOVERNANCE_OFFER.startsOn && startIso <= AI_GOVERNANCE_OFFER.endsOn;
  return todayIso <= AI_GOVERNANCE_OFFER.endsOn;
}

function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function money(n: number): string {
  return `S$${n.toLocaleString("en-SG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** "S$1,962.00" → 1962; NaN when it is not an amount. */
export function parseAmount(v: string): number {
  return Number(v.replace(/[^0-9.]/g, "") || NaN);
}

/**
 * Split a total into instalments that each stay within `capMonths` months'
 * worth of course fees. Later instalments fall due one week before the period
 * they pay for (Schedule B, note 2).
 */
export function planInstalments(total: number, months: number, capMonths: number, startIso: string | null, todayIso: string): Instalment[] {
  const n = Math.max(1, Math.ceil((months || 1) / capMonths));
  const each = Math.floor((total / n) * 100) / 100;
  const ordinal = (i: number) => `${i}${i === 1 ? "st" : i === 2 ? "nd" : i === 3 ? "rd" : "th"} instalment`;
  return Array.from({ length: n }, (_, i) => {
    const amount = i === n - 1 ? total - each * (n - 1) : each;
    let due = "";
    // The first is due by the first class, or today when the class has already started.
    if (i === 0) due = formatDate(startIso && startIso > todayIso ? startIso : todayIso);
    else if (startIso) due = formatDate(addDays(startIso, Math.round(i * capMonths * 30.4) - 7));
    return { label: ordinal(i + 1), amount: money(amount), due };
  });
}

/** Months as a number from "2.5 months (part-time)" or "~2.5"; 0 when unknown. */
function monthsOf(v: string): number {
  const m = /(\d+(?:\.\d+)?)/.exec(v);
  return m ? Number(m[1]) : 0;
}

/** The contract fields for a student in a class, from the course proposal and the class. */
export async function contractDefaults(classId: number, userId: number): Promise<ContractData | null> {
  const [row] = await db
    .select({ cls: classes, course: courses })
    .from(classes)
    .innerJoin(courses, eq(courses.id, classes.courseId))
    .where(eq(classes.id, classId))
    .limit(1);
  const [student] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!row || !student) return null;
  const { cls, course } = row;
  const [mods, sessions, signer] = await Promise.all([
    db.select().from(courseModules).where(eq(courseModules.courseId, course.id)).orderBy(asc(courseModules.sortOrder), asc(courseModules.id)),
    db.select().from(classSessions).where(eq(classSessions.classId, classId)).orderBy(asc(classSessions.sessionDate), asc(classSessions.startTime)),
    certificateSignatory(),
  ]);
  const proposal = proposalFor(course.slug);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Singapore" });

  const fee = courseFee(Math.max(1, mods.length));
  const promo = promotionApplies(course.slug, cls.moduleId, cls.startDate, today) ? AI_GOVERNANCE_OFFER : null;
  const months = monthsOf(proposal?.durationMonths ?? "");
  // The promotion's second instalment: after Module 1, and never sooner than two months after the first.
  const module1End = sessions.filter((s) => s.moduleId && s.moduleId === mods[0]?.id).at(-1)?.sessionDate;
  const second = addMonths(today, 2);
  const end = cls.endDate ?? sessions.at(-1)?.sessionDate ?? null;
  // Exam sessions are the module's sessions with no lesson ("Generate timetable"); a title match only
  // for older timetables, and never on "assess" (a topic such as "AI Risk Assessment" is not an exam).
  const assessments = sessions.some((s) => s.moduleId && !s.lessonId)
    ? sessions.filter((s) => s.moduleId && !s.lessonId)
    : sessions.filter((s) => /\bexam\b/i.test(s.title ?? ""));

  const moduleHours = mods.reduce((sum, m) => sum + (Number(/(\d+)\s*hours?/i.exec(m.duration ?? "")?.[1]) || 0), 0);
  const schedule = [
    cls.schedule,
    proposal?.classFrequency ? `Class frequency: ${proposal.classFrequency}` : "",
    // Hours of the modules this class actually runs; the proposal's figure only when they state none.
    moduleHours ? `Total course hours: ${moduleHours}` : proposal?.totalCourseHours ? `Total course hours: ${proposal.totalCourseHours}` : "",
    ...mods.map((m) => `${m.title}${m.sessions ? ` (${m.sessions}${m.duration ? `, ${m.duration}` : ""})` : ""}`),
    sessions.length ? "The dated session timetable is in the LMS class page." : "",
  ]
    .filter(Boolean)
    .join("\n");

  return normaliseContract({
    studentName: student.name,
    studentId: student.idNumber ?? "",
    courseTitle: course.title,
    // The contract states a duration, not an estimate: drop a leading "~" or "approximately".
    durationMonths: (proposal?.durationMonths ?? "").replace(/^(~|approx(imately)?\.?)\s*/i, ""),
    studyMode: /full/i.test(proposal?.fullOrPartTime ?? "") ? "Full-time" : "Part-time",
    commencementDate: dmy(cls.startDate),
    completionDate: dmy(end),
    qualification: proposal?.qualification || course.title,
    developer: "Tertiary Infotech Academy Pte. Ltd.",
    awardingBody: "Tertiary Infotech Academy Pte. Ltd.",
    entryRequirements: proposal?.entryRequirements ?? "",
    courseSchedule: schedule,
    holidays: "Singapore public holidays. No class is held on a public holiday; an affected session is rescheduled and shown in the LMS calendar.",
    assessmentPeriods: assessments.length
      ? assessments.map((s) => `${s.title}: ${formatDate(s.sessionDate)}`).join("\n")
      : mods.map((m, i) => `Module ${i + 1}: assessment in the last session of the module`).join("\n"),
    resultsDate: end ? dmy(addDays(end, 7)) : "",
    conferDate: end ? dmy(addDays(end, 7)) : "",
    ...(promo
      ? {
          feeLines: [
            { item: `Course fee (${mods.length || 1} modules, ${AI_GOVERNANCE_OFFER.dates} promotion)`, amount: money(promo.beforeGst) },
            { item: `GST (${Math.round(GST_RATE * 100)}%)`, amount: money(promo.includingGst - promo.beforeGst) },
          ],
          totalFee: money(promo.includingGst),
          instalments: [
            { label: "1st instalment", amount: money(promo.instalment), due: `${formatDate(cls.startDate && cls.startDate > today ? cls.startDate : today)} (before the first class)` },
            {
              label: "2nd instalment",
              amount: money(promo.includingGst - promo.instalment),
              due: module1End ? `${formatDate(module1End > second ? module1End : second)} (after Module 1)` : "After Module 1",
            },
          ],
        }
      : {
          feeLines: [
            { item: `Course fee (${mods.length || 1} module${mods.length === 1 ? "" : "s"})`, amount: money(fee.excl) },
            { item: `GST (${Math.round(GST_RATE * 100)}%)`, amount: money(fee.incl - fee.excl) },
          ],
          totalFee: money(fee.incl),
          instalments: planInstalments(fee.incl, months, 2, cls.startDate, today),
        }),
    instalmentCap: "none",
    miscFees: [],
    refund: DEFAULT_REFUND,
    contractDate: formatDate(today),
    peiSignatory: signer.name,
  });
}

/**
 * Compliance checks an admin should see before sending: instalment cap,
 * totals and missing fields. Empty when the contract is ready.
 */
export function contractWarnings(d: ContractData): string[] {
  const out: string[] = [];
  if (!d.studentId) out.push("The student's NRIC, FIN or passport number is missing.");
  if (!d.commencementDate || !d.completionDate) out.push("Set the course commencement and completion dates.");
  if (!d.entryRequirements) out.push("Schedule A item 10 (course entry requirements) is empty.");
  if (!d.peiSignatory) out.push("Add the PEI's authorised signatory (Company Settings → Principal, or type a name here).");
  const total = parseAmount(d.totalFee);
  const parts = d.instalments.map((i) => parseAmount(i.amount));
  if (!Number.isFinite(total) || total <= 0) out.push("Enter the total course fees payable.");
  if (!parts.length) out.push("Add at least one instalment to Schedule B.");
  else if (parts.some((p) => !Number.isFinite(p))) out.push("Every instalment needs an amount.");
  else {
    const sum = parts.reduce((a, b) => a + b, 0);
    if (Number.isFinite(total) && Math.abs(sum - total) > 0.01) {
      out.push(`The instalments add up to ${money(sum)}, not the total of ${money(total)}.`);
    }
    const months = monthsOf(d.durationMonths);
    const capMonths = d.instalmentCap === "edutrust" ? 12 : d.instalmentCap === "iwc" ? 6 : 2;
    if (months > 0 && Number.isFinite(total)) {
      const cap = (total / months) * capMonths;
      if (parts.some((p) => p > cap + 0.01)) {
        out.push(`An instalment is above ${capMonths} months' worth of course fees (${money(cap)}), the limit for the option chosen in Schedule B.`);
      }
    }
  }
  return out;
}

export function contractNo(runCode: string, userId: number): string {
  return `SC-${runCode}-${userId}`;
}

/** Create the draft contract for a student in a class (or return the one that exists). */
export async function ensureContract(classId: number, userId: number, createdById: number | null) {
  const [existing] = await db
    .select()
    .from(studentContracts)
    .where(and(eq(studentContracts.classId, classId), eq(studentContracts.userId, userId)))
    .limit(1);
  if (existing) return existing;
  const data = await contractDefaults(classId, userId);
  if (!data) return null;
  const [cls] = await db.select({ runCode: classes.runCode }).from(classes).where(eq(classes.id, classId)).limit(1);
  const [created] = await db
    .insert(studentContracts)
    .values({ contractNo: contractNo(cls.runCode, userId), classId, userId, data, createdById })
    .onConflictDoNothing()
    .returning();
  if (created) return created;
  const [again] = await db
    .select()
    .from(studentContracts)
    .where(and(eq(studentContracts.classId, classId), eq(studentContracts.userId, userId)))
    .limit(1);
  return again ?? null;
}

/** One contract with its class, course and student. */
export async function loadContract(id: number) {
  if (!Number.isInteger(id)) return null;
  const [row] = await db
    .select({ contract: studentContracts, cls: classes, course: courses, student: users })
    .from(studentContracts)
    .innerJoin(classes, eq(classes.id, studentContracts.classId))
    .innerJoin(courses, eq(courses.id, classes.courseId))
    .innerJoin(users, eq(users.id, studentContracts.userId))
    .where(eq(studentContracts.id, id))
    .limit(1);
  return row ?? null;
}

/**
 * Agentic Workflows: what the academy's systems do on their own, drawn as
 * animated flow charts like ai-lms-tms's (components/training-provider/
 * DirectApplicationFlowChart.tsx): steps, decisions, emails, the steps where a
 * person acts, and the escalation checkpoints (src/lib/escalation-points.ts) on
 * each decision's "No" branch.
 *
 * The charts follow the code. Each workflow names the code it describes
 * (`sources`); when that code changes, change the workflow here in the same
 * commit. Email recipients are described by where they are kept (a template, a
 * setting, a constant in code), never written out.
 *
 * Pure data (type-only imports), safe in client components. Each workflow's
 * Active / Inactive / Stopped status is in src/lib/agentic-workflow-status.ts.
 */
import type { EscalationKind } from "@/lib/escalation-points";
import { LIFECYCLE_WORKFLOWS } from "@/lib/agentic-workflows-lifecycle";

export type WorkflowCategoryId = "admissions" | "delivery" | "assessment" | "changes" | "finance" | "governance" | "marketing";

export type WorkflowCategory = { id: WorkflowCategoryId; title: string; icon: string; description: string };

/** Sidebar and landing order. */
export const WORKFLOW_CATEGORIES: WorkflowCategory[] = [
  { id: "admissions", title: "Admissions & Enrolment", icon: "🎓", description: "Applications, enrolment and the PEI-Student Contract, and self-registration." },
  { id: "delivery", title: "Class Delivery", icon: "🏫", description: "Running the class: calendar, class emails, e-attendance and feedback." },
  { id: "assessment", title: "Assessment & Certification", icon: "🏅", description: "Exams, grading and certificates." },
  { id: "changes", title: "Changes & Refunds", icon: "🔁", description: "Cancelling or moving a class, and a student withdrawing." },
  { id: "finance", title: "Finance", icon: "💰", description: "Student invoices, receipts and teacher payouts." },
  { id: "governance", title: "Governance", icon: "🏛️", description: "Academic and Examination Board records." },
  { id: "marketing", title: "Marketing", icon: "📣", description: "Website leads, the blog and the newsletter." },
];

export type TriggerKind = "schedule" | "event" | "manual";
export type WorkflowTrigger = { kind: TriggerKind; text: string };
export const TRIGGER_LABEL: Record<TriggerKind, string> = { schedule: "Scheduled", event: "On an event", manual: "Staff action" };

export type WorkflowEmail = {
  name: string;
  /** Email template key (Company Settings → Email Templates), when the email has one. */
  template?: string;
  when: string;
  /** Who receives it, described by where the addresses are kept. */
  to: string;
};

/**
 * start / timer / process / end: an automatic step. decision: a diamond whose
 * "Yes" carries on down. email: the system sends an email. person: someone acts.
 */
export type NodeKind = "start" | "timer" | "process" | "email" | "person" | "decision" | "end";

export type FlowSystem = "Website" | "LMS" | "Staff" | "Student" | "Gmail" | "Google Drive" | "Google Calendar" | "QuickBooks" | "Claude" | "YouTube";

export type FlowNode = {
  kind: NodeKind;
  system: FlowSystem;
  title: string;
  lines?: string[];
  /** Decision: the escalation checkpoint on its "No" branch. */
  escalate?: EscalationKind;
  /** Decision: what the system does by itself on the "No" branch before a person is needed. */
  auto?: { title: string; lines: string[]; then: string };
  /** Decision with a normal side path; its `label` branch goes to the side, the other carries on. */
  side?: { label: "Yes" | "No"; title: string; lines: string[]; escalate?: EscalationKind };
  /** This step is another workflow: drawn with a link that opens it. */
  opens?: string;
};

export type AgenticWorkflow = {
  id: string;
  category: WorkflowCategoryId;
  title: string;
  /** Emoji shown in the sidebar and on the cards. */
  icon: string;
  description: string;
  /** Carried out by staff: shown as Manual, not Active. */
  manual?: boolean;
  /** When the chart last changed (ISO date), shown as "Workflow updated". */
  updated: string;
  /** A subflow: started by this parent workflow. */
  parent?: string;
  /** Subflow only: how the parent starts it (the chart's first box). */
  entry?: string[];
  triggers: WorkflowTrigger[];
  flow: FlowNode[];
  emails: WorkflowEmail[];
  /** The code this workflow describes. */
  sources: string[];
  /** Where staff see or change it. */
  manage?: { label: string; href: string }[];
};

const TEMPLATES = "Company Settings → Email Templates";
const MAIL = "Gmail OAuth, or SMTP when Gmail is not set or fails (Settings → Credentials)";

const CORE_WORKFLOWS: AgenticWorkflow[] = [
  // ── Admissions & Enrolment ────────────────────────────────────────────────
  {
    id: "programme-application",
    category: "admissions",
    title: "Programme Application",
    icon: "📝",
    description: "An applicant registers on the website; the application is saved, credited to its affiliate and emailed to admissions.",
    updated: "2026-12-19",
    triggers: [{ kind: "event", text: "An applicant submits the programme application form (/apply)." }],
    flow: [
      { kind: "start", system: "Website", title: "Applicant submits /apply", lines: ["Programme, preferred start, study mode and contact details", "From a programme's registration page: only what the contract needs (name as in NRIC or passport, ID type and number); the entry requirements are self-declared and checked by Admissions"] },
      {
        kind: "decision",
        system: "Website",
        title: "Passes the checks?",
        side: {
          label: "No",
          title: "Answered as if it worked",
          lines: ["More than 5 applications in 10 minutes from one address, a failed Turnstile captcha, or an address on the spam blocklist", "Nothing is saved or sent"],
        },
      },
      { kind: "process", system: "LMS", title: "Credit the affiliate", lines: ["The ref code from the tracking link is matched to an active affiliate", "An unknown or inactive code is saved, but credited to no one"] },
      { kind: "process", system: "LMS", title: "Save the application", lines: ["Saved under Applications before anything is emailed, so a failed email never loses it"] },
      {
        kind: "email",
        system: "Gmail",
        title: "Application emailed to admissions",
        lines: ["To and CC: the admissions list in code (APPLICATION_TO, APPLICATION_CC)", "Reply-To the applicant", "The ID number is masked to its last 4 characters"],
      },
      { kind: "decision", system: "Gmail", title: "Admissions emailed?", escalate: "application_email_failed" },
      { kind: "person", system: "Staff", title: "Staff review and enrol", lines: ["Under Applications (Admin, Principal, Marketing)", "Once the batch is confirmed, Admin or Principal enrols the applicant from the application"], opens: "enrolment-contract" },
      { kind: "end", system: "LMS", title: "Done", lines: ["The application stays on record with its affiliate"] },
    ],
    emails: [{ name: "Student application", when: "As soon as the application is saved", to: "The admissions team: a fixed To and CC list in code (APPLICATION_TO and APPLICATION_CC in src/lib/email.ts); replies go to the applicant." }],
    sources: ["src/app/api/apply/route.ts", "src/lib/email.ts", "src/app/admin/affiliates/referrals/page.tsx"],
    manage: [{ label: "Applications", href: "/admin/affiliates/referrals" }],
  },
  {
    id: "enrolment-contract",
    category: "admissions",
    title: "Enrolment and PEI-Student Contract",
    icon: "🧾",
    description: "Enrol a student, release the Standard PEI-Student Contract, then file, email and invoice it once the student signs.",
    updated: "2026-12-18",
    triggers: [
      { kind: "manual", text: "Admin or Principal enrols the student and releases the contract on Enrolments." },
      { kind: "event", text: "The student signs, in the LMS or through the private signing link." },
    ],
    flow: [
      { kind: "start", system: "Staff", title: "Admin or Principal enrols the student", lines: ["Enrolments → one form"] },
      { kind: "process", system: "LMS", title: "Account, class place, draft contract", lines: ["The student's account (if new) and their place in the class", "A draft contract filled in from the class and its course proposal"] },
      { kind: "email", system: "Gmail", title: "Enrolment email to the student", lines: ["Template class_enrolment, with the LMS sign-in link", "A failed email is reported on the page; the enrolment stands"] },
      { kind: "process", system: "Google Calendar", title: "Google Calendar Sync", opens: "google-calendar-sync", lines: ["After the page has answered: the student becomes a guest on the class's session events"] },
      { kind: "person", system: "Staff", title: "Staff check Schedules A to D and release", lines: ["The clause wording is the regulator's and is never edited, only the Schedule fields"] },
      { kind: "email", system: "Gmail", title: "Contract link emailed to the student", lines: ["Template student_contract; draft becomes sent", "The private signing link and its QR code (14 days, no sign-in) are on the enrolment page"] },
      { kind: "person", system: "Student", title: "Student signs", lines: ["Acknowledges the Form 12 Advisory Note, types their name and signs", "In the LMS, or through the private signing link"] },
      { kind: "process", system: "LMS", title: "Signed and frozen", lines: ["Dated that day, the Principal's countersignature (Company Settings) added", "Everything below runs after the page has answered"] },
      { kind: "process", system: "LMS", title: "Print the signed contract to PDF", lines: ["Headless Chromium"] },
      { kind: "decision", system: "LMS", title: "Signed PDF printed?", escalate: "contract_pdf_failed" },
      { kind: "process", system: "Google Drive", title: "File in Google Drive", lines: ["PEI projects folder / course / class / Student Contracts", "The Drive link is kept on the contract"] },
      { kind: "decision", system: "Google Drive", title: "Filed in Google Drive?", escalate: "contract_drive_failed" },
      { kind: "email", system: "Gmail", title: "Signed contract emailed", lines: ["Template student_contract_signed, with the PDF", "To the student; CC the academy's copies (SIGNED_CONTRACT_CC in code)"] },
      { kind: "decision", system: "Gmail", title: "Emailed to the student?", escalate: "contract_email_failed" },
      { kind: "process", system: "QuickBooks", title: "QuickBooks Invoice Subflow", opens: "quickbooks-invoice", lines: ["Then, whatever happened above: one invoice per Schedule B instalment when Auto invoice is on"] },
      { kind: "end", system: "LMS", title: "Class emails unlocked", lines: ["A sent or signed contract puts the student on the confirmation and welcome emails", "The module certificate email waits for a signed contract"] },
    ],
    emails: [
      { name: "Class enrolment", template: "class_enrolment", when: "When the student is enrolled", to: "The student." },
      { name: "Student contract", template: "student_contract", when: "When the contract is released", to: "The student, with the link to sign." },
      { name: "Signed student contract", template: "student_contract_signed", when: "Right after the student signs", to: "The student, with the signed PDF; CC the academy's copies, a fixed list in code (SIGNED_CONTRACT_CC in src/lib/contract-pdf.ts)." },
    ],
    sources: ["src/lib/enrolment.ts", "src/lib/contracts.ts", "src/lib/contract-sign.ts", "src/lib/contract-pdf.ts", "src/lib/drive-contracts.ts", "src/app/admin/enrolments/page.tsx", "src/app/admin/enrolments/[id]/page.tsx"],
    manage: [
      { label: "Enrolments", href: "/admin/enrolments" },
      { label: "Email Templates", href: "/admin/company/email-templates" },
    ],
  },
  {
    id: "self-registration",
    category: "admissions",
    title: "Self-Registration with a Course Run ID",
    icon: "🔑",
    description: "A student or teacher joins a class on the student sign-in page with the class's Course Run ID and an emailed code.",
    updated: "2026-12-18",
    triggers: [{ kind: "event", text: "Someone registers on /studentlogin with a Course Run ID." }],
    flow: [
      { kind: "start", system: "Website", title: "Registers with a Course Run ID", lines: ["On /studentlogin: name, email, phone, student or teacher"] },
      { kind: "decision", system: "LMS", title: "Class open?", side: { label: "No", title: "Refused on the page", lines: ["No class has that Course Run ID, or it is completed or cancelled"] } },
      { kind: "email", system: "Gmail", title: "6-digit code emailed", lines: ["Lasts 10 minutes, 5 tries, works once"] },
      { kind: "person", system: "Student", title: "Enters the code" },
      {
        kind: "decision",
        system: "LMS",
        title: "Registering as a student?",
        escalate: "teacher_pending",
        auto: {
          title: "Teacher joins as pending",
          lines: ["No Teacher role yet", "Signed in only if they already use the portal", "Someone already teaching the class (or withdrawn from it) keeps that place, and nothing is raised"],
          then: "Always: an Admin approves or removes them on the class page",
        },
      },
      { kind: "process", system: "LMS", title: "Enrolled in the class", lines: ["Student role, a place in the class (an earlier place is kept as it is, so a withdrawn student stays withdrawn)", "Signed in and taken to the class page"] },
      { kind: "end", system: "LMS", title: "No contract yet", lines: ["Self-registration opens no contract and does not touch the Google Calendar", "The class emails reach the student once a contract is released on Enrolments"] },
    ],
    emails: [{ name: "Registration code", when: "When the form is sent", to: "The person registering (the address they typed)." }],
    sources: ["src/app/api/session/register/route.ts", "src/app/api/session/register-verify/route.ts", "src/lib/class-registration.ts", "src/lib/login-codes.ts"],
    manage: [{ label: "Classes", href: "/admin/classes" }],
  },

  // ── Class Delivery ────────────────────────────────────────────────────────
  {
    id: "google-calendar-sync",
    category: "delivery",
    title: "Google Calendar Sync",
    icon: "📅",
    description: "Every class session is an event on the academy's Google Calendar, with the live class link and the class's people as guests.",
    updated: "2026-12-18",
    parent: "enrolment-contract",
    entry: [
      "After an enrolment, and after a class, its sessions or its members change, once the page has answered",
      "Or Sync to Google Calendar on the class's admin page",
    ],
    triggers: [
      { kind: "event", text: "After a class, its sessions or its members change (run once the page has answered)." },
      { kind: "manual", text: "Sync to Google Calendar on the class's admin page." },
    ],
    flow: [
      { kind: "decision", system: "Google Calendar", title: "Calendar chosen?", side: { label: "No", title: "Nothing is synced", lines: ["Off until google_calendar_id is saved on Settings → Credentials", "It uses the Gmail OAuth account; its token needs the Calendar scope"] } },
      { kind: "process", system: "Google Calendar", title: "One event per session", lines: ["Event ids are derived from the class and session ids, so a sync can be repeated safely", "Events of removed sessions, or of a cancelled class, are deleted"] },
      { kind: "process", system: "Google Calendar", title: "Guests", lines: ["The class's teachers and enrolled students", "They cannot invite others or see each other"] },
      { kind: "process", system: "Google Calendar", title: "Google Meet", lines: ["A live online class with no class link gets one Meet on its first session, saved as the class link", "Every session then carries that Meet"] },
      { kind: "decision", system: "Google Calendar", title: "Google accepted the events?", escalate: "calendar_sync_failed" },
      { kind: "end", system: "Google Calendar", title: "Synced, nobody notified", lines: ["Every insert, update and delete is written without Google notification emails"] },
    ],
    emails: [],
    sources: ["src/lib/google-calendar.ts", "src/app/admin/classes/[id]/page.tsx", "src/app/admin/enrolments/page.tsx", "src/app/lms/classes/[id]/page.tsx"],
    manage: [
      { label: "Admin Calendar", href: "/admin/calendar" },
      { label: "Credentials", href: "/admin/settings/credentials" },
    ],
  },
  {
    id: "class-emails",
    category: "delivery",
    title: "Class Confirmation and Welcome Emails",
    icon: "📨",
    description: "Before a class starts, its students get the class confirmation, then the Welcome to TIA PEI LMS email.",
    updated: "2026-12-18",
    triggers: [
      { kind: "schedule", text: "A clock started at server boot checks every 5 minutes. Each job sends from its time of day (default 10:00 SGT): the confirmation 7 days before the class starts, the welcome 3 days before. Each job is off until Admin switches it on." },
      { kind: "manual", text: "Preview who is due and Send what is due now, on Class Emails." },
    ],
    flow: [
      { kind: "timer", system: "LMS", title: "Every 5 minutes, from the job's time", lines: ["Default 10:00 SGT; each job off until switched on on Class Emails", "Confirmation: 7 days before the class starts · Welcome: 3 days before"] },
      { kind: "decision", system: "LMS", title: "Template has a To address?", escalate: "class_email_no_to" },
      { kind: "process", system: "LMS", title: "Pick the classes", lines: ["Not cancelled, not the app-review demo course, inside the job's window"] },
      { kind: "process", system: "LMS", title: "Pick the students", lines: ["Enrolled, active, with a contract for the class that is sent or signed", "Teachers and the To/CC addresses are never in Bcc; a student already emailed is skipped"] },
      { kind: "process", system: "LMS", title: "Claim, then send", lines: ["Each student is claimed in the class email log first, so two servers cannot send twice", "One message per class, students in Bcc, 50 at a time"] },
      { kind: "email", system: "Gmail", title: "Class email sent", lines: ["To and CC from the template, the students in Bcc", "Students who join later get it on a later run, in a message to only them"] },
      { kind: "decision", system: "Gmail", title: "Sent?", escalate: "class_email_failed" },
      { kind: "end", system: "LMS", title: "Logged", lines: ["Sent rows are kept; a failed send releases its claims for the next check"] },
    ],
    emails: [
      { name: "Class confirmation", template: "class_confirmation", when: "7 days before the class starts (Days before class on Class Emails)", to: `One message per class: To and CC as set on the template (${TEMPLATES}); the students in Bcc.` },
      { name: "Welcome to TIA PEI LMS", template: "class_welcome", when: "3 days before the class starts (Days before class on Class Emails)", to: `One message per class: To and CC as set on the template (${TEMPLATES}); the students in Bcc.` },
    ],
    sources: ["src/lib/class-emails.ts", "src/instrumentation.ts", "src/app/admin/company/class-emails/page.tsx"],
    manage: [
      { label: "Class Emails", href: "/admin/company/class-emails" },
      { label: "Email Templates", href: "/admin/company/email-templates" },
    ],
  },
  {
    id: "certificates",
    category: "assessment",
    title: "Module Certificates and Certificate Email",
    icon: "🏅",
    description: "Certificates are issued as each module is earned, and each module certificate is emailed to the student as a PDF.",
    updated: "2026-12-18",
    triggers: [
      { kind: "schedule", text: "The certificate email job sends from 18:30 SGT (checked every 5 minutes); off until Admin switches it on." },
      { kind: "event", text: "A student opens the LMS home or My Certificates, on the web or in the mobile app: what they have earned is issued." },
      { kind: "manual", text: "Admin marks a class completed, or the teacher issues certificates on the class page." },
    ],
    flow: [
      { kind: "timer", system: "LMS", title: "Every 5 minutes, from 18:30 SGT", lines: ["Off until switched on on Class Emails", "Classes that have started; students whose contract for the class is signed"] },
      { kind: "process", system: "LMS", title: "Issue what is earned", lines: ["A module certificate once its sessions are over and the student is Competent in every exam of the module", "The final certificate once every module certificate is held and the whole-course exams are Competent"] },
      { kind: "process", system: "LMS", title: "Pick who is due an email", lines: ["Module certificates whose module is over, student Competent, not yet emailed", "Each claimed in the class email log first (per student and module)"] },
      { kind: "process", system: "LMS", title: "Print the certificate to PDF", lines: ["Headless Chromium, from the certificate view"] },
      { kind: "email", system: "Gmail", title: "Certificate emailed", lines: ["Template module_certificate, to the student with the PDF; CC from the template", "The final certificate is not emailed by this job"] },
      { kind: "decision", system: "Gmail", title: "Printed and sent?", escalate: "certificate_email_failed" },
      { kind: "end", system: "LMS", title: "Logged", lines: ["Never twice: a failed send releases its claim for the next check"] },
    ],
    emails: [{ name: "Module congratulations and certificate", template: "module_certificate", when: "From 18:30 SGT, after the module is over and the student is Competent", to: `The student, with the certificate PDF; CC as set on the template (${TEMPLATES}).` }],
    sources: ["src/lib/certificates.ts", "src/lib/class-emails.ts", "src/lib/certificate-pdf.ts", "src/app/admin/classes/[id]/page.tsx", "src/app/lms/classes/[id]/page.tsx", "src/app/lms/page.tsx", "src/app/lms/certificates/page.tsx", "src/app/api/mobile/v1/certificates/route.ts"],
    manage: [
      { label: "Class Emails", href: "/admin/company/class-emails" },
      { label: "Classes", href: "/admin/classes" },
    ],
  },
  {
    id: "e-attendance",
    category: "delivery",
    title: "E-Attendance Check-in",
    icon: "🖊️",
    description: "Students check in to each session from the class QR code with their name, email and a signature; no sign-in.",
    updated: "2027-01-02",
    triggers: [{ kind: "event", text: "A student or teacher scans the class's check-in QR code." }],
    flow: [
      { kind: "start", system: "Student", title: "Scans the class QR code", lines: ["One permanent signed check-in link per class, shown as a QR by the teacher", "No sign-in: Student or Teacher, name, email, phone (optional)"] },
      { kind: "decision", system: "LMS", title: "Session open for check-in?", side: { label: "No", title: "Check-in refused", lines: ["Open from the start of a session to its end (Singapore time)", "The teacher can mark by hand"] } },
      { kind: "person", system: "Student", title: "Signs on the screen", lines: ["The signature must contain ink", "A teacher chooses Teacher and must use the assigned teacher's email"] },
      { kind: "decision", system: "LMS", title: "Email on the class list?", side: { label: "No", title: "Recorded as a walk-in", lines: ["On the attendance record only: no LMS access, emails, certificates or invoices", "The teacher can remove a walk-in"] } },
      { kind: "process", system: "LMS", title: "Marked present", lines: ["The WhatsApp group is offered after the first session only"] },
      { kind: "person", system: "Staff", title: "Teacher signs and checks the marks", lines: ["Present or Absent with a reason; the page refreshes every 20 seconds while nothing is unsaved", "A student with no mark counts as absent"] },
      { kind: "end", system: "LMS", title: "Attendance sheet", lines: ["Printable sheet, one page per class day, and Excel download"] },
    ],
    emails: [],
    sources: ["src/lib/attendance.ts", "src/lib/checkin-actions.ts", "src/app/checkin/[classId]/[sig]/page.tsx", "src/lib/walkins.ts", "src/lib/attendance-sheet.ts"],
    manage: [{ label: "E-Attendance", href: "/lms/attendance" }],
  },

  // ── Finance ───────────────────────────────────────────────────────────────
  {
    id: "quickbooks-invoice",
    category: "finance",
    title: "QuickBooks Invoice Subflow",
    icon: "🧮",
    description: "When a student signs the PEI-Student Contract, QuickBooks makes one invoice per Schedule B instalment and emails the first.",
    updated: "2026-12-18",
    parent: "enrolment-contract",
    entry: [
      "Right after the student signs, after the signed PDF step (whether or not it was filed and emailed)",
      "Or Create QuickBooks invoices on the contract's admin page",
    ],
    triggers: [
      { kind: "event", text: "A student signs the PEI-Student Contract (fees may only be collected once it is signed)." },
      { kind: "manual", text: "Create QuickBooks invoices, or Send now, on the contract's admin page." },
    ],
    flow: [
      { kind: "decision", system: "LMS", title: "Auto invoice on?", side: { label: "No", title: "Nothing is made by itself", lines: ["Auto invoice is off on Company Settings → QuickBooks", "Staff can still press Create QuickBooks invoices on the contract"] } },
      { kind: "decision", system: "QuickBooks", title: "QuickBooks connected?", escalate: "qbo_not_ready" },
      { kind: "process", system: "QuickBooks", title: "Find or create the customer", lines: ["An existing customer with the student's exact email is used as it is, never edited", "Otherwise a new customer named \"Name (PEI)\""] },
      {
        kind: "process",
        system: "QuickBooks",
        title: "One invoice per Schedule B instalment",
        lines: [
          "Numbered PEI<yy>-<mmdd>-<n>, never ai-lms-tms's TC numbers",
          "The course fee item and its GST code; GST included when Schedule B has a GST line",
          "Due date read from Schedule B; each instalment claimed first, so it is never made twice",
        ],
      },
      { kind: "decision", system: "QuickBooks", title: "Invoices created?", escalate: "qbo_invoice_failed" },
      { kind: "email", system: "QuickBooks", title: "QuickBooks emails the first invoice", lines: ["QuickBooks's own invoice email, with its pay-online link when QuickBooks Payments is on", "Any other instalment already due within the window is sent too"] },
      { kind: "decision", system: "QuickBooks", title: "Emailed by QuickBooks?", escalate: "qbo_send_failed" },
      { kind: "process", system: "LMS", title: "Instalment Invoices", opens: "instalment-invoices", lines: ["Later instalments are emailed before they fall due, and payments are read back"] },
      { kind: "end", system: "LMS", title: "On the contract page", lines: ["Each invoice, its status and its QuickBooks link, under QuickBooks invoices"] },
    ],
    emails: [{ name: "QuickBooks invoice", when: "Right after signing, for the first instalment", to: "The student, by QuickBooks itself (the invoice's Bill email)." }],
    sources: ["src/lib/quickbooks-invoices.ts", "src/lib/quickbooks.ts", "src/lib/contract-sign.ts", "src/app/admin/company/quickbooks/page.tsx", "src/app/admin/enrolments/[id]/page.tsx"],
    manage: [
      { label: "QuickBooks", href: "/admin/company/quickbooks" },
      { label: "Enrolments", href: "/admin/enrolments" },
    ],
  },
  {
    id: "instalment-invoices",
    category: "finance",
    title: "Instalment Invoices and Payments",
    icon: "⏰",
    description: "Every hour, QuickBooks emails each later instalment before it falls due, and payments made in QuickBooks are marked here.",
    updated: "2026-12-18",
    triggers: [{ kind: "schedule", text: "A clock started at server boot runs every hour (first check 3 minutes after boot) while QuickBooks is connected." }],
    flow: [
      { kind: "timer", system: "LMS", title: "Every hour", lines: ["Only while QuickBooks is connected", "A claim left half-made for an hour is cleared first"] },
      { kind: "decision", system: "LMS", title: "Due date readable?", escalate: "qbo_due_date_unclear", auto: { title: "Not sent by itself", lines: ["An instalment whose Schedule B due text has no date is flagged when the invoice is made"], then: "Always: a person sends it when it falls due" } },
      { kind: "process", system: "LMS", title: "Pick what is due", lines: ["Unpaid invoices made in QuickBooks and not yet emailed", "The first instalment, and any due within Send days before (default 14)"] },
      { kind: "decision", system: "LMS", title: "Contract still signed?", escalate: "qbo_contract_void" },
      { kind: "email", system: "QuickBooks", title: "QuickBooks emails the invoice", lines: ["To the student's email on the invoice"] },
      { kind: "decision", system: "QuickBooks", title: "Emailed by QuickBooks?", escalate: "qbo_send_failed" },
      { kind: "process", system: "QuickBooks", title: "Read payments back", lines: ["Only the invoices ai-pei made", "No balance left: marked paid here; a zero total: marked void"] },
      { kind: "end", system: "LMS", title: "Up to date", lines: ["Paid invoices show as Fees paid on the student's LMS home; Enrolments counts the unpaid ones"] },
    ],
    emails: [{ name: "QuickBooks invoice", when: "Send days before each later instalment falls due (Company Settings → QuickBooks)", to: "The student, by QuickBooks itself (the invoice's Bill email)." }],
    sources: ["src/lib/quickbooks-invoices.ts", "src/instrumentation.ts"],
    manage: [{ label: "QuickBooks", href: "/admin/company/quickbooks" }],
  },

  // ── Marketing ─────────────────────────────────────────────────────────────
  {
    id: "lead-capture",
    category: "marketing",
    title: "Website Lead Capture",
    icon: "📥",
    description: "Every enquiry form on the website is saved as a scored lead and emailed to the team.",
    updated: "2026-12-18",
    triggers: [{ kind: "event", text: "A visitor sends a website enquiry form (each form posts its own source)." }],
    flow: [
      { kind: "start", system: "Website", title: "Visitor sends an enquiry", lines: ["Each form posts its own source"] },
      { kind: "decision", system: "Website", title: "Passes the checks?", side: { label: "No", title: "Answered as if it worked", lines: ["More than 8 enquiries in 10 minutes from one address, a failed Turnstile captcha, or an address on the spam blocklist", "Nothing is saved or sent"] } },
      { kind: "process", system: "LMS", title: "Score and save the lead", lines: ["Saved before anything is emailed, so a failed email never loses it"] },
      { kind: "email", system: "Gmail", title: "Lead notification", lines: ["To and CC from Site Settings → Lead Email; Reply-To the sender"] },
      { kind: "decision", system: "Gmail", title: "Team emailed?", escalate: "lead_email_failed" },
      { kind: "end", system: "LMS", title: "On Leads", lines: ["Followed up by the team"] },
    ],
    emails: [{ name: "Lead notification", when: "As soon as the lead is saved", to: "To and CC as set in Site Settings → Lead Email; replies go to the sender." }],
    sources: ["src/app/api/contact/route.ts", "src/lib/email.ts", "src/lib/site-settings.ts"],
    manage: [
      { label: "Leads", href: "/admin/leads" },
      { label: "Lead Email", href: "/admin/settings/lead-email" },
    ],
  },
  {
    id: "blog-pipeline",
    category: "marketing",
    title: "Blog Review Pipeline",
    icon: "✍️",
    description: "A course topic becomes a drafted article, is reviewed, and is published in the next Tuesday or Friday slot.",
    updated: "2026-12-18",
    triggers: [
      { kind: "manual", text: "Write now on a queued topic; Approve or Request changes on a post." },
      { kind: "event", text: "Due posts are published when the Blog Pipeline page opens, or when an external scheduler calls POST /api/cron/blog-publish-due (Bearer SYNC_API_TOKEN). The app itself runs no timer for this." },
    ],
    flow: [
      { kind: "person", system: "Staff", title: "Queue a course topic, then Write now", lines: ["A course with a brief and links"] },
      { kind: "process", system: "Claude", title: "Draft the article", lines: ["Claude Agent SDK; the draft goes to Pending Review"] },
      { kind: "email", system: "Gmail", title: "Reviewers emailed", lines: ["Each reviewer on the Blog Pipeline page (setting blog_pipeline_reviewers)"] },
      { kind: "decision", system: "Gmail", title: "Every reviewer emailed?", escalate: "blog_review_not_sent" },
      { kind: "person", system: "Staff", title: "Reviewer decides" },
      { kind: "decision", system: "LMS", title: "Approved?", side: { label: "No", title: "Request changes", lines: ["A post written from a course is redrafted with the feedback and goes back to Pending Review", "A hand-written post waits for its author to edit it and send it again"] } },
      { kind: "process", system: "LMS", title: "Booked in the next slot", lines: ["Next free Tuesday or Friday 09:00 SGT, or published at once"] },
      { kind: "end", system: "Website", title: "Published when due", lines: ["When the Blog Pipeline page opens, or the external publish-due call"] },
    ],
    emails: [{ name: "Post waiting for review", when: "When a draft enters Pending Review", to: "Each reviewer in the reviewers list on the Blog Pipeline page (setting blog_pipeline_reviewers)." }],
    sources: ["src/lib/blog-pipeline.ts", "src/app/admin/marketing/blog/page.tsx", "src/app/api/cron/blog-publish-due/route.ts"],
    manage: [{ label: "Blog Pipeline", href: "/admin/marketing/blog" }],
  },
  {
    id: "youtube-blog",
    category: "marketing",
    title: "YouTube Video to Blog Post",
    icon: "🎬",
    description: "The latest video from the configured YouTube channel is turned into a blog post.",
    updated: "2026-12-18",
    triggers: [
      { kind: "manual", text: "Run now on Site Settings → Blog Schedule, or POST /api/cron/weekly-blog (Bearer SYNC_API_TOKEN)." },
      { kind: "schedule", text: "Weekly cron (default Sunday 09:00 SGT), armed when the Blog Schedule settings are saved and again at every server start while the schedule is switched on. Each run publishes its post at once, or saves a draft when Auto-approve is off." },
    ],
    flow: [
      { kind: "timer", system: "LMS", title: "Blog Schedule cron, or Run now", lines: ["Armed at server start while switched on, and when Blog Schedule is saved"] },
      { kind: "decision", system: "YouTube", title: "A new video?", side: { label: "No", title: "Run skipped", lines: ["Every recent video from the channel is already written up"] } },
      { kind: "process", system: "Claude", title: "Pick the topic and write", lines: ["A topic picker and a writer (Claude Agent SDK) turn the transcript into an article", "A refusal skips the run"] },
      { kind: "decision", system: "Claude", title: "Post written?", escalate: "youtube_blog_failed" },
      { kind: "decision", system: "LMS", title: "Auto-approve on?", side: { label: "No", title: "Saved as a draft", lines: ["For review on Posts"] } },
      { kind: "process", system: "Website", title: "Published", lines: ["Auto-approve is on by default", "With Push to production on (the default), a run on a local copy also sends the post to the live site"] },
      { kind: "end", system: "LMS", title: "Run recorded", lines: ["Trigger, status and post, on Blog Schedule"] },
    ],
    emails: [],
    sources: ["src/lib/blog-jobs/weekly-blog.ts", "src/lib/scheduler.ts", "src/app/admin/settings/blog-schedule/actions.ts", "src/app/api/cron/weekly-blog/route.ts"],
    manage: [{ label: "Blog Schedule", href: "/admin/settings/blog-schedule" }],
  },
  {
    id: "newsletter",
    category: "marketing",
    title: "Newsletter Campaigns",
    icon: "📰",
    description: "A campaign is sent to the subscriber list in small batches, each email with its own unsubscribe link.",
    updated: "2026-12-18",
    triggers: [{ kind: "manual", text: "Send the next batch on the campaign's page." }],
    flow: [
      { kind: "person", system: "Staff", title: "Send the next batch", lines: ["Subscribers are added from pasted lines (email, or name and email)"] },
      { kind: "process", system: "LMS", title: "The next 40 subscribers", lines: ["To stay within Gmail's daily limit"] },
      { kind: "decision", system: "Gmail", title: "Mail credentials work?", side: { label: "No", title: "The batch stops", lines: ["Those already emailed are recorded; the rest are still waiting once mail is fixed"] } },
      { kind: "email", system: "Gmail", title: "One email each", lines: [`Sent through ${MAIL}`, "Each carries a personal unsubscribe link", "Each recipient is recorded before moving on, so a batch can be re-run safely", "An email that fails for another reason is recorded as failed and not tried again"] },
      { kind: "end", system: "LMS", title: "Batch done", lines: ["The campaign page shows who is still waiting"] },
    ],
    emails: [{ name: "Newsletter campaign", template: "newsletter_footer", when: "Each time staff send a batch", to: "Each subscribed address on the newsletter list, one email each." }],
    sources: ["src/lib/newsletter.ts", "src/app/admin/marketing/newsletter/[id]/page.tsx", "src/app/api/newsletter/unsubscribe/route.ts"],
    manage: [{ label: "Newsletter", href: "/admin/marketing/newsletter" }],
  },
];

export const AGENTIC_WORKFLOWS: AgenticWorkflow[] = [...CORE_WORKFLOWS, ...LIFECYCLE_WORKFLOWS];

export function categoryOf(id: string | undefined): WorkflowCategory | undefined {
  return WORKFLOW_CATEGORIES.find((c) => c.id === id);
}

export function workflowOf(id: string | undefined): AgenticWorkflow | undefined {
  return AGENTIC_WORKFLOWS.find((w) => w.id === id);
}

export function workflowsIn(category: WorkflowCategoryId): AgenticWorkflow[] {
  return AGENTIC_WORKFLOWS.filter((w) => w.category === category);
}

/** The workflows that open this one as a step (its parents in practice). */
export function openedBy(id: string): AgenticWorkflow[] {
  return AGENTIC_WORKFLOWS.filter((w) => w.flow.some((n) => n.opens === id));
}

/** The escalation checkpoints of a workflow, in the order its chart reaches them (E1, E2, …). */
export function checkpointsOf(workflow: AgenticWorkflow): EscalationKind[] {
  const kinds = workflow.flow.map((n) => n.escalate ?? n.side?.escalate).filter((k): k is EscalationKind => !!k);
  return [...new Set(kinds)];
}

/** "E3": the checkpoint's number on the workflow's chart, or null when the chart does not draw it. */
export function checkpointNo(workflowId: string, kind: EscalationKind): string | null {
  const w = workflowOf(workflowId);
  if (!w) return null;
  const i = checkpointsOf(w).indexOf(kind);
  return i < 0 ? null : `E${i + 1}`;
}

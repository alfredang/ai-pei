import { eq } from "drizzle-orm";
import { db } from "@/db";
import { emailTemplates } from "@/db/staff-schema";

/**
 * Editable transactional emails (Company Settings → Email Templates).
 * The keys and their placeholders are fixed here; admins edit only the
 * subject and HTML. A key with no saved row uses its default below.
 */
export type TemplateDef = {
  key: string;
  label: string;
  description: string;
  variables: { token: string; description: string }[];
  subject: string;
  html: string;
  /**
   * Class emails only (src/lib/class-emails.ts). "class": one message per class, To and
   * CC as set here, every student in Bcc. "student": one message per student, To that
   * student, CC as set here. "alert": the Agentic Workflows escalation alerts, To and CC
   * as set here (src/lib/escalations.ts). The To/CC below are the defaults; Admin edits them.
   */
  addressing?: { mode: "class" | "student" | "alert"; to: string; cc: string };
};

const wrap = (inner: string) => `<div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:auto;color:#0B1F17">
${inner}
<p style="color:#4F6358;font-size:13px;margin-top:24px">Tertiary Infotech Academy</p>
</div>`;

const CLASS_VARIABLES = [
      { token: "{COURSE}", description: "Course title" },
      { token: "{CLASS}", description: "Course Run ID" },
      { token: "{START_DATE}", description: "First session date" },
      { token: "{END_DATE}", description: "Last session date" },
      { token: "{SCHEDULE}", description: "Class days and times, e.g. Mon, Wed, Fri 7–10 PM SGT" },
      { token: "{FIRST_SESSION}", description: "Day, date and time of the first session" },
      { token: "{SESSIONS}", description: "Number of sessions" },
      { token: "{TEACHERS}", description: "The class's teachers" },
      { token: "{MEETING_URL}", description: "Live class link, the same for every session (the LMS sign-in page until one is set)" },
      { token: "{LMS_URL}", description: "LMS sign-in page" },
    ];

export const EMAIL_TEMPLATES: TemplateDef[] = [
  {
    key: "login_code",
    label: "Sign-in code",
    description: "Sent when someone asks for a one-time code on /adminlogin or /studentlogin.",
    variables: [{ token: "{CODE}", description: "The 6-digit code" }],
    subject: "{CODE} is your Tertiary Infotech Academy code",
    html: wrap(`<h2 style="margin:0 0 12px">Your sign-in code</h2>
<p>Use this code to sign in. It expires in 10 minutes.</p>
<p style="font-size:32px;letter-spacing:8px;font-weight:700;color:#047857;margin:16px 0">{CODE}</p>
<p style="color:#4F6358;font-size:13px">If you did not ask for this code, you can ignore this email.</p>`),
  },
  {
    key: "register_code",
    label: "Registration code",
    description: "Sent to confirm a new student or teacher registration with a Course Run ID.",
    variables: [
      { token: "{CODE}", description: "The 6-digit code" },
      { token: "{NAME}", description: "The person's name" },
    ],
    subject: "{CODE} is your Tertiary Infotech Academy registration code",
    html: wrap(`<h2 style="margin:0 0 12px">Confirm your registration</h2>
<p>Hi {NAME}, use this code to confirm your registration. It expires in 10 minutes.</p>
<p style="font-size:32px;letter-spacing:8px;font-weight:700;color:#047857;margin:16px 0">{CODE}</p>`),
  },
  {
    key: "class_enrolment",
    label: "Class enrolment",
    description: "Welcome email when a student is enrolled in a class.",
    variables: [
      { token: "{NAME}", description: "Student's name" },
      { token: "{COURSE}", description: "Course title" },
      { token: "{CLASS}", description: "Course Run ID / class code" },
      { token: "{START_DATE}", description: "First session date" },
      { token: "{LMS_URL}", description: "Link to the LMS sign-in page" },
    ],
    subject: "You're enrolled: {COURSE}",
    html: wrap(`<h2 style="margin:0 0 12px">Welcome to {COURSE}</h2>
<p>Hi {NAME},</p>
<p>You are enrolled in class <strong>{CLASS}</strong>, starting <strong>{START_DATE}</strong>. Classes are live online.</p>
<p>Your class links, materials and announcements are in the LMS: <a href="{LMS_URL}">{LMS_URL}</a></p>`),
  },
  {
    key: "student_contract",
    label: "Student contract",
    description: "Sent when the student contract is released to the student to read and sign.",
    variables: [
      { token: "{NAME}", description: "Student's name" },
      { token: "{COURSE}", description: "Course title" },
      { token: "{CLASS}", description: "Course Run ID / class code" },
      { token: "{CONTRACT_NO}", description: "Contract number" },
      { token: "{CONTRACT_URL}", description: "Link to read, sign and download the contract" },
    ],
    subject: "Your student contract for {COURSE}",
    html: wrap(`<h2 style="margin:0 0 12px">Your student contract</h2>
<p>Hi {NAME},</p>
<p>Your PEI-Student Contract <strong>{CONTRACT_NO}</strong> for <strong>{COURSE}</strong> (class {CLASS}) is ready.</p>
<p>Please read the Advisory Note to Students (Form 12) and the contract, then sign it online. You can print it or save it as a PDF from the same page.</p>
<p><a href="{CONTRACT_URL}">Open my student contract</a></p>
<p style="color:#4F6358;font-size:13px">Sign in with the email address this message was sent to. You have a 7-working-day cooling-off period from the date you sign.</p>`),
  },
  {
    key: "student_contract_signed",
    label: "Signed student contract",
    description: "Sent with the signed contract as a PDF once the student has signed and the Principal has countersigned (copied to the academy).",
    variables: [
      { token: "{NAME}", description: "Student's name" },
      { token: "{COURSE}", description: "Course title" },
      { token: "{CLASS}", description: "Course Run ID / class code" },
      { token: "{CONTRACT_NO}", description: "Contract number" },
      { token: "{SIGNED_DATE}", description: "Date the student signed" },
      { token: "{CONTRACT_URL}", description: "Link to the contract in the LMS" },
    ],
    subject: "Your signed student contract {CONTRACT_NO}",
    html: wrap(`<h2 style="margin:0 0 12px">Your signed student contract</h2>
<p>Hi {NAME},</p>
<p>Thank you for signing your PEI-Student Contract <strong>{CONTRACT_NO}</strong> for <strong>{COURSE}</strong> (class {CLASS}) on {SIGNED_DATE}. The academy has countersigned it, and a PDF copy is attached for your records.</p>
<p>You can also open it at any time in the LMS: <a href="{CONTRACT_URL}">My student contract</a>.</p>
<p style="color:#4F6358;font-size:13px">You have a 7-working-day cooling-off period from {SIGNED_DATE}. To withdraw within that period, reply to this email.</p>`),
  },
  {
    key: "certificate_issued",
    label: "Certificate issued",
    description: "Sent when a student's certificate is ready to download.",
    variables: [
      { token: "{NAME}", description: "Student's name" },
      { token: "{COURSE}", description: "Course title" },
      { token: "{CERT_URL}", description: "Certificate download link" },
    ],
    subject: "Your certificate for {COURSE}",
    html: wrap(`<h2 style="margin:0 0 12px">Congratulations, {NAME}</h2>
<p>Your certificate for <strong>{COURSE}</strong> is ready.</p>
<p><a href="{CERT_URL}">Download your certificate</a></p>`),
  },
  {
    key: "class_confirmation",
    label: "Class confirmation",
    description: "Sent automatically 7 days before a class starts (Company Settings → Class Emails): one email per class, To and CC below, every student whose contract has been sent or signed in Bcc. A student enrolled later gets it on the next run.",
    addressing: { mode: "class", to: "support@tertiaryinfotech.com", cc: "danny@tertiaryinfotech.com, angch@tertiaryinfotech.com" },
    variables: CLASS_VARIABLES,
    subject: "Class Confirmation: {COURSE} ({CLASS}) starts {START_DATE}",
    html: wrap(`<h2 style="margin:0 0 12px">Your class is confirmed</h2>
<p>Dear Student,</p>
<p>We are pleased to confirm your place in <strong>{COURSE}</strong>.</p>
<table style="border-collapse:collapse;margin:12px 0;font-size:14px">
<tr><td style="padding:4px 12px 4px 0;color:#4F6358">Course Run ID</td><td style="padding:4px 0"><strong>{CLASS}</strong></td></tr>
<tr><td style="padding:4px 12px 4px 0;color:#4F6358">Dates</td><td style="padding:4px 0">{START_DATE} to {END_DATE}</td></tr>
<tr><td style="padding:4px 12px 4px 0;color:#4F6358">Schedule</td><td style="padding:4px 0">{SCHEDULE}, {SESSIONS} live online sessions</td></tr>
<tr><td style="padding:4px 12px 4px 0;color:#4F6358">First session</td><td style="padding:4px 0">{FIRST_SESSION}</td></tr>
<tr><td style="padding:4px 12px 4px 0;color:#4F6358">Teachers</td><td style="padding:4px 0">{TEACHERS}</td></tr>
<tr><td style="padding:4px 12px 4px 0;color:#4F6358">Live class link</td><td style="padding:4px 0"><a href="{MEETING_URL}">{MEETING_URL}</a> (the same link for every session)</td></tr>
</table>
<p>Before the first session, please make sure you have a computer with a webcam, a microphone and a stable internet connection, and keep the class dates free.</p>
<p>Your timetable, class materials and announcements are in the LMS: <a href="{LMS_URL}">{LMS_URL}</a>. We will send your LMS welcome email a few days before the class starts.</p>
<p>If you have any questions, simply reply to this email.</p>`),
  },
  {
    key: "class_welcome",
    label: "Welcome to TIA PEI LMS",
    description: "Sent automatically at 10 AM, 3 days before a class starts (Company Settings → Class Emails): one email per class, To and CC below, every student whose contract has been sent or signed in Bcc.",
    addressing: { mode: "class", to: "support@tertiaryinfotech.com", cc: "danny@tertiaryinfotech.com, angch@tertiaryinfotech.com" },
    variables: CLASS_VARIABLES,
    subject: "Welcome to TIA PEI LMS - {COURSE}",
    html: wrap(`<h2 style="margin:0 0 12px">Welcome to TIA PEI LMS</h2>
<p>Dear Student,</p>
<p>Your class <strong>{COURSE}</strong> ({CLASS}) starts on <strong>{FIRST_SESSION}</strong>. Everything you need for the class is in the Tertiary Infotech Academy LMS.</p>
<h3 style="margin:20px 0 8px;font-size:16px">Your live class link</h3>
<p style="margin:0 0 8px">Join every session, from the first one, with this Google Meet link. It is the same link for all sessions, so please keep this email.</p>
<p style="margin:0 0 8px"><a href="{MEETING_URL}" style="display:inline-block;background:#0B6E4F;color:#ffffff;text-decoration:none;font-weight:600;padding:10px 18px;border-radius:6px">Join the live class</a></p>
<p style="margin:0;font-size:14px"><a href="{MEETING_URL}">{MEETING_URL}</a></p>
<h3 style="margin:20px 0 8px;font-size:16px">How to sign in</h3>
<ol style="padding-left:20px;margin:0">
<li>Go to <a href="{LMS_URL}">{LMS_URL}</a>.</li>
<li>Enter the email address this message was sent to and ask for a sign-in code.</li>
<li>Type the 6-digit code from your inbox. No password is needed.</li>
</ol>
<h3 style="margin:20px 0 8px;font-size:16px">In the LMS you will find</h3>
<ul style="padding-left:20px;margin:0">
<li>your timetable ({SCHEDULE}) and the live class link</li>
<li>the courseware for each module, topic quizzes and your exams</li>
<li>announcements from your teachers, {TEACHERS}</li>
<li>your attendance: at each session, scan the class QR code or open the check-in link and sign</li>
<li>your certificates, as you complete each module</li>
</ul>
<p>We look forward to seeing you in class. If you cannot sign in, reply to this email.</p>`),
  },
  {
    key: "module_certificate",
    label: "Module congratulations and certificate",
    description: "Sent automatically at 6:30 PM once a module is over and the student is Competent in its exams (Company Settings → Class Emails): one email per student, To that student, CC below, with the Certificate of Achievement attached as a PDF.",
    addressing: { mode: "student", to: "", cc: "" },
    variables: [
      { token: "{NAME}", description: "Student's name" },
      { token: "{COURSE}", description: "Course title" },
      { token: "{CLASS}", description: "Course Run ID" },
      { token: "{MODULE}", description: "Module title" },
      { token: "{MODULE_NO}", description: "Module number" },
      { token: "{CERT_NO}", description: "Certificate number" },
      { token: "{CERT_URL}", description: "The certificate in the LMS" },
    ],
    subject: "Congratulations! Certificate of Achievement for Module {MODULE_NO}: {MODULE}",
    html: wrap(`<h2 style="margin:0 0 12px">Congratulations, {NAME}!</h2>
<p>You have successfully completed <strong>Module {MODULE_NO}: {MODULE}</strong> of <strong>{COURSE}</strong> ({CLASS}).</p>
<p>Your Certificate of Achievement <strong>{CERT_NO}</strong> is attached to this email as a PDF. You can also view and download it in the LMS at any time: <a href="{CERT_URL}">{CERT_URL}</a>.</p>
<p>Well done, and keep up the good work in the next module.</p>`),
  },
  {
    key: "escalation_alert",
    label: "Escalation alert",
    description:
      "Sent when an Agentic Workflow stops at an escalation checkpoint and a person is needed (Agentic Workflows → a workflow → Email Alerts). One email per open item, at most once a day while it stays open.",
    addressing: { mode: "alert", to: "danny@tertiaryinfotech.com", cc: "angch@tertiaryinfotech.com" },
    variables: [
      { token: "{CHECKPOINT}", description: "The checkpoint number in the workflow, e.g. E2" },
      { token: "{WORKFLOW}", description: "The workflow's name" },
      { token: "{TITLE}", description: "What happened" },
      { token: "{DETAIL}", description: "The item and the system's reason" },
      { token: "{ACTION}", description: "What to do" },
      { token: "{ITEM_URL}", description: "The page of the item (contract, class, lead …)" },
      { token: "{WORKFLOW_URL}", description: "The workflow's Email Alerts tab, where the item is resolved" },
    ],
    subject: "Action needed ({CHECKPOINT}): {TITLE}",
    html: wrap(`<h2 style="margin:0 0 12px;color:#B91C1C">Action needed: {TITLE}</h2>
<p><strong>{WORKFLOW}</strong> stopped at escalation checkpoint <strong>{CHECKPOINT}</strong> and needs a person.</p>
<p style="margin:12px 0;padding:10px 12px;background:#FEF2F2;border-left:4px solid #B91C1C">{DETAIL}</p>
<p><strong>What to do:</strong> {ACTION}</p>
<p><a href="{ITEM_URL}">Open the item</a> · <a href="{WORKFLOW_URL}">Open the workflow's Email Alerts</a></p>
<p style="color:#4F6358;font-size:13px">You get this alert at most once a day while the item stays open. Mark it resolved on the workflow's Email Alerts tab once it is fixed.</p>`),
  },
  {
    key: "class_cancelled",
    label: "Class cancelled",
    description: "Sent when a class is set to Cancelled: one email to each enrolled student and teacher.",
    addressing: { mode: "student", to: "", cc: "" },
    variables: [...CLASS_VARIABLES, { token: "{NAME}", description: "Recipient's name" }],
    subject: "Class cancelled: {COURSE} ({CLASS})",
    html: wrap(`<h2 style="margin:0 0 12px">Your class is cancelled</h2>
<p>Dear {NAME},</p>
<p>The class <strong>{COURSE}</strong> ({CLASS}), due to start on {START_DATE}, has been cancelled. Please do not join its live class link.</p>
<p>We will contact you about another class or a refund under the refund terms of your PEI-Student Contract. If you have any questions, simply reply to this email.</p>`),
  },
  {
    key: "session_rescheduled",
    label: "Session rescheduled",
    description: "Sent when staff move a session on the class's admin page: one email to each enrolled student and teacher.",
    addressing: { mode: "student", to: "", cc: "" },
    variables: [...CLASS_VARIABLES, { token: "{NAME}", description: "Recipient's name" }, { token: "{OLD_SESSION}", description: "The old date and time" }, { token: "{NEW_SESSION}", description: "The new date and time" }],
    subject: "Session moved: {COURSE} ({CLASS})",
    html: wrap(`<h2 style="margin:0 0 12px">A class session has moved</h2>
<p>Dear {NAME},</p>
<p>A session of <strong>{COURSE}</strong> ({CLASS}) has a new time.</p>
<p>Was: <s>{OLD_SESSION}</s><br>Now: <strong>{NEW_SESSION}</strong></p>
<p>The live class link is unchanged: <a href="{MEETING_URL}">{MEETING_URL}</a></p>`),
  },
  {
    key: "teacher_assigned",
    label: "Teacher assigned",
    description: "Sent to a teacher when staff add them to a class or approve their registration.",
    addressing: { mode: "student", to: "", cc: "" },
    variables: [...CLASS_VARIABLES, { token: "{NAME}", description: "Teacher's name" }],
    subject: "You are teaching {COURSE} ({CLASS})",
    html: wrap(`<h2 style="margin:0 0 12px">You have a class to teach</h2>
<p>Dear {NAME},</p>
<p>You are a teacher of <strong>{COURSE}</strong> ({CLASS}), starting {START_DATE}. {SCHEDULE}</p>
<p>Live class link: <a href="{MEETING_URL}">{MEETING_URL}</a></p>
<p>Your timetable and students are in the LMS: <a href="{LMS_URL}">{LMS_URL}</a>. If you cannot take this class, reply to this email.</p>`),
  },
  {
    key: "withdrawal_confirmation",
    label: "Withdrawal confirmation",
    description: "Sent to a student when staff mark them Withdrawn from a class. The CC gets a copy.",
    addressing: { mode: "student", to: "", cc: "angch@tertiaryinfotech.com" },
    variables: [...CLASS_VARIABLES, { token: "{NAME}", description: "Student's name" }],
    subject: "Withdrawal recorded: {COURSE} ({CLASS})",
    html: wrap(`<h2 style="margin:0 0 12px">Your withdrawal is recorded</h2>
<p>Dear {NAME},</p>
<p>You have been withdrawn from <strong>{COURSE}</strong> ({CLASS}).</p>
<p>Any refund follows the refund terms of your PEI-Student Contract. We will write to you about your fees. If you did not ask to withdraw, reply to this email at once.</p>`),
  },
  {
    key: "payment_receipt",
    label: "Payment receipt",
    description: "Sent to a student once an invoice is marked paid (by staff, or by the hourly QuickBooks check).",
    addressing: { mode: "student", to: "", cc: "" },
    variables: [...CLASS_VARIABLES, { token: "{NAME}", description: "Student's name" }, { token: "{INVOICE_NO}", description: "Invoice number" }, { token: "{DESCRIPTION}", description: "What was billed" }, { token: "{AMOUNT}", description: "Amount paid" }, { token: "{PAID_ON}", description: "Date paid" }],
    subject: "Payment received: invoice {INVOICE_NO}",
    html: wrap(`<h2 style="margin:0 0 12px">Payment received</h2>
<p>Dear {NAME},</p>
<p>We received <strong>{AMOUNT}</strong> on {PAID_ON} for invoice <strong>{INVOICE_NO}</strong>.</p>
<p>{DESCRIPTION}</p>
<p>Please keep this email as your record of payment.</p>`),
  },
  {
    key: "newsletter_footer",
    label: "Newsletter footer",
    description: "Added to the end of every newsletter. Must keep the {UNSUBSCRIBE_URL} link.",
    variables: [{ token: "{UNSUBSCRIBE_URL}", description: "One-click unsubscribe link for this subscriber" }],
    subject: "(not used)",
    html: `<hr style="border:none;border-top:1px solid #E2E8E4;margin:32px 0 12px">
<p style="font-family:Inter,Arial,sans-serif;color:#4F6358;font-size:12px;text-align:center">
You receive this because you subscribed to Tertiary Infotech Academy updates.
<a href="{UNSUBSCRIBE_URL}" style="color:#047857">Unsubscribe</a>
</p>`,
  },
];

export function templateDef(key: string): TemplateDef | undefined {
  return EMAIL_TEMPLATES.find((t) => t.key === key);
}

/** The saved subject/HTML for a key, or its default. */
export async function getEmailTemplate(key: string): Promise<{ subject: string; html: string }> {
  const def = templateDef(key);
  if (!def) throw new Error(`Unknown email template: ${key}`);
  try {
    const [row] = await db.select().from(emailTemplates).where(eq(emailTemplates.key, key)).limit(1);
    if (row) return { subject: row.subject, html: row.html };
  } catch {
    // Table missing or DB down: fall back to the default so emails still go out.
  }
  return { subject: def.subject, html: def.html };
}

/** Comma, semicolon or newline separated addresses: the valid ones (lower case, once each) and the rejects. */
export function parseAddressList(value: string | null | undefined): { valid: string[]; invalid: string[] } {
  const valid: string[] = [];
  const invalid: string[] = [];
  for (const part of String(value ?? "").split(/[,;\n]+/)) {
    const v = part.trim();
    if (!v) continue;
    if (!/^[^@\s<>,;"']+@[^@\s<>,;"']+\.[^@\s<>,;"']+$/.test(v)) invalid.push(v);
    else if (!valid.includes(v.toLowerCase())) valid.push(v.toLowerCase());
  }
  return { valid, invalid };
}

/** The To and CC of an addressed template: as saved by Admin, else its defaults. */
export async function getTemplateAddressing(key: string): Promise<{ to: string; cc: string }> {
  const def = templateDef(key);
  if (!def?.addressing) return { to: "", cc: "" };
  try {
    const [row] = await db
      .select({ to: emailTemplates.toList, cc: emailTemplates.ccList })
      .from(emailTemplates)
      .where(eq(emailTemplates.key, key))
      .limit(1);
    return { to: row?.to ?? def.addressing.to, cc: row?.cc ?? def.addressing.cc };
  } catch {
    return { to: def.addressing.to, cc: def.addressing.cc };
  }
}

const escapeHtml = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** Fill {TOKENS}. Values are HTML-escaped in the body; the subject gets them as plain text. */
export function fillTemplate(
  tpl: { subject: string; html: string },
  vars: Record<string, string>,
): { subject: string; html: string } {
  const sub = (s: string, esc: boolean) =>
    s.replace(/\{([A-Z_]+)\}/g, (m, k: string) => (k in vars ? (esc ? escapeHtml(vars[k]) : vars[k]) : m));
  return { subject: sub(tpl.subject, false), html: sub(tpl.html, true) };
}

/** Load and fill a template in one step, e.g. renderEmailTemplate("login_code", { CODE: "123456" }). */
export async function renderEmailTemplate(key: string, vars: Record<string, string>) {
  return fillTemplate(await getEmailTemplate(key), vars);
}

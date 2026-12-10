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
};

const wrap = (inner: string) => `<div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:auto;color:#0B1F17">
${inner}
<p style="color:#4F6358;font-size:13px;margin-top:24px">Tertiary Infotech Academy</p>
</div>`;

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

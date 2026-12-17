import { google } from "googleapis";
import nodemailer from "nodemailer";
import { getLeadEmailConfig, getLeadSourceLabels, resolveSourceLabel } from "./site-settings";
import { getCredential } from "./secrets";

const OAuth2 = google.auth.OAuth2;

export type MailAttachment = { filename: string; content: Buffer; contentType: string };
type Mail = { to: string; cc?: string[]; bcc?: string[]; replyTo?: string; subject: string; html: string; attachments?: MailAttachment[] };

const FROM_NAME = "Tertiary Infotech Academy";

async function loadGmailCreds() {
  const [user, clientId, clientSecret, refreshToken] = await Promise.all([
    getCredential("gmail_user"),
    getCredential("gmail_client_id"),
    getCredential("gmail_client_secret"),
    getCredential("gmail_refresh_token"),
  ]);
  if (!user || !clientId || !clientSecret || !refreshToken) return null;
  return { user, clientId, clientSecret, refreshToken };
}

async function loadSmtp() {
  const [host, port, user, password, from] = await Promise.all([
    getCredential("smtp_host"),
    getCredential("smtp_port"),
    getCredential("smtp_user"),
    getCredential("smtp_password"),
    getCredential("smtp_from"),
  ]);
  if (!host || !user || !password) return null;
  return { host, port: Number(port) || 587, user, password, from: from || user };
}

/** Which transport would send now: Gmail OAuth first, then SMTP; null when neither is set. */
export async function mailTransport(): Promise<"gmail" | "smtp" | null> {
  if (await loadGmailCreds()) return "gmail";
  if (await loadSmtp()) return "smtp";
  return null;
}

type GmailCreds = NonNullable<Awaited<ReturnType<typeof loadGmailCreds>>>;
type SmtpConfig = NonNullable<Awaited<ReturnType<typeof loadSmtp>>>;

async function sendViaGmail(creds: GmailCreds, mail: Mail) {
  const oauth2Client = new OAuth2(
    creds.clientId,
    creds.clientSecret,
    "https://developers.google.com/oauthplayground",
  );
  oauth2Client.setCredentials({ refresh_token: creds.refreshToken });
  const gmail = google.gmail({ version: "v1", auth: oauth2Client });
  const raw = buildRawMessage({
    from: `"${FROM_NAME}" <${creds.user}>`,
    to: mail.to,
    cc: mail.cc,
    bcc: mail.bcc,
    replyTo: mail.replyTo || creds.user,
    subject: mail.subject,
    html: mail.html,
    attachments: mail.attachments,
  });
  await gmail.users.messages.send({ userId: "me", requestBody: { raw } });
}

async function sendViaSmtp(cfg: SmtpConfig, mail: Mail) {
  const transporter = nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.port === 465, // 465 = implicit TLS; 587 upgrades with STARTTLS
    auth: { user: cfg.user, pass: cfg.password },
  });
  await transporter.sendMail({
    from: { name: FROM_NAME, address: cfg.from },
    to: mail.to,
    cc: mail.cc,
    bcc: mail.bcc,
    replyTo: mail.replyTo || cfg.from,
    subject: mail.subject,
    html: mail.html,
    attachments: mail.attachments?.map((a) => ({ filename: a.filename, content: a.content, contentType: a.contentType })),
  });
}

/**
 * Send one email: Gmail OAuth when it is set, otherwise SMTP. SMTP is also the
 * fallback when the Gmail send fails (a refresh token dies whenever the
 * mailbox password changes).
 */
async function deliver(mail: Mail) {
  const [gmail, smtp] = await Promise.all([loadGmailCreds(), loadSmtp()]);
  if (!gmail && !smtp) {
    throw new Error(
      "No email transport is configured. Set Gmail OAuth or SMTP in Settings → Credentials.",
    );
  }
  if (gmail) {
    try {
      return await sendViaGmail(gmail, mail);
    } catch (err) {
      if (!smtp) throw err;
      console.warn(`[email] Gmail OAuth send failed (${(err as Error).message}); using SMTP`);
    }
  }
  await sendViaSmtp(smtp!, mail);
}

function buildRawMessage(opts: {
  from: string;
  to: string;
  cc?: string[];
  bcc?: string[]; // Gmail delivers to these and removes the header from what recipients see
  replyTo: string;
  subject: string;
  html: string;
  attachments?: MailAttachment[];
}): string {
  const b64 = (b: Buffer) => b.toString("base64").replace(/.{76}/g, "$&\r\n");
  const headers = [
    `From: ${opts.from}`,
    `To: ${opts.to}`,
    opts.cc && opts.cc.length ? `Cc: ${opts.cc.join(", ")}` : null,
    opts.bcc && opts.bcc.length ? `Bcc: ${opts.bcc.join(", ")}` : null,
    `Reply-To: ${opts.replyTo}`,
    `Subject: =?UTF-8?B?${Buffer.from(opts.subject, "utf8").toString("base64")}?=`,
    "MIME-Version: 1.0",
  ].filter(Boolean);
  const htmlPart = ['Content-Type: text/html; charset="UTF-8"', "Content-Transfer-Encoding: base64", "", b64(Buffer.from(opts.html, "utf8"))].join("\r\n");
  let raw: string;
  if (!opts.attachments?.length) {
    raw = `${headers.join("\r\n")}\r\n${htmlPart}`;
  } else {
    // multipart/mixed: the HTML body, then each attachment.
    const boundary = `tia-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
    const parts = [
      htmlPart,
      ...opts.attachments.map((a) => {
        const name = a.filename.replace(/["\r\n]/g, "");
        return [
          `Content-Type: ${a.contentType}; name="${name}"`,
          `Content-Disposition: attachment; filename="${name}"`,
          "Content-Transfer-Encoding: base64",
          "",
          b64(a.content),
        ].join("\r\n");
      }),
    ];
    raw = [
      ...headers,
      `Content-Type: multipart/mixed; boundary="${boundary}"`,
      "",
      ...parts.map((p) => `--${boundary}\r\n${p}`),
      `--${boundary}--`,
    ].join("\r\n");
  }
  return Buffer.from(raw, "utf8").toString("base64url");
}

export const LEAD_EMAIL_VARIABLES = [
  { token: "{NAME}", description: "Sender's name" },
  { token: "{EMAIL}", description: "Sender's email" },
  { token: "{PHONE}", description: "Sender's phone (blank if not provided)" },
  { token: "{COMPANY}", description: "Sender's company (blank if not provided)" },
  { token: "{MESSAGE}", description: "The message body" },
  { token: "{SOURCE}", description: "Raw source code (e.g. ssg-ato-page)" },
  { token: "{SOURCE_LABEL}", description: "Friendly source label (e.g. Courseware) — configured below" },
] as const;

function renderTemplate(
  tpl: string,
  vars: Record<string, string>,
  { escapeHtml }: { escapeHtml: boolean },
): string {
  return tpl.replace(/\{(NAME|EMAIL|PHONE|COMPANY|MESSAGE|SOURCE_LABEL|SOURCE)\}/g, (_, k) => {
    const v = vars[k] ?? "";
    return escapeHtml ? escape(v) : v;
  });
}

export async function sendLeadEmail(lead: {
  name: string;
  email: string;
  company?: string;
  phone?: string;
  message: string;
  source?: string;
}) {
  const [cfg, labels] = await Promise.all([getLeadEmailConfig(), getLeadSourceLabels()]);

  const vars: Record<string, string> = {
    NAME: lead.name,
    EMAIL: lead.email,
    PHONE: lead.phone ?? "",
    COMPANY: lead.company ?? "",
    MESSAGE: lead.message,
    SOURCE: lead.source ?? "",
    SOURCE_LABEL: resolveSourceLabel(lead.source, labels),
  };

  const subject = renderTemplate(cfg.subject, vars, { escapeHtml: false });
  const html = renderTemplate(cfg.body, vars, { escapeHtml: true });
  const cc = cfg.cc
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  await deliver({ to: cfg.to, cc, replyTo: lead.email, subject, html });
}

// Fixed recipients for international-student applications (/apply.html).
const APPLICATION_TO = "angch@tertiaryinfotech.com";
const APPLICATION_CC = ["tansc@tertiaryinfotech.com", "angss@tertiaryinfotech.com"];

export async function sendApplicationEmail(app: {
  name: string;
  email: string;
  phone: string;
  nationality: string;
  program: string;
  preferredStart: string;
  mode: string;
  message?: string | null;
  affiliate: string; // e.g. "Jane Tan (jane-tan-x7k2)" or "Direct (no affiliate)"
  idType?: string | null;
  idNumber?: string | null;
  dateOfBirth?: string | null;
  highestQualification?: string | null;
  qualificationDetails?: string | null;
  workExperienceYears?: number | null;
}) {
  const rows: [string, string][] = [
    ["Affiliate", app.affiliate],
    ["Name", app.name],
    ["Email", app.email],
    ["Tel", app.phone],
    ["Nationality", app.nationality],
    ["Programme", app.program],
    ["Preferred start (tentative)", app.preferredStart],
    ["Study mode", app.mode === "Physical" ? "Physical (classroom in Singapore)" : "Online (live virtual classes)"],
    ["Message", app.message || "—"],
  ];
  // Contract details (programme registration form). The ID number is masked:
  // the full number is shown to Admin and Principal on the applications page.
  if (app.idNumber) {
    const label = { passport: "Passport", nric: "NRIC", fin: "FIN" }[app.idType ?? ""] ?? "ID";
    rows.push(["ID document", `${label} ending ${app.idNumber.slice(-4)} (full number in Admin → Applications)`]);
  }
  if (app.dateOfBirth) rows.push(["Date of birth", app.dateOfBirth]);
  if (app.highestQualification) rows.push(["Highest qualification", app.highestQualification]);
  if (app.qualificationDetails) rows.push(["Qualification details", app.qualificationDetails]);
  if (app.workExperienceYears != null) rows.push(["Working experience", `${app.workExperienceYears} years`]);
  const html = `<p>New international student application (exploratory phase).</p>
<table cellpadding="6" style="border-collapse:collapse;font-family:Arial,sans-serif;font-size:14px">
${rows
  .map(
    ([k, v]) =>
      `<tr><td style="border:1px solid #ddd;background:#f6f6f6"><b>${escape(k)}</b></td><td style="border:1px solid #ddd;white-space:pre-wrap">${escape(v)}</td></tr>`,
  )
  .join("\n")}
</table>
<p style="font-size:12px;color:#666">Next steps: confirm the batch, then send the student contract. The student has acknowledged that the start date is tentative and that physical classes are only for applicants already living in Singapore on a pass that allows study (our part-time programmes do not lead to a Student&#39;s Pass). If they chose Physical, confirm their pass before enrolling.</p>`;

  await deliver({
    to: APPLICATION_TO,
    cc: APPLICATION_CC,
    replyTo: app.email,
    subject: `[Student Application] ${app.name} — ${app.program}, ${app.mode} (${app.affiliate})`,
    html,
  });
}

function escape(s: string) {
  return s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
}

/** A transactional email from the academy (sign-in codes, LMS notices). */
export async function sendSystemEmail(opts: { to: string; cc?: string[]; bcc?: string[]; subject: string; html: string; attachments?: MailAttachment[] }) {
  await deliver(opts);
}

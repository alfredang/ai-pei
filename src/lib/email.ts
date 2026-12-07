import { google } from "googleapis";
import { getLeadEmailConfig, getLeadSourceLabels, resolveSourceLabel } from "./site-settings";
import { getCredential } from "./secrets";

const OAuth2 = google.auth.OAuth2;

async function loadGmailCreds() {
  const [user, clientId, clientSecret, refreshToken] = await Promise.all([
    getCredential("gmail_user"),
    getCredential("gmail_client_id"),
    getCredential("gmail_client_secret"),
    getCredential("gmail_refresh_token"),
  ]);
  if (!user || !clientId || !clientSecret || !refreshToken) {
    throw new Error(
      "Gmail OAuth credentials are not configured. Set gmail_user, gmail_client_id, gmail_client_secret, gmail_refresh_token in Settings → Credentials.",
    );
  }
  return { user, clientId, clientSecret, refreshToken };
}

async function getGmailClient() {
  const creds = await loadGmailCreds();
  const oauth2Client = new OAuth2(
    creds.clientId,
    creds.clientSecret,
    "https://developers.google.com/oauthplayground",
  );
  oauth2Client.setCredentials({ refresh_token: creds.refreshToken });
  const gmail = google.gmail({ version: "v1", auth: oauth2Client });
  return { gmail, user: creds.user };
}

function buildRawMessage(opts: {
  from: string;
  to: string;
  cc?: string[];
  replyTo: string;
  subject: string;
  html: string;
}): string {
  const headers = [
    `From: ${opts.from}`,
    `To: ${opts.to}`,
    opts.cc && opts.cc.length ? `Cc: ${opts.cc.join(", ")}` : null,
    `Reply-To: ${opts.replyTo}`,
    `Subject: =?UTF-8?B?${Buffer.from(opts.subject, "utf8").toString("base64")}?=`,
    "MIME-Version: 1.0",
    'Content-Type: text/html; charset="UTF-8"',
    "Content-Transfer-Encoding: base64",
  ]
    .filter(Boolean)
    .join("\r\n");
  const body = Buffer.from(opts.html, "utf8").toString("base64");
  const raw = `${headers}\r\n\r\n${body}`;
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
  const [cfg, labels, gmailClient] = await Promise.all([
    getLeadEmailConfig(),
    getLeadSourceLabels(),
    getGmailClient(),
  ]);
  const { gmail, user: fromUser } = gmailClient;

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

  const raw = buildRawMessage({
    from: `"Tertiary Infotech Academy" <${fromUser}>`,
    to: cfg.to,
    cc,
    replyTo: lead.email,
    subject,
    html,
  });

  await gmail.users.messages.send({
    userId: "me",
    requestBody: { raw },
  });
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
}) {
  const { gmail, user: fromUser } = await getGmailClient();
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

  const raw = buildRawMessage({
    from: `"Tertiary Infotech Academy" <${fromUser}>`,
    to: APPLICATION_TO,
    cc: APPLICATION_CC,
    replyTo: app.email,
    subject: `[Student Application] ${app.name} — ${app.program}, ${app.mode} (${app.affiliate})`,
    html,
  });
  await gmail.users.messages.send({ userId: "me", requestBody: { raw } });
}

function escape(s: string) {
  return s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
}

/** A transactional email from the academy (sign-in codes, LMS notices). */
export async function sendSystemEmail(opts: { to: string; subject: string; html: string }) {
  const { gmail, user: fromUser } = await getGmailClient();
  const raw = buildRawMessage({
    from: `"Tertiary Infotech Academy" <${fromUser}>`,
    to: opts.to,
    replyTo: fromUser,
    subject: opts.subject,
    html: opts.html,
  });
  await gmail.users.messages.send({ userId: "me", requestBody: { raw } });
}

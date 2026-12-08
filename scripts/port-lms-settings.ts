/**
 * Copy the email (Gmail OAuth, SMTP) and Google Calendar settings of the
 * sister LMS (ai-lms-tms, table training_provider) into this site's
 * credentials vault, through POST /api/admin/sync/credentials.
 *
 *   LMS_DATABASE_URL=postgres://…  ADMIN_EMAIL=…  ADMIN_PASSWORD=…  \
 *     npx tsx scripts/port-lms-settings.ts            # shows what would be sent
 *     npx tsx scripts/port-lms-settings.ts --apply    # sends it
 *
 * REMOTE_SYNC_URL defaults to https://www.tertiaryinfotech.edu.sg. Auth is
 * SYNC_API_TOKEN (Bearer) when set, otherwise the admin's email and password.
 * Secret values are never printed.
 */
import pg from "pg";

async function main() {
  const lmsUrl = process.env.LMS_DATABASE_URL;
  if (!lmsUrl) throw new Error("LMS_DATABASE_URL is not set (the DATABASE_URL of ai-lms-tms)");
  const base = (process.env.REMOTE_SYNC_URL ?? "https://www.tertiaryinfotech.edu.sg").replace(/\/$/, "");
  const apply = process.argv.includes("--apply");

  const client = new pg.Client({ connectionString: lmsUrl });
  await client.connect();
  const { rows } = await client.query("SELECT to_jsonb(t) AS row FROM training_provider t ORDER BY created_at ASC NULLS LAST LIMIT 1");
  await client.end();
  const tp = (rows[0]?.row ?? {}) as Record<string, unknown>;
  const text = (k: string) => (typeof tp[k] === "string" || typeof tp[k] === "number" ? String(tp[k]).trim() : "");

  const credentials: Record<string, string> = {};
  const put = (key: string, value: string) => {
    if (value) credentials[key] = value;
  };
  // Gmail OAuth: all four or none.
  if (text("email_user") && text("google_client_id") && text("google_client_secret") && text("google_refresh_token")) {
    put("gmail_user", text("email_user"));
    put("gmail_client_id", text("google_client_id"));
    put("gmail_client_secret", text("google_client_secret"));
    put("gmail_refresh_token", text("google_refresh_token"));
  }
  // SMTP only when the LMS itself has it switched on.
  if (tp.smtp_enabled === true && text("smtp_host") && text("smtp_user") && text("smtp_password")) {
    put("smtp_host", text("smtp_host"));
    put("smtp_port", text("smtp_port"));
    put("smtp_user", text("smtp_user"));
    put("smtp_password", text("smtp_password"));
    put("smtp_from", text("smtp_from"));
  }
  if (tp.sync_google_calendar === true) put("google_calendar_id", text("google_calendar_url") || "primary");

  const keys = Object.keys(credentials);
  if (keys.length === 0) throw new Error("The LMS has no email or calendar settings to copy.");
  console.log(`${apply ? "Sending" : "Would send"} to ${base}: ${keys.join(", ")}`);
  if (!apply) return console.log("Nothing sent. Add --apply to send.");

  const token = process.env.SYNC_API_TOKEN;
  const email = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;
  if (!token && !(email && password)) throw new Error("Auth missing: set SYNC_API_TOKEN, or ADMIN_EMAIL and ADMIN_PASSWORD");
  const res = await fetch(`${base}/api/admin/sync/credentials`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      Authorization: token ? `Bearer ${token}` : `Basic ${Buffer.from(`${email}:${password}`).toString("base64")}`,
    },
    body: JSON.stringify({ credentials }),
  });
  const body = await res.text();
  if (!res.ok) throw new Error(`${res.status} ${body.slice(0, 300)}`);
  console.log(`Saved on ${base}: ${body}`);
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});

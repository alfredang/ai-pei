import { NextResponse } from "next/server";
import { z } from "zod";
import { setCredential, type CredentialKey } from "@/lib/secrets";
import { syncAuthorized } from "@/lib/sync-auth";

// Settings ported from the sister sites: email, calendar, Google sign-in and
// file storage. Values arrive in plain text over HTTPS and are encrypted here
// with this server's AUTH_SECRET. AI tokens are never accepted.
const ALLOWED: CredentialKey[] = [
  "gmail_user",
  "gmail_client_id",
  "gmail_client_secret",
  "gmail_refresh_token",
  "smtp_host",
  "smtp_port",
  "smtp_user",
  "smtp_password",
  "smtp_from",
  "google_calendar_id",
  "google_oauth_client_id",
  "google_oauth_client_secret",
  "r2_account_id",
  "r2_access_key_id",
  "r2_secret_access_key",
  "r2_bucket",
  "r2_public_url",
  "r2_endpoint",
];

const payloadSchema = z.object({
  credentials: z.record(z.string().max(64), z.string().min(1).max(2000)),
});

export async function POST(req: Request) {
  if (!(await syncAuthorized(req))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const parsed = payloadSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }
  const entries = Object.entries(parsed.data.credentials);
  const unknown = entries.map(([k]) => k).filter((k) => !ALLOWED.includes(k as CredentialKey));
  if (unknown.length) {
    return NextResponse.json({ error: `Not accepted here: ${unknown.join(", ")}` }, { status: 400 });
  }
  for (const [key, value] of entries) await setCredential(key as CredentialKey, value.trim());
  return NextResponse.json({ ok: true, saved: entries.map(([k]) => k) });
}

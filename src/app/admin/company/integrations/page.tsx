import Link from "next/link";
import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/admin-role";
import { getCredentialSource, type CredentialKey, type CredentialSource } from "@/lib/secrets";
import { sendSystemEmail } from "@/lib/email";
import { qboCompanyInfo } from "@/lib/quickbooks";
import { renderEmailTemplate } from "@/lib/email-templates";
import { Notice, PageHeading, StatusPill } from "@/components/admin/StaffForm";

export const dynamic = "force-dynamic";

const INTEGRATIONS: { name: string; usedFor: string; keys: CredentialKey[] }[] = [
  {
    name: "Gmail (OAuth)",
    usedFor: "Sign-in and registration codes, newsletters, lead notifications and other system emails.",
    keys: ["gmail_user", "gmail_client_id", "gmail_client_secret", "gmail_refresh_token"],
  },
  {
    name: "SMTP",
    usedFor: "The same emails when Gmail (OAuth) is not set, and the fallback when a Gmail send fails.",
    keys: ["smtp_host", "smtp_user", "smtp_password"],
  },
  {
    name: "Sign in with Google",
    usedFor: "The “Sign in with Google” button on /adminlogin.",
    keys: ["google_oauth_client_id", "google_oauth_client_secret"],
  },
  {
    name: "Google Calendar",
    usedFor: "Class sessions as calendar events, with the live class link and the class members as guests.",
    keys: ["google_calendar_id", "gmail_client_id", "gmail_client_secret", "gmail_refresh_token"],
  },
  {
    name: "Cloudflare R2 storage",
    usedFor: "Uploaded media, logos and class materials.",
    keys: ["r2_account_id", "r2_access_key_id", "r2_secret_access_key", "r2_bucket", "r2_public_url"],
  },
  {
    name: "Cloudflare Turnstile",
    usedFor: "Spam protection on public forms.",
    keys: ["turnstile_site_key", "turnstile_secret"],
  },
  {
    name: "Claude (subscription token)",
    usedFor: "The AI Assist buttons in the editors.",
    keys: ["anthropic_auth_token"],
  },
  {
    name: "QuickBooks through ai-lms-tms",
    usedFor: "The students' invoices and receipts, using the TMS's QuickBooks connection until this portal has its own (Company Settings → QuickBooks).",
    keys: ["tms_api_key"],
  },
  {
    name: "QuickBooks Online (own connection)",
    usedFor: "The students' invoices, made and emailed by QuickBooks when a contract is signed (Company Settings → QuickBooks).",
    keys: ["quickbooks_client_id", "quickbooks_client_secret", "quickbooks_realm_id", "quickbooks_refresh_token"],
  },
  { name: "Firecrawl", usedFor: "Web research for AI-written posts.", keys: ["firecrawl_api_key"] },
  { name: "Tavily", usedFor: "Web search for AI-written posts.", keys: ["tavily_api_key"] },
];

function overall(sources: CredentialSource[]): "ok" | "warn" | "off" {
  if (sources.every((s) => s !== "none")) return "ok";
  if (sources.some((s) => s !== "none")) return "warn";
  return "off";
}

export default async function IntegrationsPage({
  searchParams,
}: {
  searchParams: Promise<{ msg?: string; err?: string }>;
}) {
  const session = await requireStaff(["admin"]);
  const { msg, err } = await searchParams;

  const rows = await Promise.all(
    INTEGRATIONS.map(async (i) => {
      const sources = await Promise.all(i.keys.map((k) => getCredentialSource(k)));
      return { ...i, sources, status: overall(sources) };
    }),
  );

  async function sendTest() {
    "use server";
    const s = await requireStaff(["admin"]);
    let error: string | null = null;
    try {
      const { subject, html } = await renderEmailTemplate("login_code", { CODE: "000000" });
      await sendSystemEmail({ to: s.email, subject: `[Test] ${subject}`, html });
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    }
    // redirect() must run outside the try so Next's redirect signal is not caught.
    if (error) redirect("/admin/company/integrations?err=" + encodeURIComponent(`Test email failed: ${error}`));
    redirect("/admin/company/integrations?msg=" + encodeURIComponent(`Test email sent to ${s.email}. Check that inbox.`));
  }

  async function testQuickBooks() {
    "use server";
    await requireStaff(["admin"]);
    let company = "";
    let error: string | null = null;
    try {
      company = (await qboCompanyInfo())?.CompanyName ?? "unknown";
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    }
    if (error) redirect("/admin/company/integrations?err=" + encodeURIComponent(`QuickBooks did not answer: ${error}`));
    redirect("/admin/company/integrations?msg=" + encodeURIComponent(`QuickBooks answered: ${company}.`));
  }

  return (
    <div className="max-w-4xl">
      <Notice msg={msg} err={err} />
      <PageHeading
        title="Integrations"
        description="Services the academy's systems connect to. Secrets are entered and stored encrypted on the Credentials page."
      />
      <div className="glass divide-y divide-white/10">
        {rows.map((r) => (
          <div key={r.name} className="p-5 flex flex-col sm:flex-row sm:items-start gap-3 sm:gap-6">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-3">
                <h3 className="font-semibold">{r.name}</h3>
                <StatusPill tone={r.status}>
                  {r.status === "ok" ? "Connected" : r.status === "warn" ? "Incomplete" : "Not set up"}
                </StatusPill>
              </div>
              <p className="text-sm text-(--color-muted) mt-1">{r.usedFor}</p>
              <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs font-mono text-(--color-muted)">
                {r.keys.map((k, idx) => (
                  <li key={k}>
                    {k}: {r.sources[idx] === "db" ? "saved" : r.sources[idx] === "env" ? "from server env" : "missing"}
                  </li>
                ))}
              </ul>
            </div>
            {r.name === "QuickBooks through ai-lms-tms" && r.status === "ok" && (
              <form action={testQuickBooks} className="shrink-0">
                <button className="btn-primary text-sm">Test QuickBooks</button>
              </form>
            )}
            {r.name.startsWith("Gmail") && (
              <form action={sendTest} className="shrink-0">
                <button className="btn-primary text-sm">Send test email to me</button>
              </form>
            )}
          </div>
        ))}
      </div>
      <p className="text-sm text-(--color-muted) mt-4">
        To add or change a secret, open{" "}
        <Link href="/admin/settings/credentials" className="text-(--color-cyan) underline">
          Credentials
        </Link>
        . The test email goes to {session.email}.
      </p>
    </div>
  );
}

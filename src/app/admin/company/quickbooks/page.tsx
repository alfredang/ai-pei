import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/admin-role";
import {
  QBO_CALLBACK_PATH,
  getQboConfig,
  pickTaxCode,
  qboCompanyInfo,
  qboDisconnect,
  qboItems,
  qboState,
  qboTaxCodes,
  saveQboConfig,
  type QboItem,
  type QboTaxCode,
} from "@/lib/quickbooks";
import { recentQboInvoices } from "@/lib/quickbooks-invoices";
import { requestOrigin } from "@/lib/request-origin";
import { Notice, PageHeading, StatusPill } from "@/components/admin/StaffForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "QuickBooks" };

const SELF = "/admin/company/quickbooks";

async function saveSettings(formData: FormData) {
  "use server";
  await requireStaff(["admin"]);
  const itemId = String(formData.get("itemId") ?? "");
  const taxCodeId = String(formData.get("taxCodeId") ?? "");
  const days = Number(formData.get("sendDaysBefore"));
  let items: QboItem[] = [];
  let codes: QboTaxCode[] = [];
  try {
    [items, codes] = await Promise.all([qboItems(), qboTaxCodes()]);
  } catch (e) {
    redirect(`${SELF}?err=` + encodeURIComponent(e instanceof Error ? e.message : String(e)));
  }
  const item = items.find((i) => i.Id === itemId);
  const code = codes.find((c) => c.Id === taxCodeId);
  const autoInvoice = formData.get("autoInvoice") === "on";
  if (autoInvoice && !item) redirect(`${SELF}?err=` + encodeURIComponent("Choose the course fee item before switching Auto invoice on."));
  await saveQboConfig({
    autoInvoice,
    itemId: item?.Id ?? "",
    itemName: item?.Name ?? "",
    taxCodeId: code?.Id ?? "",
    taxCodeName: code?.Name ?? "",
    sendDaysBefore: Number.isInteger(days) && days >= 0 && days <= 60 ? days : 14,
  });
  revalidatePath(SELF);
  redirect(`${SELF}?msg=` + encodeURIComponent("QuickBooks settings saved."));
}

async function disconnect() {
  "use server";
  await requireStaff(["admin"]);
  await qboDisconnect();
  revalidatePath(SELF);
  redirect(`${SELF}?msg=` + encodeURIComponent("QuickBooks is disconnected. Auto invoice is off."));
}

export default async function QuickBooksPage({ searchParams }: { searchParams: Promise<{ msg?: string; err?: string }> }) {
  await requireStaff(["admin"]);
  const { msg, err } = await searchParams;
  const [state, cfg, origin] = await Promise.all([qboState(), getQboConfig(), requestOrigin()]);
  let company: string | null = null;
  let items: QboItem[] = [];
  let codes: QboTaxCode[] = [];
  let liveErr: string | null = null;
  if (state.connected) {
    try {
      const [info, it, tc] = await Promise.all([qboCompanyInfo(), qboItems(), qboTaxCodes()]);
      company = info?.CompanyName ?? null;
      items = it.filter((i) => i.Type === "Service" || i.Type === "NonInventory");
      codes = tc;
    } catch (e) {
      liveErr = e instanceof Error ? e.message : String(e);
    }
  }
  const autoGst = pickTaxCode(codes, "gst");
  const recent = await recentQboInvoices().catch(() => []);

  return (
    <div className="max-w-5xl grid gap-6">
      <div>
        <Notice msg={msg} err={err} />
        <PageHeading
          title="QuickBooks"
          description="QuickBooks Online makes and emails the students' invoices. When a student signs their PEI-Student Contract, QuickBooks makes one invoice per Schedule B instalment and emails the first at once; each later instalment is emailed before it falls due, and payments recorded in QuickBooks show here and in the student's Billing."
        />
      </div>

      <section className="glass p-5 grid gap-3" aria-labelledby="qbo-conn">
        <div className="flex flex-wrap items-center gap-3">
          <h2 id="qbo-conn" className="font-semibold">Connection</h2>
          {state.connected ? <StatusPill tone={liveErr ? "warn" : "ok"}>{liveErr ? "Connected, not answering" : "Connected"}</StatusPill> : <StatusPill tone="off">Not connected</StatusPill>}
          {state.sandbox && <StatusPill tone="warn">Sandbox</StatusPill>}
        </div>
        {state.viaTms ? (
          <p className="text-sm">
            Through ai-lms-tms (temporary): company <strong>{company ?? "unknown"}</strong>. Invoices and receipts use the TMS&apos;s QuickBooks connection, so no
            extra Intuit app is needed. To use this portal&apos;s own app instead, save its keys on{" "}
            <Link href="/admin/settings/credentials" className="text-(--color-cyan) hover:underline">Settings → Credentials</Link>, clear the TMS service key there,
            then connect here.
          </p>
        ) : !state.appSet ? (
          <p className="text-sm text-(--color-muted)">
            First save the Intuit app&apos;s Client ID and Client Secret on{" "}
            <Link href="/admin/settings/credentials" className="text-(--color-cyan) hover:underline">Settings → Credentials</Link> (QuickBooks Online). In the Intuit app, add this Redirect URI:{" "}
            <code className="text-xs break-all">{origin}{QBO_CALLBACK_PATH}</code>
          </p>
        ) : state.connected ? (
          <>
            <p className="text-sm">
              Company: <strong>{company ?? (cfg.companyName || "unknown")}</strong> (realm {state.realmId})
              {cfg.connectedAt && (
                <span className="text-(--color-muted)">
                  {" "}· connected {new Date(cfg.connectedAt).toLocaleString("en-SG", { timeZone: "Asia/Singapore", dateStyle: "medium", timeStyle: "short" })} SGT
                  {cfg.connectedBy ? ` by ${cfg.connectedBy}` : ""}
                </span>
              )}
            </p>
            {liveErr && <p className="text-sm text-(--ui-bad)">{liveErr} Connect again if the sign-in has expired (Intuit asks every 100 days of no use).</p>}
            <div className="flex flex-wrap items-start gap-4">
              <form action="/api/admin/quickbooks/connect" method="get" className="grid gap-2">
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" name="own" value="1" required className="size-4 mt-0.5" />
                <span>The Client ID saved on Credentials is ai-pei&apos;s own Intuit app, not the app ai-lms-tms or HRMS uses.</span>
              </label>
                <button className="admin-btn-ghost w-fit">Connect again or change company</button>
              </form>
              <form action={disconnect}><button className="admin-btn-danger">Disconnect</button></form>
            </div>
            <p className="text-xs text-(--color-muted)">Disconnect only forgets the connection here; it never revokes at Intuit. To remove ai-pei&apos;s app from the company, use QuickBooks → Settings → Apps.</p>
          </>
        ) : (
          <>
            <p className="text-sm text-(--color-muted)">
              Sign in to Intuit and choose the academy&apos;s QuickBooks company. The Intuit app must list this Redirect URI:{" "}
              <code className="text-xs break-all">{origin}{QBO_CALLBACK_PATH}</code>
            </p>
            <form action="/api/admin/quickbooks/connect" method="get" className="grid gap-2">
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" name="own" value="1" required className="size-4 mt-0.5" />
                <span>The Client ID saved on Credentials is ai-pei&apos;s own Intuit app, not the app ai-lms-tms or HRMS uses.</span>
              </label>
              <button className="admin-btn w-fit">Connect to QuickBooks</button>
            </form>
          </>
        )}
      </section>

      <section className="glass p-5 grid gap-2" aria-labelledby="qbo-apart">
        <h2 id="qbo-apart" className="font-semibold">Kept apart from ai-lms-tms</h2>
        <ul className="text-sm text-(--color-muted) grid gap-1 list-disc pl-5">
          <li>Its own Intuit app: create a new app in Intuit Developer for this portal. Never reuse the ai-lms-tms or HRMS Client ID, so each keeps its own sign-in and refresh token.</li>
          <li>Its keys are read only from this site&apos;s encrypted Credentials, never from the server&apos;s QBO_* environment variables that ai-lms-tms uses.</li>
          <li>Its own invoice numbers: PEI&lt;yy&gt;-&lt;mmdd&gt;-&lt;n&gt;, never ai-lms-tms&apos;s TC numbers. It only ever reads, sends or checks the invoices it made itself.</li>
          <li>Its own customers, named &quot;Name (PEI)&quot;. An existing customer with the student&apos;s exact email is used as it is, never edited.</li>
          <li>Disconnect never revokes at Intuit.</li>
        </ul>
      </section>

      <form action={saveSettings} className="glass p-5 grid gap-4" aria-labelledby="qbo-settings">
        <div className="flex flex-wrap items-center gap-3">
          <h2 id="qbo-settings" className="font-semibold">Student invoices</h2>
          {cfg.autoInvoice && state.connected && cfg.itemId ? <StatusPill tone="ok">Auto invoice on</StatusPill> : <StatusPill tone="off">Auto invoice off</StatusPill>}
        </div>
        {!state.connected && <p className="text-sm text-(--color-muted)">Connect QuickBooks first; its products and tax codes are read from the company.</p>}
        <div className="grid gap-4 md:grid-cols-3">
          <label className="grid gap-1 text-sm">
            <span className="admin-label">Course fee item (Product/Service)</span>
            <select name="itemId" defaultValue={cfg.itemId} disabled={!state.connected || !!liveErr} className="admin-input">
              <option value="">Choose…</option>
              {items.map((i) => (
                <option key={i.Id} value={i.Id}>{i.Name}</option>
              ))}
              {cfg.itemId && !items.some((i) => i.Id === cfg.itemId) && <option value={cfg.itemId}>{cfg.itemName || cfg.itemId}</option>}
            </select>
          </label>
          <label className="grid gap-1 text-sm">
            <span className="admin-label">GST tax code</span>
            <select name="taxCodeId" defaultValue={cfg.taxCodeId} disabled={!state.connected || !!liveErr} className="admin-input">
              <option value="">Pick by name{autoGst ? ` (now: ${autoGst.Name})` : ""}</option>
              {codes.map((c) => (
                <option key={c.Id} value={c.Id}>{c.Name}</option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-sm">
            <span className="admin-label">Email a later instalment</span>
            <span className="flex items-center gap-2">
              <input type="number" name="sendDaysBefore" min={0} max={60} defaultValue={cfg.sendDaysBefore} className="admin-input w-20" /> days before it is due
            </span>
          </label>
        </div>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" name="autoInvoice" defaultChecked={cfg.autoInvoice} disabled={!state.connected} className="size-4 mt-0.5" />
          <span>
            <strong>Auto invoice</strong>: when a student signs their contract, make the invoices in QuickBooks and email the first one. Staff can always make them by hand with
            &ldquo;Create QuickBooks invoices&rdquo; on the contract.
          </span>
        </label>
        <p className="text-xs text-(--color-muted)">
          Amounts come from Schedule B. With a GST line in Schedule B, each instalment is invoiced as its amount before GST, plus GST at the tax code above, so the invoice total is the
          instalment. Invoices are numbered PEI&lt;yy&gt;-&lt;mmdd&gt;-&lt;n&gt;, apart from ai-lms-tms&apos;s TC numbers (QuickBooks needs custom transaction numbers on). A problem stops at an escalation checkpoint and emails the
          Escalation alert list (<Link href="/admin/agentic-workflows/quickbooks-invoice" className="text-(--color-cyan) hover:underline">QuickBooks Invoice Subflow</Link>).
        </p>
        <div className="flex justify-end">
          <button className="btn-primary" disabled={!state.connected}>Save</button>
        </div>
      </form>

      <section className="glass p-5" aria-labelledby="qbo-recent">
        <h2 id="qbo-recent" className="kicker mb-3">Recent student invoices</h2>
        {recent.length === 0 ? (
          <p className="text-sm text-(--color-muted)">No invoice has been made in QuickBooks yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-(--color-muted)">
                <tr>
                  <th className="py-1.5 pr-3 font-medium">Invoice</th>
                  <th className="py-1.5 pr-3 font-medium">Contract</th>
                  <th className="py-1.5 pr-3 font-medium">Amount</th>
                  <th className="py-1.5 pr-3 font-medium">Due</th>
                  <th className="py-1.5 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {recent.map(({ inv, contractNo }) => (
                  <tr key={inv.id} className="border-t border-(--color-border) align-top">
                    <td className="py-2 pr-3 font-mono">{inv.invoiceNo}</td>
                    <td className="py-2 pr-3">
                      <Link href={`/admin/enrolments/${inv.contractId}`} className="text-(--color-cyan) hover:underline font-mono">{contractNo}</Link>
                    </td>
                    <td className="py-2 pr-3">S${(inv.amountCents / 100).toLocaleString("en-SG", { minimumFractionDigits: 2 })}</td>
                    <td className="py-2 pr-3">{inv.dueOn ?? "—"}</td>
                    <td className="py-2">
                      <StatusPill tone={inv.status === "paid" ? "ok" : inv.qboStatus === "sent" ? "ok" : "warn"}>
                        {inv.status === "paid" ? "Paid" : inv.status === "void" ? "Void" : inv.qboStatus === "sent" ? "Emailed" : inv.qboStatus === "creating" ? "Being made" : "Made, not emailed yet"}
                      </StatusPill>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

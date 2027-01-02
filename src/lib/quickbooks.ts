/**
 * QuickBooks Online (Intuit Accounting API) for the student invoices.
 *
 * The site has its own OAuth 2.0 connection: an admin saves the Intuit app's
 * Client ID and Secret on Settings → Credentials, then presses Connect to
 * QuickBooks on Company Settings → QuickBooks, which runs Intuit's consent
 * (/api/admin/quickbooks/connect → /callback) and keeps the company's realm id
 * and refresh token in the encrypted credentials store. Intuit rotates the
 * refresh token: every new one is saved at once. Use a separate Intuit app (or
 * at least a separate connection) from ai-lms-tms, whose token rotation must
 * not be disturbed.
 *
 * Until this portal has its own connection, a saved `tms_api_key` sends every call
 * through ai-lms-tms's QuickBooks proxy instead (owner, 2 Jan 2027). The TMS keeps
 * and rotates its own token; none of it is read or stored here.
 *
 * Server-only. Plain fetch, no SDK.
 */
import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { settings } from "@/db/schema";
import { clearCredential, getCredential, setCredential } from "@/lib/secrets";

const AUTHORIZE_URL = "https://appcenter.intuit.com/connect/oauth2";
const TOKEN_URL = "https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer";
const SCOPE = "com.intuit.quickbooks.accounting";
const MINOR_VERSION = "75";
const TIMEOUT_MS = 45_000;

export const QBO_CALLBACK_PATH = "/api/admin/quickbooks/callback";
const CONFIG_KEY = "quickbooks_config";
const TMS_PROXY_URL = "https://lms-tms.tertiaryinfotech.com/api/quickbooks/proxy";

// ── settings ────────────────────────────────────────────────────────────────

export type QboConfig = {
  /** Make and send the invoices by themselves when a student signs. Off until Admin switches it on. */
  autoInvoice: boolean;
  /** The Product/Service the course fee lines use. */
  itemId: string;
  itemName: string;
  /** The tax code of the course fee lines (GST, standard-rated). Empty: picked by name at run time. */
  taxCodeId: string;
  taxCodeName: string;
  /** A later instalment is emailed this many days before its due date. */
  sendDaysBefore: number;
  companyName: string;
  connectedAt: string;
  connectedBy: string;
};

const DEFAULT_CONFIG: QboConfig = {
  autoInvoice: false,
  itemId: "",
  itemName: "",
  taxCodeId: "",
  taxCodeName: "",
  sendDaysBefore: 14,
  companyName: "",
  connectedAt: "",
  connectedBy: "",
};

export async function getQboConfig(): Promise<QboConfig> {
  try {
    const [row] = await db.select().from(settings).where(eq(settings.key, CONFIG_KEY)).limit(1);
    const v = (row?.value ?? {}) as Partial<QboConfig>;
    const days = Number(v.sendDaysBefore);
    return {
      ...DEFAULT_CONFIG,
      ...v,
      autoInvoice: v.autoInvoice === true,
      sendDaysBefore: Number.isInteger(days) && days >= 0 && days <= 60 ? days : DEFAULT_CONFIG.sendDaysBefore,
    };
  } catch {
    return DEFAULT_CONFIG;
  }
}

export async function saveQboConfig(patch: Partial<QboConfig>): Promise<void> {
  const value = { ...(await getQboConfig()), ...patch };
  await db
    .insert(settings)
    .values({ key: CONFIG_KEY, value })
    .onConflictDoUpdate({ target: settings.key, set: { value, updatedAt: new Date() } });
}

// ── the Intuit app and the connection ──────────────────────────────────────

async function app() {
  const [clientId, clientSecret, env] = await Promise.all([
    getCredential("quickbooks_client_id"),
    getCredential("quickbooks_client_secret"),
    getCredential("quickbooks_environment"),
  ]);
  const sandbox = (env ?? "").trim().toLowerCase() === "sandbox";
  return {
    clientId,
    clientSecret,
    sandbox,
    apiBase: sandbox ? "https://sandbox-quickbooks.api.intuit.com" : "https://quickbooks.api.intuit.com",
  };
}

export type QboState = {
  /** The Intuit app's keys are saved. */
  appSet: boolean;
  /** A company is connected (realm id and refresh token kept). */
  connected: boolean;
  sandbox: boolean;
  realmId: string | null;
  /** Calls go through ai-lms-tms's connection. */
  viaTms: boolean;
};

export async function qboState(): Promise<QboState> {
  const [a, realmId, refresh] = await Promise.all([app(), getCredential("quickbooks_realm_id"), getCredential("quickbooks_refresh_token")]);
  const own = !!(a.clientId && a.clientSecret && realmId && refresh);
  if (!own && (await getCredential("tms_api_key"))) return { appSet: true, connected: true, sandbox: false, realmId: null, viaTms: true };
  return { appSet: !!(a.clientId && a.clientSecret), connected: own, sandbox: a.sandbox, realmId, viaTms: false };
}

/** The TMS key, when calls go through the TMS (no connection of our own). */
async function tmsKey(): Promise<string | null> {
  return (await qboState()).viaTms ? getCredential("tms_api_key") : null;
}

function tmsFetch(key: string, body: Record<string, unknown>) {
  return fetch(TMS_PROXY_URL, {
    method: "POST",
    headers: { "x-api-key": key, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT_MS * 2),
  });
}

/** The same calls as qbo(), said the way the TMS proxy takes them. */
async function viaTms<T>(key: string, method: "GET" | "POST", path: string, body: unknown, params: Record<string, string>): Promise<T> {
  const send = /^(invoice|payment)\/([^/]+)\/send$/.exec(path);
  let request: Record<string, unknown>;
  if (method === "GET" && path === "query") request = { action: "query", entity: /\bfrom\s+(\w+)/i.exec(params.query ?? "")?.[1]?.toLowerCase(), query: params.query };
  else if (method === "POST" && send) request = { action: "send", entity: send[1], id: decodeURIComponent(send[2]), sendTo: params.sendTo };
  else if (method === "POST" && /^[a-z]+$/.test(path)) request = { action: "create", entity: path, body };
  else throw new Error(`The TMS proxy has no call for ${method} ${path}.`);
  const resp = await tmsFetch(key, request);
  const answer = (await resp.json().catch(() => null)) as { success?: boolean; data?: unknown; error?: string; details?: unknown } | null;
  if (!resp.ok || !answer?.success) {
    const fault = (answer?.details as QboFault | undefined)?.Fault;
    throw new Error(fault ? faultText(answer?.details, resp.status) : `QuickBooks through the TMS: ${answer?.error ?? `answered ${resp.status}`}`);
  }
  return (answer.data ?? {}) as T;
}

/** Intuit's consent page. `state` is checked by the callback against the cookie the connect route set. */
export async function qboAuthorizeUrl(origin: string, state: string): Promise<string | null> {
  const { clientId } = await app();
  if (!clientId) return null;
  const q = new URLSearchParams({
    client_id: clientId,
    response_type: "code",
    scope: SCOPE,
    redirect_uri: `${origin}${QBO_CALLBACK_PATH}`,
    state,
  });
  return `${AUTHORIZE_URL}?${q.toString()}`;
}

/** A random state for the connect → callback round trip (kept in a short-lived cookie). */
export function newOAuthState(): string {
  return crypto.randomBytes(24).toString("base64url");
}

async function tokenRequest(body: Record<string, string>) {
  const { clientId, clientSecret } = await app();
  if (!clientId || !clientSecret) throw new Error("The QuickBooks Client ID and Secret are not saved (Settings → Credentials).");
  const resp = await fetch(TOKEN_URL, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    body: new URLSearchParams(body).toString(),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const data = (await resp.json().catch(() => null)) as { access_token?: string; refresh_token?: string; expires_in?: number; error?: string; error_description?: string } | null;
  if (!resp.ok || !data?.access_token) {
    throw new Error(`QuickBooks sign-in failed (${resp.status}${data?.error ? `: ${data.error}` : ""}${data?.error_description ? `, ${data.error_description}` : ""})`);
  }
  return data as { access_token: string; refresh_token?: string; expires_in?: number };
}

type Cached = { token: string; expiresAt: number; realmId: string };
const g = globalThis as typeof globalThis & { __qboToken?: Cached | null; __qboRefreshing?: Promise<Cached> | null };

/** The callback: trade Intuit's code for tokens and keep the connection. */
export async function qboConnect(code: string, realmId: string, origin: string, by: string): Promise<void> {
  const t = await tokenRequest({ grant_type: "authorization_code", code, redirect_uri: `${origin}${QBO_CALLBACK_PATH}` });
  if (!t.refresh_token) throw new Error("QuickBooks returned no refresh token.");
  await setCredential("quickbooks_realm_id", realmId);
  await setCredential("quickbooks_refresh_token", t.refresh_token);
  g.__qboToken = { token: t.access_token, expiresAt: Date.now() + ((t.expires_in ?? 3600) - 120) * 1000, realmId };
  let companyName = "";
  try {
    companyName = (await qboCompanyInfo())?.CompanyName ?? "";
  } catch {
    // shown as unknown; the connection itself is good
  }
  await saveQboConfig({ companyName, connectedAt: new Date().toISOString(), connectedBy: by });
}

/**
 * Forget the connection here. Intuit's revoke is never called: revoking ends the Intuit
 * app's whole link to the company, and if ai-pei's keys were ever the same app as
 * ai-lms-tms's or HRMS's, it would cut their QuickBooks off too. To remove ai-pei's app
 * from the company, do it in QuickBooks (Settings → Apps).
 */
export async function qboDisconnect(): Promise<void> {
  await clearCredential("quickbooks_refresh_token");
  await clearCredential("quickbooks_realm_id");
  g.__qboToken = null;
  await saveQboConfig({ autoInvoice: false, companyName: "", connectedAt: "", connectedBy: "" });
}

/** A live access token, refreshed (once at a time) when it is about to expire. */
async function accessToken(): Promise<Cached> {
  const cached = g.__qboToken;
  if (cached && cached.expiresAt > Date.now()) return cached;
  if (g.__qboRefreshing) return g.__qboRefreshing;
  g.__qboRefreshing = (async () => {
    const [refresh, realmId] = await Promise.all([getCredential("quickbooks_refresh_token"), getCredential("quickbooks_realm_id")]);
    if (!refresh || !realmId) throw new Error("QuickBooks is not connected (Company Settings → QuickBooks).");
    const t = await tokenRequest({ grant_type: "refresh_token", refresh_token: refresh });
    // Intuit rotates the refresh token: keep the newest, or the next refresh fails.
    if (t.refresh_token && t.refresh_token !== refresh) await setCredential("quickbooks_refresh_token", t.refresh_token);
    const next = { token: t.access_token, expiresAt: Date.now() + ((t.expires_in ?? 3600) - 120) * 1000, realmId };
    g.__qboToken = next;
    return next;
  })();
  try {
    return await g.__qboRefreshing;
  } finally {
    g.__qboRefreshing = null;
  }
}

// ── API calls ───────────────────────────────────────────────────────────────

type QboFault = { Fault?: { Error?: { Message?: string; Detail?: string; code?: string }[] } };

function faultText(data: unknown, status: number): string {
  const errs = (data as QboFault | null)?.Fault?.Error ?? [];
  const text = errs.map((e) => [e.Message, e.Detail].filter(Boolean).join(": ")).filter(Boolean).join("; ");
  return text ? `QuickBooks: ${text}` : `QuickBooks answered ${status}`;
}

/**
 * One call to the company's API. `path` is under /v3/company/<realm>/ (e.g. "invoice").
 * A POST with no body (send) goes without a JSON content type, as Intuit requires.
 */
export async function qbo<T = Record<string, unknown>>(method: "GET" | "POST", path: string, body?: unknown, params: Record<string, string> = {}): Promise<T> {
  const key = await tmsKey();
  if (key) return viaTms<T>(key, method, path, body, params);
  const [{ apiBase }, tok] = await Promise.all([app(), accessToken()]);
  const q = new URLSearchParams({ minorversion: MINOR_VERSION, ...params });
  const url = `${apiBase}/v3/company/${encodeURIComponent(tok.realmId)}/${path}?${q.toString()}`;
  const headers: Record<string, string> = { Authorization: `Bearer ${tok.token}`, Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const resp = await fetch(url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (resp.status === 401) g.__qboToken = null; // the next call refreshes
  const data = await resp.json().catch(() => null);
  if (!resp.ok || (data as QboFault | null)?.Fault) throw new Error(faultText(data, resp.status));
  return data as T;
}

/** Escape a value for a single-quoted QuickBooks query string (a backslash, not a doubled quote). */
export function qboLiteral(v: string): string {
  return v.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

export async function qboQuery<T = Record<string, unknown>>(query: string): Promise<T[]> {
  const data = await qbo<{ QueryResponse?: Record<string, unknown> }>("GET", "query", undefined, { query });
  const r = data.QueryResponse ?? {};
  const list = Object.values(r).find((v) => Array.isArray(v));
  return (list as T[] | undefined) ?? [];
}

export async function qboCompanyInfo(): Promise<{ CompanyName?: string; Country?: string } | null> {
  if (await tmsKey()) return (await qboQuery<{ CompanyName?: string; Country?: string }>("select * from CompanyInfo"))[0] ?? null;
  const { realmId } = await accessToken();
  const data = await qbo<{ CompanyInfo?: { CompanyName?: string; Country?: string } }>("GET", `companyinfo/${encodeURIComponent(realmId)}`);
  return data.CompanyInfo ?? null;
}

export type QboItem = { Id: string; Name: string; Type?: string; Active?: boolean; UnitPrice?: number };
export type QboTaxCode = { Id: string; Name: string; Description?: string; Active?: boolean };

export async function qboItems(): Promise<QboItem[]> {
  return qboQuery<QboItem>("select * from Item where Active = true maxresults 1000");
}

export async function qboTaxCodes(): Promise<QboTaxCode[]> {
  return (await qboQuery<QboTaxCode>("select * from TaxCode maxresults 200")).filter((t) => t.Active !== false);
}

/**
 * The tax code for a line: "gst" a standard-rated GST code, "none" an out-of-scope
 * or zero-rated one. Scored by name, as ai-lms-tms's qboResolveInvoiceLineTaxCodeRef.
 */
export function pickTaxCode(codes: QboTaxCode[], kind: "gst" | "none"): QboTaxCode | null {
  const score = (t: QboTaxCode) => {
    const n = `${t.Name} ${t.Description ?? ""}`;
    let s = 0;
    if (kind === "gst") {
      if (/\bSR\b|standard/i.test(n)) s += 20;
      if (/gst/i.test(n)) s += 10;
      if (/\b9\s*%/.test(n)) s += 10;
      if (/zero|\bZR\b|exempt|out of scope|\bOS\b|\bES\b|import|purchase|\bTX\b|\bIM\b/i.test(n)) s -= 40;
    } else {
      if (/out of scope|\bOS\b/i.test(n)) s += 30;
      if (/zero|\bZR\b|exempt|no gst/i.test(n)) s += 20;
      if (/\bSR\b|standard|\b9\s*%/i.test(n)) s -= 40;
    }
    return s;
  };
  const best = [...codes].sort((a, b) => score(b) - score(a))[0];
  return best && score(best) > 0 ? best : null;
}

/** QuickBooks' own PDF of one invoice or payment receipt. */
async function qboPdf(entity: "invoice" | "payment", id: string): Promise<Buffer> {
  const key = await tmsKey();
  let resp: Response;
  if (key) resp = await tmsFetch(key, { action: "pdf", entity, id });
  else {
    const [{ apiBase }, tok] = await Promise.all([app(), accessToken()]);
    resp = await fetch(`${apiBase}/v3/company/${encodeURIComponent(tok.realmId)}/${entity}/${encodeURIComponent(id)}/pdf?minorversion=${MINOR_VERSION}`, {
      headers: { Authorization: `Bearer ${tok.token}`, Accept: "application/pdf" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  }
  if (!resp.ok) throw new Error(`QuickBooks ${entity} PDF: answered ${resp.status}`);
  return Buffer.from(await resp.arrayBuffer());
}

export const qboInvoicePdf = (qboInvoiceId: string) => qboPdf("invoice", qboInvoiceId);

/** The receipt of the payment on an invoice; null when QuickBooks holds no payment. */
export async function qboReceiptPdf(qboInvoiceId: string): Promise<Buffer | null> {
  const [inv] = await qboQuery<{ LinkedTxn?: { TxnId: string; TxnType: string }[] }>(`select * from Invoice where Id = '${qboLiteral(qboInvoiceId)}'`);
  const paymentId = inv?.LinkedTxn?.find((t) => t.TxnType === "Payment")?.TxnId;
  return paymentId ? qboPdf("payment", paymentId) : null;
}

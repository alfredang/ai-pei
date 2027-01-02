/**
 * QuickBooks Invoice Subflow and Instalment Invoices (Agentic Workflows → Finance).
 *
 * When a student signs their PEI-Student Contract (fees may only be collected
 * once it is signed), QuickBooks makes one invoice per Schedule B instalment,
 * for the student as a QuickBooks customer, numbered PEI<yy>-<mmdd>-<n> (never ai-lms-tms's TC numbers), with
 * GST at the course fee's tax code. QuickBooks emails the first instalment's
 * invoice to the student at once (its own email, with the pay-online link when
 * QuickBooks Payments is on). Each later instalment is emailed by the hourly
 * clock `sendDaysBefore` days (default 14) before it falls due, and the clock
 * also marks an invoice paid here once QuickBooks shows no balance.
 *
 * Every stop is an escalation checkpoint (src/lib/escalation-points.ts).
 * Nothing here throws to its caller: the contract is signed either way.
 */
import { and, asc, eq, inArray, isNotNull, isNull, lt, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { classes, classMembers, invoices, studentContracts } from "@/db/schema";
import { sendReceiptEmail } from "@/lib/lifecycle-emails";
import { nextInvoiceNo } from "@/lib/billing";
import { loadContract, normaliseContract, parseAmount } from "@/lib/contracts";
import { GST_RATE } from "@/lib/course-fee";
import { escalate, resolveEscalation } from "@/lib/escalations";
import { getQboConfig, pickTaxCode, qbo, qboLiteral, qboQuery, qboState, qboTaxCodes, type QboConfig } from "@/lib/quickbooks";

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

function todaySgt(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Singapore" });
}

function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** The first date in Schedule B's "due" text: "8 Dec 2026 (before the first class)", "08/12/2026" or "2026-12-08". */
export function parseDueDate(text: string): string | null {
  const iso = /(\d{4})-(\d{2})-(\d{2})/.exec(text);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const dmy = /\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/.exec(text);
  if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
  const named = /\b(\d{1,2})\s+([A-Za-z]{3})[a-z]*\.?,?\s+(\d{4})\b/.exec(text);
  if (named) {
    const m = MONTHS.indexOf(named[2].toLowerCase());
    if (m >= 0) return `${named[3]}-${String(m + 1).padStart(2, "0")}-${named[1].padStart(2, "0")}`;
  }
  return null;
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const money = (n: number) => `S$${n.toLocaleString("en-SG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

type Ready = { cfg: QboConfig; gstCode: string; noGstCode: string | null } | { reason: string };

/** Is QuickBooks ready to invoice? (connected, an item chosen, a GST tax code found) */
async function readiness(): Promise<Ready> {
  const state = await qboState();
  if (!state.appSet) return { reason: "The QuickBooks Client ID and Secret are not saved (Settings → Credentials)." };
  if (!state.connected) return { reason: "No QuickBooks company is connected (Company Settings → QuickBooks)." };
  const cfg = await getQboConfig();
  if (!cfg.itemId) return { reason: "No course fee item is chosen (Company Settings → QuickBooks)." };
  const codes = await qboTaxCodes();
  const gst = cfg.taxCodeId ? codes.find((c) => c.Id === cfg.taxCodeId) ?? null : pickTaxCode(codes, "gst");
  if (!gst) return { reason: "No GST tax code was found in QuickBooks; choose one on Company Settings → QuickBooks." };
  return { cfg, gstCode: gst.Id, noGstCode: pickTaxCode(codes, "none")?.Id ?? null };
}

/**
 * The student as a QuickBooks customer: an existing customer with exactly this email is
 * used as it is (never edited), otherwise a new one named "<name> (PEI)", so ai-pei never
 * takes a display name that ai-lms-tms or HRMS may create for their own customers.
 */
async function customerFor(name: string, email: string): Promise<string> {
  const [found] = await qboQuery<{ Id: string }>(`select * from Customer where PrimaryEmailAddr = '${qboLiteral(email)}'`);
  if (found?.Id) return found.Id;
  const [given, ...rest] = name.trim().split(/\s+/);
  const body = (displayName: string) => ({
    DisplayName: displayName.slice(0, 100),
    GivenName: (given || name).slice(0, 100),
    FamilyName: (rest.join(" ") || "").slice(0, 100) || undefined,
    PrimaryEmailAddr: { Address: email },
  });
  try {
    const r = await qbo<{ Customer: { Id: string } }>("POST", "customer", body(`${name} (PEI)`));
    return r.Customer.Id;
  } catch (err) {
    // Display names are unique in QuickBooks: another customer has this name.
    if (!/duplicate|already (been )?used|6240/i.test(err instanceof Error ? err.message : "")) throw err;
    const r = await qbo<{ Customer: { Id: string } }>("POST", "customer", body(`${name} (PEI, ${email})`));
    return r.Customer.Id;
  }
}

type Plan = { no: number; label: string; amount: number; dueOn: string | null; dueText: string };

/** Schedule B as invoices: each instalment, or the total when there are none. */
function planOf(data: ReturnType<typeof normaliseContract>): Plan[] {
  const parts = data.instalments.length ? data.instalments : [{ label: "Course fees", amount: data.totalFee, due: data.commencementDate }];
  return parts.map((p, i) => ({ no: i + 1, label: p.label || `Instalment ${i + 1}`, amount: parseAmount(p.amount), dueOn: parseDueDate(p.due), dueText: p.due }));
}

/** Claim the invoice row for one instalment, so two runs never make it twice. */
async function claimRow(contractId: number, userId: number, classId: number, p: Plan, description: string) {
  const [existing] = await db
    .select()
    .from(invoices)
    .where(and(eq(invoices.contractId, contractId), eq(invoices.instalment, p.no)))
    .limit(1);
  if (existing) {
    // A claim left "creating" for 10 minutes belongs to a run that died: take it over.
    const stale = existing.qboStatus === "creating" && existing.createdAt < new Date(Date.now() - 10 * 60 * 1000);
    return stale ? { row: existing, mine: true } : { row: existing, mine: false };
  }
  for (let attempt = 0; attempt < 5; attempt++) {
    // PEI<yy>-<mmdd>-<n>: never the TC… numbers ai-lms-tms writes into the same QuickBooks company.
    const invoiceNo = await nextInvoiceNo("PEI");
    const [row] = await db
      .insert(invoices)
      .values({
        userId,
        classId,
        contractId,
        instalment: p.no,
        invoiceNo,
        description: description.slice(0, 500),
        amountCents: Math.round(p.amount * 100),
        status: "unpaid",
        issuedOn: todaySgt(),
        dueOn: p.dueOn,
        qboStatus: "creating",
      })
      .onConflictDoNothing()
      .returning();
    if (row) return { row, mine: true };
    // Lost the race for the instalment (another run claimed it) or for the number: look again.
    const [other] = await db.select().from(invoices).where(and(eq(invoices.contractId, contractId), eq(invoices.instalment, p.no))).limit(1);
    if (other) return { row: other, mine: false };
  }
  throw new Error("Could not reserve an invoice number.");
}

export type InvoiceRunResult = { status: "off" | "not_ready" | "done" | "error"; created: number; sent: number; message: string };

/**
 * The QuickBooks Invoice Subflow for one signed contract. `auto` is the call made
 * when the student signs: it does nothing while Auto invoice is off. Staff's
 * "Create QuickBooks invoices" on the contract runs it whatever the switch.
 */
export async function invoiceSignedContract(contractId: number, opts: { auto?: boolean } = {}): Promise<InvoiceRunResult> {
  const ref = `contract:${contractId}`;
  const link = `/admin/enrolments/${contractId}`;
  const result: InvoiceRunResult = { status: "done", created: 0, sent: 0, message: "" };
  try {
    const row = await loadContract(contractId);
    if (!row || row.contract.status !== "signed") return { ...result, status: "off", message: "The contract is not signed." };
    const { contract, cls, course, student } = row;
    if (opts.auto && !(await getQboConfig()).autoInvoice) return { ...result, status: "off", message: "Auto invoice is off." };

    const ready = await readiness();
    if ("reason" in ready) {
      await escalate("qbo_not_ready", ref, `${student.name} (${contract.contractNo}, ${cls.runCode}) signed, but no invoice was made: ${ready.reason}`, link);
      return { ...result, status: "not_ready", message: ready.reason };
    }
    await resolveEscalation("qbo_not_ready", ref);

    const data = normaliseContract(contract.data);
    const gstIncluded = data.feeLines.some((l) => /\bGST\b/i.test(l.item));
    const taxCode = gstIncluded ? ready.gstCode : ready.noGstCode;
    if (!taxCode) throw new Error("Schedule B has no GST line, and QuickBooks has no out-of-scope or zero-rated tax code to use.");
    const plan = planOf(data);
    if (plan.some((p) => !Number.isFinite(p.amount) || p.amount <= 0)) throw new Error("A Schedule B instalment has no amount.");

    const customerId = await customerFor(student.name, student.email);
    const today = todaySgt();
    for (const p of plan) {
      const description = `${course.title} (${cls.runCode}): ${p.label} of ${plan.length}, PEI-Student Contract ${contract.contractNo}`;
      const { row: inv, mine } = await claimRow(contractId, student.id, cls.id, p, description);
      if (!mine) continue; // already made (or being made by another run)
      try {
        // A stale claim may have reached QuickBooks before its run died: adopt that invoice,
        // but only one ai-pei made (its private note names this contract and instalment).
        // An invoice of ai-lms-tms or HRMS is never taken over, even with the same number.
        const marker = `ai-pei contract ${contractId}, instalment ${p.no}`;
        const already = (
          await qboQuery<{ Id: string; DocNumber?: string; TotalAmt?: number; InvoiceLink?: string; PrivateNote?: string }>(
            `select * from Invoice where DocNumber = '${qboLiteral(inv.invoiceNo)}'`,
          )
        ).find((x) => x.PrivateNote === marker);
        const net = gstIncluded ? round2(p.amount / (1 + GST_RATE)) : p.amount;
        const due = p.dueOn && p.dueOn > today ? p.dueOn : today;
        const made =
          already ??
          (
            await qbo<{ Invoice: { Id: string; DocNumber?: string; TotalAmt?: number; InvoiceLink?: string } }>(
              "POST",
              "invoice",
              {
                CustomerRef: { value: customerId },
                DocNumber: inv.invoiceNo,
                TxnDate: today,
                DueDate: due,
                BillEmail: { Address: student.email },
                GlobalTaxCalculation: "TaxExcluded",
                CustomerMemo: {
                  value: `${p.label} of ${plan.length} under PEI-Student Contract ${contract.contractNo} (Schedule B). ${course.title}, class ${cls.runCode}.`.slice(0, 1000),
                },
                PrivateNote: marker,
                Line: [
                  {
                    DetailType: "SalesItemLineDetail",
                    Amount: net,
                    Description: description,
                    SalesItemLineDetail: { ItemRef: { value: ready.cfg.itemId }, Qty: 1, UnitPrice: net, TaxCodeRef: { value: taxCode } },
                  },
                ],
              },
              { include: "invoiceLink" },
            )
          ).Invoice;
        const total = Number(made.TotalAmt ?? NaN);
        const off = Number.isFinite(total) && Math.abs(total - p.amount) > 0.02 ? `QuickBooks total ${money(total)} differs from Schedule B's ${money(p.amount)}.` : null;
        await db
          .update(invoices)
          .set({
            qboInvoiceId: made.Id,
            invoiceNo: made.DocNumber || inv.invoiceNo,
            amountCents: Number.isFinite(total) ? Math.round(total * 100) : inv.amountCents,
            documentUrl: made.InvoiceLink || null,
            qboStatus: "created",
            qboError: off,
            createdAt: new Date(),
          })
          .where(eq(invoices.id, inv.id));
        result.created++;
      } catch (err) {
        await db.delete(invoices).where(and(eq(invoices.id, inv.id), isNull(invoices.qboInvoiceId)));
        throw err;
      }
      if (!p.dueOn && p.no > 1) {
        await escalate(
          "qbo_due_date_unclear",
          `invoice:${inv.id}`,
          `${student.name} (${contract.contractNo}): ${p.label} is due "${p.dueText || "(blank)"}", which has no date, so it will not be emailed by itself.`,
          link,
        );
      }
    }
    await resolveEscalation("qbo_invoice_failed", ref);

    // QuickBooks emails what is due now: the first instalment, and any other already in its window.
    result.sent = await sendDue({ contractId });
    result.message = `${result.created} invoice${result.created === 1 ? "" : "s"} made in QuickBooks, ${result.sent} emailed.`;
    console.log(`[quickbooks] ${contract.contractNo}: ${result.message}`);
    return result;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const row = await loadContract(contractId).catch(() => null);
    const who = row ? `${row.student.name} (${row.contract.contractNo}, ${row.cls.runCode})` : `Contract ${contractId}`;
    await escalate("qbo_invoice_failed", ref, `${who}: ${message}`, link);
    return { ...result, status: "error", message };
  }
}

/** Ask QuickBooks to email one invoice to the student. `workflow`: whose chart a failure stops (the hourly clock's own). */
export async function sendInvoice(invoiceId: number, workflow?: string): Promise<{ ok: boolean; message: string }> {
  const [inv] = await db.select().from(invoices).where(eq(invoices.id, invoiceId)).limit(1);
  if (!inv?.qboInvoiceId) return { ok: false, message: "This invoice is not in QuickBooks." };
  const row = inv.contractId ? await loadContract(inv.contractId) : null;
  const email = row?.student.email;
  try {
    if (!email) throw new Error("The student has no email address.");
    const sent = await qbo<{ Invoice?: { InvoiceLink?: string } }>("POST", `invoice/${encodeURIComponent(inv.qboInvoiceId)}/send`, undefined, { sendTo: email, include: "invoiceLink" });
    await db
      .update(invoices)
      .set({ qboStatus: "sent", qboSentAt: new Date(), ...(sent.Invoice?.InvoiceLink ? { documentUrl: sent.Invoice.InvoiceLink } : {}) })
      .where(eq(invoices.id, inv.id));
    await resolveEscalation("qbo_send_failed", `invoice:${inv.id}`);
    await resolveEscalation("qbo_due_date_unclear", `invoice:${inv.id}`);
    return { ok: true, message: `Invoice ${inv.invoiceNo} emailed to ${email} by QuickBooks.` };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await escalate(
      "qbo_send_failed",
      `invoice:${inv.id}`,
      `Invoice ${inv.invoiceNo}${row ? ` for ${row.student.name} (${row.contract.contractNo})` : ""}: ${message}`,
      inv.contractId ? `/admin/enrolments/${inv.contractId}` : undefined,
      workflow,
    );
    return { ok: false, message };
  }
}

/**
 * Email every created invoice that is due: the first instalment at once, a later one
 * `sendDaysBefore` days before its due date. A voided contract's invoice is never sent.
 */
async function sendDue(scope: { contractId?: number } = {}, workflow?: string): Promise<number> {
  const cfg = await getQboConfig();
  const horizon = addDays(todaySgt(), cfg.sendDaysBefore);
  const rows = await db
    .select({ inv: invoices, status: studentContracts.status, contractNo: studentContracts.contractNo, classStatus: classes.status, memberStatus: classMembers.status })
    .from(invoices)
    .innerJoin(studentContracts, eq(studentContracts.id, invoices.contractId))
    .innerJoin(classes, eq(classes.id, studentContracts.classId))
    .leftJoin(classMembers, and(eq(classMembers.classId, studentContracts.classId), eq(classMembers.userId, studentContracts.userId), eq(classMembers.role, "student")))
    .where(
      and(
        eq(invoices.qboStatus, "created"),
        eq(invoices.status, "unpaid"),
        scope.contractId ? eq(invoices.contractId, scope.contractId) : undefined,
        or(eq(invoices.instalment, 1), and(isNotNull(invoices.dueOn), sql`${invoices.dueOn} <= ${horizon}`)),
      ),
    )
    .orderBy(asc(invoices.id));
  let sent = 0;
  for (const { inv, status, contractNo, classStatus, memberStatus } of rows) {
    // A cancelled class or a withdrawn student is never billed by itself.
    if (classStatus === "cancelled" || memberStatus === "withdrawn") {
      await escalate("qbo_contract_void", `invoice:${inv.id}`, `Invoice ${inv.invoiceNo} (${contractNo}) was not sent: ${classStatus === "cancelled" ? "the class is cancelled" : "the student has withdrawn"}.`, `/admin/enrolments/${inv.contractId}`);
      continue;
    }
    if (status !== "signed") {
      await escalate("qbo_contract_void", `invoice:${inv.id}`, `Invoice ${inv.invoiceNo} (${contractNo}) is unpaid, but the contract is ${status}.`, `/admin/enrolments/${inv.contractId}`);
      continue;
    }
    if ((await sendInvoice(inv.id, workflow)).ok) sent++;
  }
  return sent;
}

/** Mark invoices paid (or void) here when QuickBooks shows no balance left. */
async function syncPayments(): Promise<number> {
  const open = await db
    .select({ id: invoices.id, qboId: invoices.qboInvoiceId, contractId: invoices.contractId, invoiceNo: invoices.invoiceNo, status: studentContracts.status, contractNo: studentContracts.contractNo })
    .from(invoices)
    .leftJoin(studentContracts, eq(studentContracts.id, invoices.contractId))
    .where(and(isNotNull(invoices.qboInvoiceId), eq(invoices.status, "unpaid")));
  let changed = 0;
  for (let i = 0; i < open.length; i += 30) {
    const batch = open.slice(i, i + 30);
    const found = await qboQuery<{ Id: string; Balance?: number; TotalAmt?: number }>(
      `select * from Invoice where Id in (${batch.map((b) => `'${qboLiteral(b.qboId!)}'`).join(", ")})`,
    );
    const byId = new Map(found.map((f) => [f.Id, f]));
    for (const b of batch) {
      const q = byId.get(b.qboId!);
      if (q && Number(q.Balance) === 0) {
        const voided = Number(q.TotalAmt) === 0;
        await db.update(invoices).set({ status: voided ? "void" : "paid", paidOn: voided ? null : todaySgt() }).where(eq(invoices.id, b.id));
        if (voided) await resolveEscalation("qbo_contract_void", `invoice:${b.id}`);
        else await sendReceiptEmail(b.id, process.env.NEXT_PUBLIC_SITE_URL || "https://www.tertiaryinfotech.edu.sg");
        changed++;
      } else if (q && b.status === "void") {
        await escalate("qbo_contract_void", `invoice:${b.id}`, `Invoice ${b.invoiceNo} (${b.contractNo}) is unpaid, but the contract is void.`, `/admin/enrolments/${b.contractId}`);
      }
    }
  }
  return changed;
}

// ── the clock ───────────────────────────────────────────────────────────────

const gc = globalThis as typeof globalThis & { __qboTicker?: NodeJS.Timeout; __qboBusy?: boolean };

/** Hourly: send the instalments now due and read payments, while a company is connected. */
export async function invoiceTick(): Promise<void> {
  if (gc.__qboBusy) return;
  gc.__qboBusy = true;
  try {
    if (!(await qboState()).connected) return;
    // A claim left "creating" with nothing in QuickBooks belongs to a run that died: free it.
    await db.delete(invoices).where(and(eq(invoices.qboStatus, "creating"), isNull(invoices.qboInvoiceId), lt(invoices.createdAt, new Date(Date.now() - 60 * 60 * 1000))));
    const sent = await sendDue({}, "instalment-invoices");
    const paid = await syncPayments();
    if (sent || paid) console.log(`[quickbooks] clock: ${sent} invoice(s) emailed, ${paid} marked paid or void`);
  } catch (err) {
    console.error("[quickbooks] clock failed:", err instanceof Error ? err.message : err);
  } finally {
    gc.__qboBusy = false;
  }
}

/** Started once per server from instrumentation.ts. */
export function startInvoiceClock(): string {
  if (gc.__qboTicker) return "already running";
  gc.__qboTicker = setInterval(() => void invoiceTick(), 60 * 60 * 1000);
  gc.__qboTicker.unref?.();
  setTimeout(() => void invoiceTick(), 3 * 60 * 1000).unref?.();
  return "hourly";
}

/** The contract's QuickBooks invoices, for its admin page. */
export async function contractInvoices(contractId: number) {
  return db.select().from(invoices).where(eq(invoices.contractId, contractId)).orderBy(asc(invoices.instalment));
}

/** Recent QuickBooks invoices, for Company Settings → QuickBooks. */
export async function recentQboInvoices(limit = 25) {
  return db
    .select({ inv: invoices, contractNo: studentContracts.contractNo })
    .from(invoices)
    .innerJoin(studentContracts, eq(studentContracts.id, invoices.contractId))
    .where(inArray(invoices.qboStatus, ["created", "sent", "creating"]))
    .orderBy(sql`${invoices.id} desc`)
    .limit(limit);
}

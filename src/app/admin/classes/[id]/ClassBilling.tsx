import { redirect } from "next/navigation";
import { after } from "next/server";
import { sendReceiptEmail } from "@/lib/lifecycle-emails";
import { requestOrigin } from "@/lib/request-origin";
import { revalidatePath } from "next/cache";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { invoices, teacherPayouts, users } from "@/db/schema";
import { requireStaff } from "@/lib/admin-role";
import { classRoster, formatDate, formatMoney, parseMoney, todaySgt } from "@/lib/lms";
import { INVOICE_STATUSES, nextInvoiceNo } from "@/lib/billing";

const isUrl = (v: string) => /^https?:\/\/\S+$/i.test(v);

/** Admin-only: the class's student invoices and teacher payouts. */
export async function ClassBilling({ classId }: { classId: number }) {
  const self = `/admin/classes/${classId}`;
  const roster = await classRoster(classId);
  const students = roster.filter((r) => r.role === "student" && r.status !== "withdrawn");
  const teachers = roster.filter((r) => r.role === "teacher" && r.status === "enrolled");
  const [invList, payList] = await Promise.all([
    db
      .select({ i: invoices, name: users.name })
      .from(invoices)
      .innerJoin(users, eq(users.id, invoices.userId))
      .where(eq(invoices.classId, classId))
      .orderBy(desc(invoices.issuedOn), desc(invoices.id)),
    db
      .select({ p: teacherPayouts, name: users.name })
      .from(teacherPayouts)
      .innerJoin(users, eq(users.id, teacherPayouts.userId))
      .where(eq(teacherPayouts.classId, classId))
      .orderBy(desc(teacherPayouts.createdAt)),
  ]);

  async function addInvoice(formData: FormData) {
    "use server";
    await requireStaff(["admin"]);
    const userId = Number(formData.get("userId"));
    const r = (await classRoster(classId)).find((m) => m.userId === userId && m.role === "student");
    const amount = parseMoney(formData.get("amount"));
    const description = String(formData.get("description") ?? "").trim().slice(0, 500);
    const doc = String(formData.get("documentUrl") ?? "").trim();
    const issuedOn = /^\d{4}-\d{2}-\d{2}$/.test(String(formData.get("issuedOn"))) ? String(formData.get("issuedOn")) : todaySgt();
    const status = (INVOICE_STATUSES as readonly string[]).includes(String(formData.get("status"))) ? String(formData.get("status")) : "unpaid";
    if (!r || !amount || !description || (doc && !isUrl(doc))) redirect(`${self}?err=invoice#billing`);
    const given = String(formData.get("invoiceNo") ?? "").trim().slice(0, 64);
    for (let attempt = 0; attempt < 3; attempt++) {
      const invoiceNo = given || (await nextInvoiceNo());
      const rows = await db
        .insert(invoices)
        .values({ userId, classId, invoiceNo, description, amountCents: amount, status, issuedOn, paidOn: status === "paid" ? todaySgt() : null, documentUrl: doc || null })
        .onConflictDoNothing()
        .returning({ id: invoices.id });
      if (rows.length) break;
      if (given) redirect(`${self}?err=invoice-no#billing`);
    }
    revalidatePath(self);
    redirect(`${self}?saved=1#billing`);
  }

  async function setInvoiceStatus(formData: FormData) {
    "use server";
    await requireStaff(["admin"]);
    const status = String(formData.get("status"));
    if (!(INVOICE_STATUSES as readonly string[]).includes(status)) return;
    const [row] = await db
      .update(invoices)
      .set({ status, paidOn: status === "paid" ? todaySgt() : null })
      .where(and(eq(invoices.id, Number(formData.get("id"))), eq(invoices.classId, classId)))
      .returning({ id: invoices.id });
    if (row && status === "paid") {
      const origin = await requestOrigin();
      after(() => sendReceiptEmail(row.id, origin));
    }
    revalidatePath(self);
  }

  async function addPayout(formData: FormData) {
    "use server";
    await requireStaff(["admin"]);
    const userId = Number(formData.get("userId"));
    const t = (await classRoster(classId)).find((m) => m.userId === userId && m.role === "teacher");
    const amount = parseMoney(formData.get("amount"));
    const description = String(formData.get("description") ?? "").trim().slice(0, 500);
    if (!t || !amount || !description) redirect(`${self}?err=payout#billing`);
    await db.insert(teacherPayouts).values({ userId, classId, description, amountCents: amount });
    revalidatePath(self);
    redirect(`${self}?saved=1#billing`);
  }

  async function markPayoutPaid(formData: FormData) {
    "use server";
    await requireStaff(["admin"]);
    const reference = String(formData.get("reference") ?? "").trim().slice(0, 255) || null;
    await db
      .update(teacherPayouts)
      .set({ status: "paid", paidOn: todaySgt(), reference })
      .where(and(eq(teacherPayouts.id, Number(formData.get("id"))), eq(teacherPayouts.classId, classId)));
    revalidatePath(self);
  }

  return (
    <section id="billing" className="grid gap-4 xl:grid-cols-2 items-start">
      <div className="glass p-5 grid gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold">Student invoices</h2>
          <p className="text-sm text-(--color-muted)">Students see these under Billing History in the LMS.</p>
        </div>
        {invList.length > 0 && (
          <div className="overflow-x-auto">
            <table className="admin-table">
              <thead><tr><th>Invoice</th><th>Student</th><th className="text-right">Amount</th><th>Status</th><th /></tr></thead>
              <tbody>
                {invList.map(({ i, name }) => (
                  <tr key={i.id}>
                    <td>
                      <div className="font-mono">{i.invoiceNo}</div>
                      <div className="text-xs text-(--color-muted)">{formatDate(i.issuedOn)} · {i.description}</div>
                    </td>
                    <td>{name}</td>
                    <td className="text-right whitespace-nowrap">{formatMoney(i.amountCents, i.currency)}</td>
                    <td className="capitalize">{i.status}{i.paidOn ? ` ${formatDate(i.paidOn)}` : ""}</td>
                    <td className="text-right">
                      <form action={setInvoiceStatus} className="inline-flex gap-1">
                        <input type="hidden" name="id" value={i.id} />
                        {i.status !== "paid" && <button name="status" value="paid" className="admin-btn-ghost">Mark paid</button>}
                        {i.status !== "void" && <button name="status" value="void" className="admin-btn-ghost">Void</button>}
                        {i.status !== "unpaid" && <button name="status" value="unpaid" className="admin-btn-ghost">Unpaid</button>}
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {students.length === 0 ? (
          <p className="text-sm text-(--color-muted)">Add students to the class to invoice them.</p>
        ) : (
          <form action={addInvoice} className="grid gap-3 sm:grid-cols-2 border-t border-(--color-border) pt-4">
            <div className="sm:col-span-2 font-semibold text-sm">Add an invoice</div>
            <div>
              <label htmlFor="inv-user" className="admin-label">Student</label>
              <select id="inv-user" name="userId" className="admin-input" required>
                {students.map((s) => <option key={s.userId} value={s.userId}>{s.name}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="inv-no" className="admin-label">Invoice no. (blank = next TC number)</label>
              <input id="inv-no" name="invoiceNo" maxLength={64} className="admin-input font-mono" placeholder="TC26-0107-1" />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="inv-desc" className="admin-label">Description</label>
              <input id="inv-desc" name="description" required maxLength={500} className="admin-input" placeholder="Course fee, instalment 1 of 3" />
            </div>
            <div>
              <label htmlFor="inv-amt" className="admin-label">Amount (SGD)</label>
              <input id="inv-amt" name="amount" required inputMode="decimal" className="admin-input" placeholder="1,500.00" />
            </div>
            <div>
              <label htmlFor="inv-date" className="admin-label">Invoice date</label>
              <input id="inv-date" name="issuedOn" type="date" defaultValue={todaySgt()} className="admin-input" />
            </div>
            <div>
              <label htmlFor="inv-status" className="admin-label">Status</label>
              <select id="inv-status" name="status" className="admin-input">
                {INVOICE_STATUSES.map((s) => <option key={s} value={s} className="capitalize">{s}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="inv-doc" className="admin-label">Document link (optional)</label>
              <input id="inv-doc" name="documentUrl" type="url" className="admin-input" placeholder="https://…" />
            </div>
            <button className="admin-btn sm:col-span-2 justify-self-start">Add invoice</button>
          </form>
        )}
      </div>

      <div className="glass p-5 grid gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold">Teacher payouts</h2>
          <p className="text-sm text-(--color-muted)">Teachers see these under Payouts in the LMS.</p>
        </div>
        {payList.length > 0 && (
          <div className="overflow-x-auto">
            <table className="admin-table">
              <thead><tr><th>Teacher</th><th>Description</th><th className="text-right">Amount</th><th>Status</th></tr></thead>
              <tbody>
                {payList.map(({ p, name }) => (
                  <tr key={p.id}>
                    <td>{name}</td>
                    <td>{p.description}</td>
                    <td className="text-right whitespace-nowrap">{formatMoney(p.amountCents, p.currency)}</td>
                    <td>
                      {p.status === "paid" ? (
                        <span>Paid {formatDate(p.paidOn)}{p.reference ? ` · ${p.reference}` : ""}</span>
                      ) : (
                        <form action={markPayoutPaid} className="flex gap-1">
                          <input type="hidden" name="id" value={p.id} />
                          <label className="sr-only" htmlFor={`ref-${p.id}`}>Payment reference</label>
                          <input id={`ref-${p.id}`} name="reference" placeholder="Reference" className="admin-input !min-h-[34px] !py-1 w-28" />
                          <button className="admin-btn-ghost">Mark paid</button>
                        </form>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {teachers.length === 0 ? (
          <p className="text-sm text-(--color-muted)">Assign a teacher to the class to record payouts.</p>
        ) : (
          <form action={addPayout} className="grid gap-3 sm:grid-cols-2 border-t border-(--color-border) pt-4">
            <div className="sm:col-span-2 font-semibold text-sm">Add a payout</div>
            <div>
              <label htmlFor="pay-user" className="admin-label">Teacher</label>
              <select id="pay-user" name="userId" className="admin-input" required>
                {teachers.map((t) => <option key={t.userId} value={t.userId}>{t.name}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="pay-amt" className="admin-label">Amount (SGD)</label>
              <input id="pay-amt" name="amount" required inputMode="decimal" className="admin-input" placeholder="2,400.00" />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="pay-desc" className="admin-label">Description</label>
              <input id="pay-desc" name="description" required maxLength={500} className="admin-input" placeholder="Module 1 teaching fee, 11 sessions" />
            </div>
            <button className="admin-btn sm:col-span-2 justify-self-start">Add payout</button>
          </form>
        )}
      </div>
    </section>
  );
}

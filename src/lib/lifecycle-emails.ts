/**
 * The emails sent when staff change something: class cancelled, session moved,
 * teacher assigned, student withdrawn, invoice paid (receipt). One message per
 * person, recorded in class_email_log (the Agentic Workflows Execution tab).
 * A failure is an escalation checkpoint; nothing here throws to its caller, so
 * call these in `after()` once the change is saved.
 */
import { qboReceiptPdf } from "@/lib/quickbooks";
import { and, eq, inArray, ne } from "drizzle-orm";
import { db } from "@/db";
import { classes, classMembers, courses, invoices, users } from "@/db/schema";
import { classEmailLog } from "@/db/staff-schema";
import { getTemplateAddressing, parseAddressList, renderEmailTemplate } from "@/lib/email-templates";
import { sendSystemEmail } from "@/lib/email";
import { escalate, resolveEscalation } from "@/lib/escalations";
import { formatDate, formatMoney } from "@/lib/lms";

export type LifecycleJob = "cancellation" | "reschedule" | "teacher" | "withdrawal" | "receipt";

const TEMPLATE: Record<LifecycleJob, { template: string; workflow: string }> = {
  cancellation: { template: "class_cancelled", workflow: "class-cancellation" },
  reschedule: { template: "session_rescheduled", workflow: "class-reschedule" },
  teacher: { template: "teacher_assigned", workflow: "teacher-assignment" },
  withdrawal: { template: "withdrawal_confirmation", workflow: "withdrawal-refund" },
  receipt: { template: "payment_receipt", workflow: "payment-receipt" },
};

type Person = { userId: number; name: string; email: string };

async function classValues(classId: number, origin: string) {
  const [row] = await db
    .select({ c: classes, courseTitle: courses.title })
    .from(classes)
    .innerJoin(courses, eq(courses.id, classes.courseId))
    .where(eq(classes.id, classId))
    .limit(1);
  if (!row) return null;
  return {
    COURSE: row.c.title ?? row.courseTitle,
    CLASS: row.c.runCode,
    SCHEDULE: row.c.schedule ?? "",
    START_DATE: row.c.startDate ? formatDate(row.c.startDate) : "",
    MEETING_URL: row.c.meetingUrl ?? `${origin}/studentlogin`,
    LMS_URL: `${origin}/studentlogin`,
  };
}

const members = (classId: number, roles: string[], userId?: number): Promise<Person[]> =>
  db
    .select({ userId: users.id, name: users.name, email: users.email })
    .from(classMembers)
    .innerJoin(users, eq(users.id, classMembers.userId))
    .where(
      and(
        eq(classMembers.classId, classId),
        inArray(classMembers.role, roles),
        userId ? eq(classMembers.userId, userId) : eq(classMembers.status, "enrolled"),
        ne(classMembers.status, "walkin"),
        eq(users.active, true),
      ),
    );

/**
 * Send one job to each person. `key` tells one occasion from another (the invoice
 * or session id). `once`: never send the same occasion again.
 */
async function deliver(job: LifecycleJob, classId: number, people: Person[], vars: Record<string, string>, key = -1, once = false, attachments?: { filename: string; content: Buffer; contentType: string }[]) {
  const { template, workflow } = TEMPLATE[job];
  const ref = `${job}:class:${classId}`;
  const cc = parseAddressList((await getTemplateAddressing(template)).cc).valid;
  let failure: string | null = null;
  for (const p of [...new Map(people.map((x) => [x.userId, x])).values()]) {
    const mine = and(eq(classEmailLog.job, job), eq(classEmailLog.classId, classId), eq(classEmailLog.userId, p.userId), eq(classEmailLog.moduleId, key));
    if (!once) await db.delete(classEmailLog).where(and(mine, eq(classEmailLog.status, "sent")));
    const [claim] = await db
      .insert(classEmailLog)
      .values({ job, classId, userId: p.userId, moduleId: key, status: "sending" })
      .onConflictDoNothing()
      .returning({ id: classEmailLog.id });
    if (!claim) continue;
    try {
      const { subject, html } = await renderEmailTemplate(template, { ...vars, NAME: p.name });
      await sendSystemEmail({ to: p.email, cc: cc.filter((e) => e !== p.email.toLowerCase()), subject, html, attachments });
      await db.update(classEmailLog).set({ status: "sent" }).where(eq(classEmailLog.id, claim.id));
    } catch (err) {
      failure = err instanceof Error ? err.message : String(err);
      await db.delete(classEmailLog).where(eq(classEmailLog.id, claim.id));
      await db.insert(classEmailLog).values({ job, classId, userId: null, moduleId: key, status: "error", detail: `${p.name}: ${failure}`.slice(0, 2000) });
    }
  }
  if (failure) await escalate("lifecycle_email_failed", ref, `${job} email, ${vars.CLASS}: ${failure}`, `/admin/classes/${classId}`, workflow);
  else await resolveEscalation("lifecycle_email_failed", ref);
}

async function safely(job: LifecycleJob, work: () => Promise<void>) {
  try {
    await work();
  } catch (err) {
    console.error(`[lifecycle-emails] ${job} failed:`, err instanceof Error ? err.message : err);
  }
}

export const sendCancellationEmails = (classId: number, origin: string) =>
  safely("cancellation", async () => {
    const vars = await classValues(classId, origin);
    if (vars) await deliver("cancellation", classId, await members(classId, ["student", "teacher"]), vars);
  });

export const sendRescheduleEmails = (classId: number, sessionId: number, change: { old: string; next: string }, origin: string) =>
  safely("reschedule", async () => {
    const vars = await classValues(classId, origin);
    if (vars) await deliver("reschedule", classId, await members(classId, ["student", "teacher"]), { ...vars, OLD_SESSION: change.old, NEW_SESSION: change.next }, sessionId);
  });

export const sendTeacherAssignedEmail = (classId: number, userId: number, origin: string) =>
  safely("teacher", async () => {
    const vars = await classValues(classId, origin);
    if (vars) await deliver("teacher", classId, await members(classId, ["teacher"], userId), vars);
  });

export const sendWithdrawalEmail = (classId: number, userId: number, origin: string) =>
  safely("withdrawal", async () => {
    const vars = await classValues(classId, origin);
    if (vars) await deliver("withdrawal", classId, await members(classId, ["student"], userId), vars);
  });

/** The receipt of a paid invoice, once per invoice. An invoice of no class is skipped. */
export const sendReceiptEmail = (invoiceId: number, origin: string) =>
  safely("receipt", async () => {
    const [row] = await db
      .select({ i: invoices, name: users.name, email: users.email })
      .from(invoices)
      .innerJoin(users, eq(users.id, invoices.userId))
      .where(eq(invoices.id, invoiceId))
      .limit(1);
    if (!row?.i.classId || row.i.status !== "paid") return;
    const vars = await classValues(row.i.classId, origin);
    if (!vars) return;
    // QuickBooks' own receipt goes with it (as ai-lms-tms). Without one the email still goes.
    const pdf = row.i.qboInvoiceId
      ? await qboReceiptPdf(row.i.qboInvoiceId).catch((err) => {
          console.error("[lifecycle-emails] receipt PDF:", err instanceof Error ? err.message : err);
          return null;
        })
      : null;
    await deliver(
      "receipt",
      row.i.classId,
      [{ userId: row.i.userId, name: row.name, email: row.email }],
      {
        ...vars,
        INVOICE_NO: row.i.invoiceNo,
        DESCRIPTION: row.i.description,
        AMOUNT: formatMoney(row.i.amountCents),
        PAID_ON: row.i.paidOn ? formatDate(row.i.paidOn) : "",
      },
      row.i.id,
      true,
      pdf ? [{ filename: `Receipt-${row.i.invoiceNo}.pdf`, content: pdf, contentType: "application/pdf" }] : undefined,
    );
  });

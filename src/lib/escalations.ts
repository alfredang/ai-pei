/**
 * Raising and resolving the Agentic Workflows' escalation checkpoints
 * (src/lib/escalation-points.ts), as ai-lms-tms's lib/directApplicationEscalation.ts.
 *
 * `escalate(kind, ref, detail)` is called where a flow stops and a person is
 * needed. It keeps one open row per (kind, ref) in `workflow_escalations` and
 * emails the Escalation Alert template's To and CC at most once a day while the
 * item stays open. `resolveEscalation(kind, ref)` closes it when a later run
 * succeeds; staff can also mark it resolved on the workflow's Email Alerts tab.
 *
 * Never throws: a failed alert must not break the flow that raised it. When the
 * alert email itself fails (mail is down), the row still records the item, and
 * the next escalation of it tries the email again.
 */
import { and, desc, eq, inArray, isNull, lt, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { workflowEscalations } from "@/db/staff-schema";
import { ESCALATION_POINTS, type EscalationKind } from "@/lib/escalation-points";
import { checkpointNo, workflowOf } from "@/lib/agentic-workflows";
import { sendSystemEmail } from "@/lib/email";
import { getTemplateAddressing, parseAddressList, renderEmailTemplate } from "@/lib/email-templates";
import { SITE_ORIGIN } from "@/lib/html-url";

const DAY_MS = 24 * 60 * 60 * 1000;

export type EscalationRow = typeof workflowEscalations.$inferSelect;

/** Where an item is handled: a path on this site (made absolute here) or a full link. */
function absolute(link: string | undefined): string | null {
  if (!link) return null;
  return link.startsWith("/") ? `${SITE_ORIGIN}${link}` : link;
}

/**
 * Record that `ref` (e.g. "contract:12") stopped at checkpoint `kind`, and alert
 * the escalation list unless it was alerted in the last 24 hours. `workflow` is the
 * chart that reached it, when a checkpoint is drawn on two (the QuickBooks sends:
 * the Invoice Subflow, or the hourly Instalment Invoices clock); it must draw `kind`.
 */
export async function escalate(kind: EscalationKind, ref: string, detail: string, link?: string, workflow?: string): Promise<void> {
  const point = ESCALATION_POINTS[kind];
  try {
    const now = new Date();
    const owner = workflow && checkpointNo(workflow, kind) ? workflow : point.workflow;
    const values = {
      kind,
      ref: ref.slice(0, 160),
      workflow: owner,
      detail: detail.slice(0, 4000),
      link: absolute(link)?.slice(0, 500) ?? null,
    };
    const [row] = await db
      .insert(workflowEscalations)
      .values(values)
      .onConflictDoUpdate({
        target: [workflowEscalations.kind, workflowEscalations.ref],
        targetWhere: sql`status = 'open'`,
        set: { workflow: values.workflow, detail: values.detail, link: values.link, lastAt: now, count: sql`${workflowEscalations.count} + 1` },
      })
      .returning();
    if (!row) return;
    console.warn(`[escalation] ${kind} ${ref}: ${detail.slice(0, 300)}`);

    // Claim the day's alert, so two servers (or two calls) send it once.
    const [claimed] = await db
      .update(workflowEscalations)
      .set({ emailedAt: now })
      .where(
        and(
          eq(workflowEscalations.id, row.id),
          or(isNull(workflowEscalations.emailedAt), lt(workflowEscalations.emailedAt, new Date(now.getTime() - DAY_MS))),
        ),
      )
      .returning({ id: workflowEscalations.id });
    if (!claimed) return;

    try {
      await sendAlert(row);
    } catch (err) {
      // Let the next escalation of this item try the email again.
      await db.update(workflowEscalations).set({ emailedAt: null }).where(eq(workflowEscalations.id, row.id));
      console.error(`[escalation] alert email for ${kind} ${ref} failed:`, err instanceof Error ? err.message : err);
    }
  } catch (err) {
    console.error(`[escalation] ${kind} ${ref} not recorded:`, err instanceof Error ? err.message : err);
  }
}

async function sendAlert(row: EscalationRow) {
  const point = ESCALATION_POINTS[row.kind as EscalationKind];
  const workflow = workflowOf(row.workflow);
  const addr = await getTemplateAddressing("escalation_alert");
  const to = parseAddressList(addr.to).valid;
  const cc = parseAddressList(addr.cc).valid.filter((e) => !to.includes(e));
  if (!to.length) throw new Error("The Escalation alert template has no To address");
  const workflowUrl = `${SITE_ORIGIN}/admin/agentic-workflows/${row.workflow}?tab=alerts`;
  const { subject, html } = await renderEmailTemplate("escalation_alert", {
    CHECKPOINT: checkpointNo(row.workflow, row.kind as EscalationKind) ?? "E",
    WORKFLOW: workflow?.title ?? row.workflow,
    TITLE: point.title,
    DETAIL: `${row.detail ?? ""}${row.count > 1 ? ` (seen ${row.count} times)` : ""}`,
    ACTION: point.action,
    ITEM_URL: row.link ?? workflowUrl,
    WORKFLOW_URL: workflowUrl,
  });
  await sendSystemEmail({ to: to.join(", "), cc, subject, html });
}

/** Close the open item, e.g. when a retry succeeded. Never throws. */
export async function resolveEscalation(kind: EscalationKind, ref: string, by = "system"): Promise<void> {
  try {
    await db
      .update(workflowEscalations)
      .set({ status: "resolved", resolvedAt: new Date(), resolvedBy: by })
      .where(and(eq(workflowEscalations.kind, kind), eq(workflowEscalations.ref, ref.slice(0, 160)), eq(workflowEscalations.status, "open")));
  } catch (err) {
    console.error(`[escalation] resolve ${kind} ${ref} failed:`, err instanceof Error ? err.message : err);
  }
}

/** Staff marks an item resolved on the Email Alerts tab. */
export async function resolveEscalationById(id: number, by: string): Promise<void> {
  await db
    .update(workflowEscalations)
    .set({ status: "resolved", resolvedAt: new Date(), resolvedBy: by })
    .where(and(eq(workflowEscalations.id, id), eq(workflowEscalations.status, "open")));
}

/** Open items of some workflows (newest first), and the latest resolved ones of one workflow. */
export async function openEscalations(workflows: string[]): Promise<EscalationRow[]> {
  if (!workflows.length) return [];
  try {
    return await db
      .select()
      .from(workflowEscalations)
      .where(and(inArray(workflowEscalations.workflow, workflows), eq(workflowEscalations.status, "open")))
      .orderBy(desc(workflowEscalations.lastAt))
      .limit(500);
  } catch {
    return []; // table not there yet (first boot)
  }
}

export async function recentlyResolved(workflow: string, limit = 10): Promise<EscalationRow[]> {
  try {
    return await db
      .select()
      .from(workflowEscalations)
      .where(and(eq(workflowEscalations.workflow, workflow), eq(workflowEscalations.status, "resolved")))
      .orderBy(desc(workflowEscalations.resolvedAt))
      .limit(limit);
  } catch {
    return [];
  }
}

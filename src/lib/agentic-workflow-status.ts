/**
 * Active / Inactive / Stopped for every Agentic Workflow, as ai-lms-tms's
 * lib/sop/sopFlowStatusRule.ts, read from the live state the workflow depends on.
 * Read only: it never runs a job or sends anything.
 *
 *   Inactive  something the workflow needs is switched off or not set up
 *             (mail credentials, the Google calendar, QuickBooks or Auto invoice,
 *             the Claude subscription token, blog reviewers, the blog schedule,
 *             the class email jobs).
 *   Stopped   an escalation checkpoint of the workflow (src/lib/escalation-points.ts)
 *             was hit in the last 24 hours and is still open, or a class email job's
 *             latest send failed. Checkpoints that only need a person (a teacher to
 *             approve, a date to set) never stop a workflow.
 *   Active    otherwise.
 *
 * When a workflow comes to depend on something new, add its check here in the same
 * commit as the code.
 */
import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { classEmailLog, workflowEscalations } from "@/db/staff-schema";
import type { AgenticWorkflow } from "@/lib/agentic-workflows";
import { getReviewers } from "@/lib/blog-pipeline";
import { CLASS_EMAIL_JOBS, getJobConfigs, type ClassEmailKind } from "@/lib/class-emails";
import { mailTransport } from "@/lib/email";
import { ESCALATION_POINTS, type EscalationKind } from "@/lib/escalation-points";
import { calendarSyncOn } from "@/lib/google-calendar";
import { getCredential } from "@/lib/secrets";
import { getQboConfig, qboState } from "@/lib/quickbooks";
import { weeklyBlogState } from "@/lib/scheduler";

export type WorkflowState = "active" | "inactive" | "stopped" | "manual";

export type WorkflowStatus = {
  state: WorkflowState;
  label: string;
  /** One plain sentence: why this state. */
  detail: string;
  /** Live facts behind it, e.g. "Class confirmation: on, from 10:00 SGT, 7 days before the class starts". */
  facts: string[];
  /** Open escalation items of the workflow (person checkpoints included). */
  openItems: number;
  lastRunAt: Date | null;
};

const LABELS: Record<WorkflowState, string> = { active: "Active", inactive: "Inactive", stopped: "Stopped", manual: "Manual" };
const DAY_MS = 24 * 60 * 60 * 1000;

/** Which class email jobs each workflow runs. */
const JOBS: Record<string, ClassEmailKind[]> = { "class-emails": ["confirmation", "welcome"], certificates: ["certificate"], "class-reminder": ["confirmation"], "welcome-email": ["welcome"] };
/** Workflows whose drafts are written by Claude (Agent SDK, anthropic_auth_token). */
const NEEDS_CLAUDE = new Set(["blog-pipeline", "youtube-blog"]);
const NEEDS_MAIL = new Set(["programme-application", "enrolment-contract", "self-registration", "lead-capture", "blog-pipeline", "newsletter", "class-emails", "certificates", "class-reminder", "welcome-email", "teacher-assignment", "class-cancellation", "class-reschedule", "withdrawal-refund", "payment-receipt"]);

async function latestLog(kind: ClassEmailKind, status?: string) {
  const [row] = await db
    .select({ status: classEmailLog.status, detail: classEmailLog.detail, createdAt: classEmailLog.createdAt })
    .from(classEmailLog)
    .where(status ? and(eq(classEmailLog.job, kind), eq(classEmailLog.status, status)) : eq(classEmailLog.job, kind))
    .orderBy(desc(classEmailLog.id))
    .limit(1);
  return row ?? null;
}

/** Each requested workflow's status, keyed by workflow id. Never throws: a failed read shows as unknown (no status). */
export async function workflowStatuses(workflows: AgenticWorkflow[]): Promise<Record<string, WorkflowStatus>> {
  if (!workflows.length) return {};
  const ids = workflows.map((w) => w.id);
  const safe = <T,>(p: Promise<T>, fallback: T) => p.catch(() => fallback);
  const [mail, claude, calendarOn, qbo, qboCfg, reviewers, blog, jobCfg, open] = await Promise.all([
    safe(mailTransport(), null),
    safe(getCredential("anthropic_auth_token").then(Boolean), false),
    safe(calendarSyncOn(), false),
    safe(qboState(), { appSet: false, connected: false, sandbox: false, viaTms: false, realmId: null as string | null }),
    safe(getQboConfig(), null),
    safe(getReviewers(), [] as string[]),
    safe(weeklyBlogState(), { enabled: false, armed: false }),
    safe(getJobConfigs(), null),
    safe(
      db
        .select({ kind: workflowEscalations.kind, workflow: workflowEscalations.workflow, lastAt: workflowEscalations.lastAt })
        .from(workflowEscalations)
        .where(and(eq(workflowEscalations.status, "open"), inArray(workflowEscalations.workflow, ids))),
      [],
    ),
  ]);

  const out: Record<string, WorkflowStatus> = {};
  for (const w of workflows) {
    const facts: string[] = [];
    let inactive: string | null = null;
    let stopped: string | null = null;
    let lastRunAt: Date | null = null;

    if (NEEDS_MAIL.has(w.id)) {
      facts.push(mail ? `Mail: ${mail === "gmail" ? "Gmail OAuth" : "SMTP"}` : "Mail: not set");
      if (!mail) inactive = "No mail is set up: save Gmail OAuth or SMTP on Settings → Credentials.";
    }

    if (NEEDS_CLAUDE.has(w.id)) {
      facts.push(claude ? "Claude: subscription token saved" : "Claude: no subscription token");
      if (!inactive && !claude) inactive = "No Claude subscription token is saved on Settings → Credentials, so no draft can be written.";
    }

    switch (w.id) {
      case "google-calendar-sync":
        facts.push(calendarOn ? "Calendar: chosen, Gmail OAuth saved" : "Calendar: not set");
        if (!calendarOn) inactive = "No calendar is chosen (or the Gmail OAuth account is missing) on Settings → Credentials.";
        break;
      case "blog-pipeline":
        facts.push(`Reviewers: ${reviewers.length}`);
        if (!inactive && !reviewers.length) inactive = "No reviewers are set on Marketing → Blog Pipeline, so drafts reach nobody.";
        break;
      case "youtube-blog":
        facts.push(`Blog Schedule: ${blog.enabled ? "switched on" : "switched off"}${blog.enabled ? (blog.armed ? ", armed in this server" : ", not armed in this server") : ""}`);
        if (inactive) break;
        if (!blog.enabled) inactive = "Switched off on Site Settings → Blog Schedule (Run now still works).";
        else if (!blog.armed) inactive = "Switched on, but not armed since the server last started: save Site Settings → Blog Schedule to arm it.";
        break;
      case "quickbooks-invoice":
      case "instalment-invoices": {
        facts.push(qbo.connected ? `QuickBooks: connected${qboCfg?.companyName ? ` (${qboCfg.companyName})` : ""}${qbo.sandbox ? ", sandbox" : ""}` : qbo.appSet ? "QuickBooks: app keys saved, not connected" : "QuickBooks: no app keys");
        if (w.id === "quickbooks-invoice") {
          facts.push(`Auto invoice: ${qboCfg?.autoInvoice ? "on" : "off"}${qboCfg?.itemId ? `, item ${qboCfg.itemName || qboCfg.itemId}` : ", no course fee item"}`);
        } else if (qboCfg) {
          facts.push(`Later instalments emailed ${qboCfg.sendDaysBefore} days before they fall due, checked every hour`);
        }
        if (!qbo.connected) inactive = "QuickBooks is not connected: Company Settings → QuickBooks.";
        else if (w.id === "quickbooks-invoice" && !(qboCfg?.autoInvoice && qboCfg.itemId)) inactive = "Auto invoice is off (or no course fee item is chosen) on Company Settings → QuickBooks.";
        break;
      }
    }

    const kinds = JOBS[w.id];
    if (kinds && jobCfg) {
      for (const k of kinds) {
        const c = jobCfg[k];
        const when = k === "certificate" ? `from ${c.time} SGT after each module is over` : `from ${c.time} SGT, ${c.days} days before the class starts`;
        facts.push(`${CLASS_EMAIL_JOBS[k].label}: ${c.on ? "on" : "off"}, ${when}`);
      }
      const on = kinds.filter((k) => jobCfg[k].on);
      if (!on.length && !inactive) inactive = kinds.length === 1 ? "Its job is switched off on Class Emails." : "All its jobs are switched off on Class Emails.";
      const sent = (await Promise.all(kinds.map((k) => safe(latestLog(k, "sent"), null)))).filter((r) => r != null);
      lastRunAt = sent.length ? new Date(Math.max(...sent.map((r) => r!.createdAt.getTime()))) : null;
      for (const k of on) {
        const last = await safe(latestLog(k), null);
        if (last?.status === "error") {
          stopped = `"${CLASS_EMAIL_JOBS[k].label}" failed on its last send${last.detail ? `: ${last.detail.slice(0, 200)}` : "."} The next check retries it.`;
          break;
        }
      }
    }

    const mine = open.filter((r) => r.workflow === w.id);
    const hard = mine.filter((r) => !ESCALATION_POINTS[r.kind as EscalationKind]?.person && Date.now() - r.lastAt.getTime() < DAY_MS);
    if (!stopped && hard.length) {
      const first = ESCALATION_POINTS[hard[0].kind as EscalationKind];
      stopped = `${first?.title ?? hard[0].kind}${hard.length > 1 ? ` (and ${hard.length - 1} more open item${hard.length > 2 ? "s" : ""})` : ""}. See Email Alerts.`;
    }
    if (mine.length) facts.push(`Open escalation items: ${mine.length}`);

    const make = (state: WorkflowState, detail: string): WorkflowStatus => ({ state, label: LABELS[state], detail, facts, openItems: mine.length, lastRunAt });
    if (w.manual) out[w.id] = make("manual", "Carried out by staff: the portal records it but does not run it by itself.");
    else if (inactive) out[w.id] = make("inactive", inactive);
    else if (stopped) out[w.id] = make("stopped", stopped);
    else out[w.id] = make("active", mine.length ? `Running. ${mine.length} item${mine.length === 1 ? "" : "s"} waiting for a person (Email Alerts).` : "Running: everything it needs is set up.");
  }
  return out;
}

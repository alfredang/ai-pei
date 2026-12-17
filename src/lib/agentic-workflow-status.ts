/**
 * Active / Inactive / Stopped for the Agentic Workflows page, as ai-lms-tms's
 * lib/sop/sopFlowStatusRule.ts, read from the only job records ai-pei keeps:
 * the class email jobs' switches (setting `class_email_jobs`, getJobConfigs)
 * and their send log (`class_email_log`). Read only: it never runs a job.
 *
 *   Inactive  every job of the workflow is switched off on Class Emails.
 *   Stopped   a switched-on job's latest log entry is an error (its last send failed;
 *             the claims were released, so the next check retries).
 *   Active    otherwise.
 *
 * A job that fails before it sends (e.g. a template with no To address) is only
 * written to the server log, so it cannot show here.
 * Workflows without `statusJobs` have no such record and show no status.
 */
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { classEmailLog } from "@/db/staff-schema";
import type { AgenticWorkflow } from "@/lib/agentic-workflows";
import { CLASS_EMAIL_JOBS, getJobConfigs, type ClassEmailKind } from "@/lib/class-emails";

export type WorkflowState = "active" | "inactive" | "stopped";

export type WorkflowStatus = {
  state: WorkflowState;
  label: string;
  /** One plain sentence: why this state. */
  detail: string;
  /** Each job's live schedule, e.g. "Class confirmation: on, from 10:00 SGT, 7 days before the class starts". */
  jobs: string[];
  lastSentAt: Date | null;
};

const LABELS: Record<WorkflowState, string> = { active: "Active", inactive: "Inactive", stopped: "Stopped" };

async function latestRow(kind: ClassEmailKind, status?: string) {
  const [row] = await db
    .select({ status: classEmailLog.status, detail: classEmailLog.detail, createdAt: classEmailLog.createdAt })
    .from(classEmailLog)
    .where(status ? and(eq(classEmailLog.job, kind), eq(classEmailLog.status, status)) : eq(classEmailLog.job, kind))
    .orderBy(desc(classEmailLog.id))
    .limit(1);
  return row ?? null;
}

/** Status of each workflow that has scheduled jobs, keyed by workflow id. */
export async function workflowStatuses(workflows: AgenticWorkflow[]): Promise<Record<string, WorkflowStatus>> {
  const withJobs = workflows.filter((w) => w.statusJobs?.length);
  if (!withJobs.length) return {};
  const cfg = await getJobConfigs();
  const out: Record<string, WorkflowStatus> = {};
  for (const w of withJobs) {
    const kinds = w.statusJobs!;
    const jobs = kinds.map((k) => {
      const c = cfg[k];
      const when = k === "certificate" ? `from ${c.time} SGT after each module is over` : `from ${c.time} SGT, ${c.days} days before the class starts`;
      return `${CLASS_EMAIL_JOBS[k].label}: ${c.on ? "on" : "off"}, ${when}`;
    });
    const on = kinds.filter((k) => cfg[k].on);
    const sent = (await Promise.all(kinds.map((k) => latestRow(k, "sent")))).filter((r) => r != null);
    const lastSentAt = sent.length ? new Date(Math.max(...sent.map((r) => r!.createdAt.getTime()))) : null;
    const make = (state: WorkflowState, detail: string): WorkflowStatus => ({ state, label: LABELS[state], detail, jobs, lastSentAt });

    if (!on.length) {
      out[w.id] = make("inactive", kinds.length === 1 ? "Its job is switched off on Class Emails." : "All its jobs are switched off on Class Emails.");
      continue;
    }
    let failed: { kind: ClassEmailKind; detail: string | null } | null = null;
    for (const k of on) {
      const last = await latestRow(k);
      if (last?.status === "error") {
        failed = { kind: k, detail: last.detail };
        break;
      }
    }
    if (failed) {
      const why = (failed.detail ?? "").slice(0, 200);
      out[w.id] = make("stopped", `"${CLASS_EMAIL_JOBS[failed.kind].label}" failed on its last send${why ? `: ${why}` : "."} The next check retries it.`);
      continue;
    }
    out[w.id] = make(
      "active",
      on.length < kinds.length ? `Running: ${on.length} of ${kinds.length} jobs are switched on.` : kinds.length === 1 ? "Running: its job is switched on." : "Running: every job is switched on.",
    );
  }
  return out;
}

/**
 * The escalation checkpoints of the Agentic Workflows, as ai-lms-tms's
 * lib/directApplicationEscalationRule.ts: one entry per decision point where the
 * automatic flow stops and a person is needed. The flow charts
 * (src/lib/agentic-workflows.ts) draw them on the decision's "No" branch, and
 * the code raises them with `escalate(kind, …)` (src/lib/escalations.ts), which
 * records the item and emails the Escalation Alert template's To and CC.
 *
 * Pure data, safe in client components. When a checkpoint's code changes,
 * change its entry here in the same commit.
 */
export type EscalationKind =
  | "application_email_failed"
  | "contract_pdf_failed"
  | "contract_drive_failed"
  | "contract_email_failed"
  | "teacher_pending"
  | "calendar_sync_failed"
  | "class_email_no_to"
  | "class_email_failed"
  | "certificate_email_failed"
  | "lead_email_failed"
  | "blog_review_not_sent"
  | "youtube_blog_failed"
  | "qbo_not_ready"
  | "qbo_invoice_failed"
  | "qbo_send_failed"
  | "qbo_due_date_unclear"
  | "qbo_contract_void"
  | "lifecycle_email_failed";

export type EscalationPoint = {
  /** The workflow (src/lib/agentic-workflows.ts) whose chart draws it. */
  workflow: string;
  /** The decision on the chart, phrased as its question. */
  decision: string;
  /** The alert's headline: what happened. */
  title: string;
  /** What the person does about it. */
  action: string;
  /**
   * A person is simply needed (an approval, a date to set): the flow itself is fine,
   * so an open item of this kind never marks the workflow Stopped.
   */
  person?: boolean;
};

const SEND_HELP = "Check Gmail (OAuth) or SMTP on Settings → Credentials (Company Settings → Integrations shows which is set).";

export const ESCALATION_POINTS: Record<EscalationKind, EscalationPoint> = {
  application_email_failed: {
    workflow: "programme-application",
    decision: "Admissions emailed?",
    title: "An application was saved, but its email to admissions failed",
    action: `Open Applications to read it. ${SEND_HELP}`,
  },
  contract_pdf_failed: {
    workflow: "enrolment-contract",
    decision: "Signed PDF printed?",
    title: "A signed contract could not be printed to PDF",
    action: "Open the contract and press File in Drive and email again. If it fails again, the server log shows the [contracts] error.",
  },
  contract_drive_failed: {
    workflow: "enrolment-contract",
    decision: "Filed in Google Drive?",
    title: "A signed contract was not filed in Google Drive",
    action: "Check the Google OAuth account on Settings → Credentials, then press File in Drive and email again on the contract.",
  },
  contract_email_failed: {
    workflow: "enrolment-contract",
    decision: "Emailed to the student?",
    title: "A signed contract was not emailed to the student",
    action: `${SEND_HELP} Then press File in Drive and email again on the contract.`,
  },
  teacher_pending: {
    workflow: "self-registration",
    decision: "Registering as a student?",
    title: "A teacher registered for a class and is waiting for approval",
    action: "Approve or remove them under Teachers on the class's admin page.",
    person: true,
  },
  calendar_sync_failed: {
    workflow: "google-calendar-sync",
    decision: "Google accepted the events?",
    title: "A class could not be synced to Google Calendar",
    action: "Check the calendar and the Gmail OAuth account on Settings → Credentials (its token needs the Calendar scope), then press Sync to Google Calendar on the class.",
  },
  class_email_no_to: {
    workflow: "class-emails",
    decision: "Template has a To address?",
    title: "A class email job stopped: its template has no To address",
    action: "Set the To on Company Settings → Email Templates (Class confirmation or Welcome to TIA PEI LMS). The next check, within 5 minutes, sends what is due.",
  },
  class_email_failed: {
    workflow: "class-emails",
    decision: "Sent?",
    title: "A class email could not be sent",
    action: `${SEND_HELP} The claims were released, so the next check (every 5 minutes) tries again; the log is on Class Emails.`,
  },
  certificate_email_failed: {
    workflow: "certificates",
    decision: "Printed and sent?",
    title: "A module certificate email could not be sent",
    action: `${SEND_HELP} The next check (every 5 minutes) tries again; the log is on Class Emails.`,
  },
  lead_email_failed: {
    workflow: "lead-capture",
    decision: "Team emailed?",
    title: "A website lead was saved, but its notification email failed",
    action: `Open Leads to follow it up. ${SEND_HELP}`,
  },
  blog_review_not_sent: {
    workflow: "blog-pipeline",
    decision: "Every reviewer emailed?",
    title: "A blog post is waiting for review, but its reviewers were not all emailed",
    action: "Set the reviewers on Marketing → Blog Pipeline, and check the mail credentials; the post is in Pending Review.",
  },
  youtube_blog_failed: {
    workflow: "youtube-blog",
    decision: "Post written?",
    title: "The YouTube video to blog post run failed",
    action: "Read the run's error on Site Settings → Blog Schedule, fix it (Claude token, channel, transcript), then press Run now.",
  },
  qbo_not_ready: {
    workflow: "quickbooks-invoice",
    decision: "QuickBooks connected?",
    title: "A student signed, but QuickBooks is not ready, so no invoice was made",
    action: "Connect QuickBooks and choose the course fee item on Company Settings → QuickBooks, then press Create QuickBooks invoices on the contract.",
  },
  qbo_invoice_failed: {
    workflow: "quickbooks-invoice",
    decision: "Invoices created?",
    title: "QuickBooks refused a student invoice",
    action: "Read QuickBooks's reason below, fix it in QuickBooks or on Company Settings → QuickBooks, then press Create QuickBooks invoices on the contract.",
  },
  qbo_send_failed: {
    workflow: "quickbooks-invoice",
    decision: "Emailed by QuickBooks?",
    title: "QuickBooks did not email an invoice to the student",
    action: "Press Send now beside the invoice on the contract, or send it from QuickBooks.",
  },
  qbo_due_date_unclear: {
    workflow: "instalment-invoices",
    decision: "Due date readable?",
    title: "An instalment invoice has no due date the system can read, so it will not be sent by itself",
    action: "Press Send now beside the invoice on the contract when it falls due (or set its due date in QuickBooks and send it there).",
    person: true,
  },
  lifecycle_email_failed: {
    workflow: "class-cancellation",
    decision: "Emails sent?",
    title: "A cancellation, reschedule, teacher, withdrawal or receipt email could not be sent",
    action: `${SEND_HELP} It is not retried by itself: email the person yourself, then mark the item resolved.`,
  },
  qbo_contract_void: {
    workflow: "instalment-invoices",
    decision: "Contract still signed?",
    title: "A voided contract still has an unpaid QuickBooks invoice",
    action: "Void the invoice (or issue a credit note) in QuickBooks. The refund follows Schedule D of the contract.",
  },
};

export const ESCALATION_KINDS = Object.keys(ESCALATION_POINTS) as EscalationKind[];

export function escalationKindsOf(workflow: string): EscalationKind[] {
  return ESCALATION_KINDS.filter((k) => ESCALATION_POINTS[k].workflow === workflow);
}

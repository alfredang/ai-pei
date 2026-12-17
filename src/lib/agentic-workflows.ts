/**
 * Agentic Workflows: what the academy's systems do on their own, step by step,
 * modelled on ai-lms-tms's Agentic Workflows page (components/training-provider/
 * WorkflowGuidesView.tsx, lib/sop/sopFlowStatusRule.ts, lib/sop/sopEmailRule.ts).
 *
 * Documentation only: nothing here changes how a workflow runs. Each workflow
 * names the code it describes (`sources`); when that code changes, change the
 * workflow here in the same commit. Email recipients are described by where they
 * are kept (a template, a setting, a constant in code), never written out.
 *
 * Only the scheduled class emails keep an on/off switch and a run record
 * (setting `class_email_jobs`, table `class_email_log`), so only workflows that
 * list `statusJobs` show an Active / Inactive / Stopped status
 * (src/lib/agentic-workflow-status.ts); the others show their trigger.
 */
import type { ClassEmailKind } from "@/lib/class-emails";

export type WorkflowCategoryId = "admin" | "training" | "marketing";

export type WorkflowCategory = { id: WorkflowCategoryId; title: string; description: string };

/** Landing-page order: Admin first. Only categories with workflows are listed. */
export const WORKFLOW_CATEGORIES: WorkflowCategory[] = [
  { id: "admin", title: "Admin", description: "Applications, enrolment and the PEI-Student Contract, self-registration and the class calendar." },
  { id: "training", title: "Training", description: "Running the class: class emails, e-attendance and certificates." },
  { id: "marketing", title: "Marketing", description: "Website leads, the blog and the newsletter." },
];

export type TriggerKind = "schedule" | "event" | "manual";

export type WorkflowTrigger = { kind: TriggerKind; text: string };

export type WorkflowEmail = {
  name: string;
  /** Email template key (Company Settings → Email Templates), when the email has one. */
  template?: string;
  when: string;
  /** Who receives it, described by where the addresses are kept. */
  to: string;
};

export type WorkflowStep = { title: string; detail: string };

export type AgenticWorkflow = {
  id: string;
  category: WorkflowCategoryId;
  title: string;
  description: string;
  triggers: WorkflowTrigger[];
  steps: WorkflowStep[];
  emails: WorkflowEmail[];
  /** The code this workflow describes. */
  sources: string[];
  /** Scheduled class-email jobs behind it: these give the status chip. */
  statusJobs?: ClassEmailKind[];
  /** Where staff see or change it. */
  manage?: { label: string; href: string }[];
};

export const TRIGGER_LABEL: Record<TriggerKind, string> = { schedule: "Scheduled", event: "On an event", manual: "Staff action" };

const TEMPLATES = "Company Settings → Email Templates";

export const AGENTIC_WORKFLOWS: AgenticWorkflow[] = [
  // ── Admin ─────────────────────────────────────────────────────────────────
  {
    // src/app/api/apply/route.ts, src/lib/email.ts (sendApplicationEmail)
    id: "programme-application",
    category: "admin",
    title: "Programme Application",
    description: "An applicant registers on the website; the application is saved, credited to its affiliate and emailed to admissions.",
    triggers: [{ kind: "event", text: "An applicant submits the programme application form (/apply)." }],
    steps: [
      { title: "Check the request", detail: "At most 5 applications per 10 minutes from one address, a Turnstile captcha, and the spam blocklist. A blocked email is answered as if it worked, and nothing is saved or sent." },
      { title: "Credit the affiliate", detail: "The ref code from the tracking link is matched to an active affiliate. An unknown or inactive code is still saved, but credited to no one." },
      { title: "Save the application", detail: "The applicant, programme, preferred start, study mode and contract details (ID, date of birth, qualification, experience) are saved as an application." },
      { title: "Email admissions", detail: "The application is emailed to the admissions team, replying to the applicant. The ID number is masked to its last 4 characters; the full number is shown to Admin and Principal only. A failed email never loses the application." },
      { title: "Staff take it on", detail: "Staff review it under Applications and, once the batch is confirmed, enrol the student (Enrolment and PEI-Student Contract)." },
    ],
    emails: [
      {
        name: "Student application",
        when: "As soon as the application is saved",
        to: "The admissions team: a fixed To and CC list in code (APPLICATION_TO and APPLICATION_CC in src/lib/email.ts); replies go to the applicant.",
      },
    ],
    sources: ["src/app/api/apply/route.ts", "src/lib/email.ts"],
    manage: [{ label: "Applications", href: "/admin/affiliates" }],
  },
  {
    // src/lib/enrolment.ts, src/lib/contracts.ts, src/lib/contract-sign.ts, src/lib/contract-pdf.ts,
    // src/lib/drive-contracts.ts, src/app/admin/enrolments/page.tsx
    id: "enrolment-contract",
    category: "admin",
    title: "Enrolment and PEI-Student Contract",
    description: "Enrol a student, release the Standard PEI-Student Contract, and file and email it once the student signs.",
    triggers: [
      { kind: "manual", text: "Admin or Principal enrols the student and releases the contract on Enrolments." },
      { kind: "event", text: "The student signs, in the LMS or through the private signing link." },
    ],
    steps: [
      { title: "Enrol", detail: "One form creates the student's account (if new), their place in the class and a draft contract filled in from the class and its course proposal." },
      { title: "Email the student", detail: "The student is emailed that they are enrolled, with the LMS sign-in link. A failed email is reported on the page, never blocking the enrolment." },
      { title: "Add to the class calendar", detail: "After the page answers, the class's Google Calendar events are synced so the new student is a guest (Google Calendar Sync)." },
      { title: "Release", detail: "Staff check Schedules A to D and release the contract: draft becomes sent, and the student is emailed the link to read and sign it. The private signing link and its QR code (14 days, no sign-in) are shown on the enrolment page." },
      { title: "Student signs", detail: "The student acknowledges the Form 12 Advisory Note, types their name and signs. The contract is dated that day, the Principal's countersignature from Company Settings is added, and it is frozen." },
      { title: "File and email the signed contract", detail: "After the response, the contract is printed to PDF by headless Chromium, filed in Google Drive (PEI projects folder / course / class / Student Contracts) and emailed to the student with the PDF. Each step's failure is logged, never thrown." },
      { title: "Unlock the class emails", detail: "A sent or signed contract puts the student on the class confirmation and welcome emails; the module certificate email waits for a signed contract." },
    ],
    emails: [
      { name: "Class enrolment", template: "class_enrolment", when: "When the student is enrolled", to: "The student." },
      { name: "Student contract", template: "student_contract", when: "When the contract is released", to: "The student, with the link to sign." },
      {
        name: "Signed student contract",
        template: "student_contract_signed",
        when: "Right after the student signs",
        to: "The student, with the signed PDF; CC the academy's copies, a fixed list in code (SIGNED_CONTRACT_CC in src/lib/contract-pdf.ts).",
      },
    ],
    sources: ["src/lib/enrolment.ts", "src/lib/contracts.ts", "src/lib/contract-sign.ts", "src/lib/contract-pdf.ts", "src/lib/drive-contracts.ts", "src/app/admin/enrolments/page.tsx"],
    manage: [
      { label: "Enrolments", href: "/admin/enrolments" },
      { label: "Email Templates", href: "/admin/company/email-templates" },
    ],
  },
  {
    // src/app/api/session/register/route.ts, src/app/api/session/register-verify/route.ts,
    // src/lib/class-registration.ts, src/lib/login-codes.ts
    id: "self-registration",
    category: "admin",
    title: "Self-Registration with a Course Run ID",
    description: "A student or teacher joins a class on the student sign-in page with the class's Course Run ID and an emailed code.",
    triggers: [{ kind: "event", text: "Someone registers on /studentlogin with a Course Run ID." }],
    steps: [
      { title: "Find the class", detail: "The Course Run ID must name a class that is not completed or cancelled." },
      { title: "Prove the email", detail: "A 6-digit code is emailed. It lasts 10 minutes, allows 5 tries and works once." },
      { title: "Student: enrolled at once", detail: "A student gets the student role and a place in the class, is signed in and taken to the class page." },
      { title: "Teacher: waits for approval", detail: "A teacher joins as pending and gets the teacher role only when an Admin approves them on the class page." },
      { title: "No contract yet", detail: "Self-registration opens no contract. The class emails reach the student only once a contract for the class is released on Enrolments." },
    ],
    emails: [{ name: "Registration code", when: "When the form is sent", to: "The person registering (the address they typed)." }],
    sources: ["src/app/api/session/register/route.ts", "src/app/api/session/register-verify/route.ts", "src/lib/class-registration.ts", "src/lib/login-codes.ts"],
    manage: [{ label: "Classes", href: "/admin/classes" }],
  },
  {
    // src/lib/google-calendar.ts, src/app/admin/classes/[id]/page.tsx, src/app/admin/enrolments/page.tsx,
    // src/app/lms/classes/[id]/page.tsx
    id: "google-calendar-sync",
    category: "admin",
    title: "Google Calendar Sync",
    description: "Every class session is an event on the academy's Google Calendar, with the live class link and the class's people as guests.",
    triggers: [
      { kind: "event", text: "After a class, its sessions or its members change (run once the page has answered)." },
      { kind: "manual", text: "Sync to Google Calendar on the class's admin page." },
    ],
    steps: [
      { title: "Switched on", detail: "Off until a calendar is chosen under Settings → Credentials (google_calendar_id). It uses the Gmail OAuth account, whose token needs the Calendar scope." },
      { title: "One event per session", detail: "Each session's event id is derived from the class and session ids, so a sync can be repeated safely." },
      { title: "Guests", detail: "The class's teachers and enrolled students are added as guests, who cannot invite others or see each other." },
      { title: "Google Meet", detail: "A live online class with no class link gets one Meet on its first session's event, saved as the class link; every session then carries that Meet." },
      { title: "Nobody is notified", detail: "Every insert, update and delete is written without Google notification emails." },
    ],
    emails: [],
    sources: ["src/lib/google-calendar.ts", "src/app/admin/classes/[id]/page.tsx", "src/app/admin/enrolments/page.tsx", "src/app/lms/classes/[id]/page.tsx"],
    manage: [
      { label: "Admin Calendar", href: "/admin/calendar" },
      { label: "Credentials", href: "/admin/settings/credentials" },
    ],
  },

  // ── Training ──────────────────────────────────────────────────────────────
  {
    // src/lib/class-emails.ts (runClassJob, tick), src/instrumentation.ts, src/app/admin/company/class-emails/page.tsx
    id: "class-emails",
    category: "training",
    title: "Class Confirmation and Welcome Emails",
    description: "Before a class starts, its students get the class confirmation, then the Welcome to TIA PEI LMS email.",
    triggers: [
      { kind: "schedule", text: "A clock started at server boot checks every 5 minutes. Each job sends from its time of day (default 10:00 SGT): the confirmation 7 days before the class starts, the welcome 3 days before. Each job is off until Admin switches it on." },
      { kind: "manual", text: "Preview who is due and Send what is due now, on Class Emails." },
    ],
    steps: [
      { title: "Pick the classes", detail: "Classes that are not cancelled and not the app-review demo course, in the job's window: the confirmation from its day until the day before the class starts, the welcome from its day until the class ends." },
      { title: "Pick the students", detail: "Enrolled, active students whose PEI-Student Contract for the class has been released (sent) or signed. Teachers and the To and CC addresses are never in Bcc, and a student already emailed is skipped." },
      { title: "Claim, then send", detail: "Each student is first claimed in the class email log (one row per job, class and student), so two servers during a deploy cannot send twice. One message per class: To and CC from the template, students in Bcc, 50 at a time." },
      { title: "Record the result", detail: "A sent message is marked sent. A failed one releases its claims and records the error, so the next check tries again; a claim left sending for an hour is released." },
      { title: "Students who join later", detail: "A student enrolled, or whose contract is released, after the email went out gets it on a later run, in a message that Bccs only the newcomers." },
    ],
    emails: [
      { name: "Class confirmation", template: "class_confirmation", when: "7 days before the class starts (Days before class on Class Emails)", to: `One message per class: To and CC as set on the template (${TEMPLATES}); the students in Bcc.` },
      { name: "Welcome to TIA PEI LMS", template: "class_welcome", when: "3 days before the class starts (Days before class on Class Emails)", to: `One message per class: To and CC as set on the template (${TEMPLATES}); the students in Bcc.` },
    ],
    sources: ["src/lib/class-emails.ts", "src/instrumentation.ts", "src/app/admin/company/class-emails/page.tsx"],
    statusJobs: ["confirmation", "welcome"],
    manage: [
      { label: "Class Emails", href: "/admin/company/class-emails" },
      { label: "Email Templates", href: "/admin/company/email-templates" },
    ],
  },
  {
    // src/lib/certificates.ts, src/lib/class-emails.ts (runCertificateJob), src/lib/certificate-pdf.ts,
    // src/app/admin/classes/[id]/page.tsx, src/app/lms/page.tsx, src/app/lms/certificates/page.tsx
    id: "certificates",
    category: "training",
    title: "Module Certificates and Certificate Email",
    description: "Certificates are issued as each module is earned, and each module certificate is emailed to the student as a PDF.",
    triggers: [
      { kind: "schedule", text: "The certificate email job sends from 18:30 SGT (checked every 5 minutes); off until Admin switches it on." },
      { kind: "event", text: "A student opens the LMS home or My Certificates: what they have earned is issued." },
      { kind: "manual", text: "Admin marks a class completed, or the teacher issues certificates on the class page." },
    ],
    steps: [
      { title: "Earned module by module", detail: "A module certificate is issued once the module's sessions are over and the student is Competent in every exam of that module. The final certificate follows once every module certificate is held and the student is Competent in the whole-course exams." },
      { title: "Class marked completed", detail: "Marking a class completed issues the class's certificates to its enrolled and completed students; existing certificates are kept." },
      { title: "Pick who is due an email", detail: "Each run looks at classes that have started, and only students whose contract for the class is signed. It issues what they have earned, then finds module certificates whose module is over, the student Competent, and not yet emailed." },
      { title: "Print and send", detail: "The certificate is printed to PDF by headless Chromium from its certificate view and emailed to the student, one email per student per module. The final certificate is not emailed by this job." },
      { title: "Never twice", detail: "Each email is claimed first in the class email log (per student and module); a failed send releases the claim and records the error for the next run." },
    ],
    emails: [
      { name: "Module congratulations and certificate", template: "module_certificate", when: "From 18:30 SGT, after the module is over and the student is Competent", to: `The student, with the certificate PDF; CC as set on the template (${TEMPLATES}).` },
    ],
    sources: ["src/lib/certificates.ts", "src/lib/class-emails.ts", "src/lib/certificate-pdf.ts", "src/app/admin/classes/[id]/page.tsx", "src/app/lms/page.tsx", "src/app/lms/certificates/page.tsx"],
    statusJobs: ["certificate"],
    manage: [
      { label: "Class Emails", href: "/admin/company/class-emails" },
      { label: "Classes", href: "/admin/classes" },
    ],
  },
  {
    // src/lib/attendance.ts, src/app/lms/checkin/[classId]/[sig]/page.tsx
    id: "e-attendance",
    category: "training",
    title: "E-Attendance Check-in",
    description: "Students check in to each session with the class QR code and a signature; the mark is set by the clock.",
    triggers: [{ kind: "event", text: "A student or teacher scans the class's check-in QR code." }],
    steps: [
      { title: "One link per class", detail: "Each class has one permanent signed check-in link, shown as a QR code by the teacher." },
      { title: "Open window", detail: "Check-in opens 30 minutes before a session starts and closes when it ends (Singapore time)." },
      { title: "Present or late", detail: "A student who checks in more than 15 minutes after the start is marked late, otherwise present. A check-in overwrites only an absent or excused mark." },
      { title: "Signature", detail: "The signature must contain ink; who signed and who captured it are stored. A teacher on the same QR signs as trainer." },
      { title: "Teacher's view", detail: "The teacher's attendance page refreshes every 20 seconds until the form is edited. A student with no mark counts as absent on the attendance sheet." },
    ],
    emails: [],
    sources: ["src/lib/attendance.ts", "src/app/lms/checkin/[classId]/[sig]/page.tsx"],
    manage: [{ label: "E-Attendance", href: "/lms/attendance" }],
  },

  // ── Marketing ─────────────────────────────────────────────────────────────
  {
    // src/app/api/contact/route.ts, src/lib/email.ts (sendLeadEmail), src/lib/site-settings.ts (getLeadEmailConfig)
    id: "lead-capture",
    category: "marketing",
    title: "Website Lead Capture",
    description: "Every enquiry form on the website is saved as a scored lead and emailed to the team.",
    triggers: [{ kind: "event", text: "A visitor sends a website enquiry form (each form posts its own source)." }],
    steps: [
      { title: "Check the request", detail: "At most 8 enquiries per 10 minutes from one address, a Turnstile captcha, and the spam blocklist. A blocked email is answered as if it worked, and nothing is saved or sent." },
      { title: "Score and save", detail: "The enquiry gets a lead score and is saved as a lead with the form's source." },
      { title: "Notify", detail: "The lead notification email goes out, with the source's friendly label, replying to the sender. A failed email never loses the lead." },
    ],
    emails: [
      { name: "Lead notification", when: "As soon as the lead is saved", to: "To and CC as set in Site Settings → Lead Email; replies go to the sender." },
    ],
    sources: ["src/app/api/contact/route.ts", "src/lib/email.ts", "src/lib/site-settings.ts"],
    manage: [
      { label: "Leads", href: "/admin/leads" },
      { label: "Lead Email", href: "/admin/settings/lead-email" },
    ],
  },
  {
    // src/lib/blog-pipeline.ts, src/app/admin/marketing/blog/page.tsx, src/app/api/cron/blog-publish-due/route.ts
    id: "blog-pipeline",
    category: "marketing",
    title: "Blog Review Pipeline",
    description: "A course topic becomes a drafted article, is reviewed, and is published in the next Tuesday or Friday slot.",
    triggers: [
      { kind: "manual", text: "Write now on a queued topic; Approve or Request changes on a post." },
      { kind: "event", text: "Due posts are published when the Blog Pipeline page opens, or when an external scheduler calls POST /api/cron/blog-publish-due (Bearer SYNC_API_TOKEN). The app itself runs no timer for this." },
    ],
    steps: [
      { title: "Topic queue", detail: "Staff queue a course with a brief and links." },
      { title: "Draft", detail: "Write now drafts the article with the Claude Agent SDK and puts it in Pending Review." },
      { title: "Review", detail: "The reviewers are emailed. Approve books the next free Tuesday or Friday 09:00 SGT slot (or publishes now); Request changes redrafts with the feedback." },
      { title: "Publish", detail: "Posts whose slot has arrived are switched to published." },
    ],
    emails: [{ name: "Post waiting for review", when: "When a draft enters Pending Review", to: "Each reviewer in the reviewers list on the Blog Pipeline page (setting blog_pipeline_reviewers)." }],
    sources: ["src/lib/blog-pipeline.ts", "src/app/admin/marketing/blog/page.tsx", "src/app/api/cron/blog-publish-due/route.ts"],
    manage: [{ label: "Blog Pipeline", href: "/admin/marketing/blog" }],
  },
  {
    // src/lib/blog-jobs/weekly-blog.ts, src/lib/scheduler.ts, src/app/admin/settings/blog-schedule/actions.ts,
    // src/app/api/cron/weekly-blog/route.ts, src/instrumentation.ts
    id: "youtube-blog",
    category: "marketing",
    title: "YouTube Video to Blog Post",
    description: "The latest video from the configured YouTube channel is turned into a blog post.",
    triggers: [
      { kind: "manual", text: "Run now on Site Settings → Blog Schedule, or POST /api/cron/weekly-blog (Bearer SYNC_API_TOKEN)." },
      { kind: "schedule", text: "The server does not start this schedule at boot. Saving the Blog Schedule settings arms its cron in that server process until the next restart or deploy." },
    ],
    steps: [
      { title: "Pick the video", detail: "The newest video from the configured channel that has not been written up; if every recent video is covered, the run is skipped." },
      { title: "Write", detail: "A topic picker and a writer (Claude Agent SDK) turn the transcript into an article; a refusal skips the run." },
      { title: "Publish or draft", detail: "With auto-approve on (the default) the post is published; otherwise it is saved as a draft for review." },
      { title: "Record the run", detail: "Every run is recorded with its trigger, status and post." },
    ],
    emails: [],
    sources: ["src/lib/blog-jobs/weekly-blog.ts", "src/lib/scheduler.ts", "src/app/admin/settings/blog-schedule/actions.ts", "src/app/api/cron/weekly-blog/route.ts"],
    manage: [{ label: "Blog Schedule", href: "/admin/settings/blog-schedule" }],
  },
  {
    // src/lib/newsletter.ts, src/app/admin/marketing/newsletter/[id]/page.tsx, src/app/api/newsletter/unsubscribe/route.ts
    id: "newsletter",
    category: "marketing",
    title: "Newsletter Campaigns",
    description: "A campaign is sent to the subscriber list in small batches, each email with its own unsubscribe link.",
    triggers: [{ kind: "manual", text: "Send the next batch on the campaign's page." }],
    steps: [
      { title: "Subscribers", detail: "Addresses are added from pasted lines (email, or name and email); invalid lines are reported." },
      { title: "Send a batch", detail: "Each send mails the next 40 subscribers, one email each, to stay within Gmail's daily limit." },
      { title: "Never twice", detail: "Each recipient is recorded before moving on, so a batch can be re-run safely. A credentials error stops the batch and records nothing, so everyone is still waiting once Gmail is fixed." },
      { title: "Unsubscribe", detail: "Every email carries a personal unsubscribe link." },
    ],
    emails: [{ name: "Newsletter campaign", template: "newsletter_footer", when: "Each time staff send a batch", to: "Each subscribed address on the newsletter list, one email each." }],
    sources: ["src/lib/newsletter.ts", "src/app/admin/marketing/newsletter/[id]/page.tsx", "src/app/api/newsletter/unsubscribe/route.ts"],
    manage: [{ label: "Newsletter", href: "/admin/marketing/newsletter" }],
  },
];

export function categoryOf(id: string | undefined): WorkflowCategory | undefined {
  return WORKFLOW_CATEGORIES.find((c) => c.id === id);
}

export function workflowOf(id: string | undefined): AgenticWorkflow | undefined {
  return AGENTIC_WORKFLOWS.find((w) => w.id === id);
}

export function workflowsIn(category: WorkflowCategoryId): AgenticWorkflow[] {
  return AGENTIC_WORKFLOWS.filter((w) => w.category === category);
}

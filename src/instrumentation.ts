/**
 * Next.js boots this once per server process (it must live in src/ because
 * the app uses a src/ folder).
 *
 * Scheduled/background triggers are intentionally disabled for this project.
 * Blog generation and sync jobs must be started manually from authenticated
 * admin flows or explicit API calls only. The first exception is the class emails
 * (owner, 13 Dec 2026: confirmation, LMS welcome, module certificates), whose
 * clock starts here; each job stays off until Admin switches it on in Company
 * Settings → Class Emails (src/lib/class-emails.ts). The second is the QuickBooks
 * invoice clock (owner, 18 Dec 2026): hourly, and only while a QuickBooks company is
 * connected, it emails the instalment invoices now due and reads payments
 * (src/lib/quickbooks-invoices.ts). The third is the YouTube-to-blog cron, re-armed
 * only while Admin has it switched on in Site Settings → Blog Schedule (owner,
 * 18 Dec 2026); the DB sync cron stays off at boot.
 *
 * Production has no migrate step on deploy, so the idempotent LMS schema
 * provisioning runs here: a new build never serves code ahead of its tables.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  // Each step runs on its own: one failing must not stop the ones after it.
  const step = async (name: string, run: () => Promise<string | void>) => {
    try {
      const note = await run();
      console.log(`[boot] ${name} ready${note ? `: ${note}` : ""}`);
    } catch (err) {
      console.error(`[boot] ${name} failed:`, err instanceof Error ? err.message : err);
    }
  };
  await step("LMS tables", async () => {
    await (await import("@/lib/ensure-lms-tables")).ensureLmsTables();
  });
  await step("staff tables", async () => {
    await (await import("@/lib/ensure-staff-tables")).ensureStaffTables();
  });
  await step("course content", async () => (await (await import("@/lib/course-content")).ensureCourseContent()).join("; "));
  await step("class email clock", async () => (await import("@/lib/class-emails")).startClassEmailClock());
  await step("QuickBooks invoice clock", async () => (await import("@/lib/quickbooks-invoices")).startInvoiceClock());
  await step("weekly blog schedule", async () => (await import("@/lib/scheduler")).armWeeklyBlogAtBoot());
}

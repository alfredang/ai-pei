/**
 * Next.js boots this once per server process (it must live in src/ because
 * the app uses a src/ folder).
 *
 * Scheduled/background triggers are intentionally disabled for this project.
 * Blog generation and sync jobs must be started manually from authenticated
 * admin flows or explicit API calls only.
 *
 * Production has no migrate step on deploy, so the idempotent LMS schema
 * provisioning runs here: a new build never serves code ahead of its tables.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  try {
    const { ensureLmsTables } = await import("@/lib/ensure-lms-tables");
    await ensureLmsTables();
    console.log("[boot] LMS tables ready");
    const { ensureStaffTables } = await import("@/lib/ensure-staff-tables");
    await ensureStaffTables();
    console.log("[boot] staff tables ready");
    const { ensureCourseContent } = await import("@/lib/course-content");
    const added = await ensureCourseContent();
    console.log(`[boot] course content ready${added.length ? `: ${added.join("; ")}` : ""}`);
  } catch (err) {
    console.error("[boot] ensureLmsTables failed:", err instanceof Error ? err.message : err);
  }
}

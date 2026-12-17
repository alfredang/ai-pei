import Link from "next/link";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { affiliateReferrals, classes, courses, invoices, studentContracts, users } from "@/db/schema";
import { requireStaff } from "@/lib/admin-role";
import { ID_TYPES, enrolStudent } from "@/lib/enrolment";
import { dateRange } from "@/lib/lms";
import { requestOrigin } from "@/lib/request-origin";
import { syncClassCalendar } from "@/lib/google-calendar";
import { SavedToast } from "@/app/admin/_components/SavedToast";
import { ContractStatusText } from "./ContractStatusText";
import { ProcessSteps } from "@/components/portal/ProcessSteps";
import { ensureAffiliateTables } from "@/lib/ensure-affiliate-tables";

export const dynamic = "force-dynamic";
export const metadata = { title: "Enrolments" };

const ERRORS: Record<string, string> = {
  email: "Enter a valid email address.",
  name: "Enter the student's full name as in their NRIC, FIN or passport.",
  class: "Choose the class to enrol the student in.",
};

const ID_LABELS: Record<string, string> = { nric: "NRIC", fin: "FIN", passport: "Passport" };

/** Enrol a student in a class and manage their PEI-Student Contracts. */
export default async function EnrolmentsPage({ searchParams }: { searchParams: Promise<{ err?: string; class?: string; application?: string }> }) {
  await requireStaff(["admin", "principal"]);
  const sp = await searchParams;
  // "Enrol and draft contract" on a website application pre-fills the form.
  const applicationId = Number(sp.application);
  const application = Number.isInteger(applicationId) && applicationId > 0
    ? await ensureAffiliateTables().then(() =>
        db.select().from(affiliateReferrals).where(eq(affiliateReferrals.id, applicationId)).limit(1).then((r) => r[0] ?? null),
      )
    : null;
  const [open, contracts] = await Promise.all([
    db
      .select({ id: classes.id, runCode: classes.runCode, title: classes.title, startDate: classes.startDate, endDate: classes.endDate, courseTitle: courses.title })
      .from(classes)
      .innerJoin(courses, eq(courses.id, classes.courseId))
      .where(inArray(classes.status, ["scheduled", "confirmed", "ongoing"]))
      .orderBy(desc(classes.startDate)),
    db
      .select({ c: studentContracts, runCode: classes.runCode, courseTitle: courses.title, name: users.name, email: users.email })
      .from(studentContracts)
      .innerJoin(classes, eq(classes.id, studentContracts.classId))
      .innerJoin(courses, eq(courses.id, classes.courseId))
      .innerJoin(users, eq(users.id, studentContracts.userId))
      .orderBy(desc(studentContracts.createdAt)),
  ]);

  const [[{ applications }], [{ unpaid }]] = await Promise.all([
    db.select({ applications: sql<number>`count(*)::int` }).from(affiliateReferrals).where(eq(affiliateReferrals.status, "new")),
    db.select({ unpaid: sql<number>`count(*)::int` }).from(invoices).where(eq(invoices.status, "unpaid")),
  ]);
  const count = (status: string) => contracts.filter((x) => x.c.status === status).length;
  const NEXT: Record<string, string> = {
    draft: "Check the Schedules, then release",
    sent: "Waiting for the student to sign",
    signed: "QuickBooks invoices the fees",
    void: "",
  };

  async function enrol(formData: FormData) {
    "use server";
    const staff = await requireStaff(["admin", "principal"]);
    const text = (k: string, max: number) => String(formData.get(k) ?? "").trim().slice(0, max) || null;
    const email = String(formData.get("email") ?? "").trim().toLowerCase();
    const classId = Number(formData.get("classId"));
    if (!Number.isInteger(classId) || classId <= 0) redirect("/admin/enrolments?err=class");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) redirect(`/admin/enrolments?err=email&class=${classId}`);
    const origin = await requestOrigin();
    const result = await enrolStudent(
      {
        classId,
        email,
        name: text("name", 255) ?? "",
        phone: text("phone", 50),
        idType: text("idType", 16),
        idNumber: text("idNumber", 32),
        nationality: text("nationality", 64),
      },
      Number(staff.id) || null,
      origin,
    );
    if (!result.ok) redirect(`/admin/enrolments?err=${result.reason}&class=${classId}`);
    // The new student becomes a guest of the class's calendar events.
    after(async () => {
      await syncClassCalendar(classId, origin);
    });
    revalidatePath("/admin/enrolments");
    redirect(`/admin/enrolments/${result.contractId}?saved=1${result.emailed ? "" : "&note=welcome-email"}`);
  }

  return (
    <div className="grid gap-5">
      <SavedToast />
      <div>
        <h1 className="page-title">Enrolments</h1>
        <p className="mt-1 text-sm text-(--color-muted) max-w-3xl">
          Enrol a student in a class. This creates their LMS account, their place in the class and a draft PEI-Student Contract (Standard Contract version 4.1 with the Form 12 Advisory Note),
          filled in from the class and its course proposal. Check the contract, then release it to the student to sign online.
        </p>
      </div>
      {sp.err && ERRORS[sp.err] && <p role="alert" className="text-red-300">{ERRORS[sp.err]}</p>}

      <section className="glass p-5" aria-labelledby="enrol-process">
        <h2 id="enrol-process" className="font-display text-lg font-semibold mb-4">The enrolment process</h2>
        <ProcessSteps
          label="Enrolment process"
          steps={[
            { title: "Application", text: "A student applies on the website; check the entry requirements.", badge: `${applications} new`, href: "/admin/affiliates/referrals", action: "Applications" },
            { title: "Class", text: "Create the class (Course Run ID) and generate its timetable.", badge: `${open.length} open`, href: "/admin/classes", action: "Classes" },
            { title: "Enrol", text: "Use the form below: it creates the account, the class place and a draft contract.", badge: `${count("draft")} draft` },
            { title: "Release", text: "Check Schedules A to D, then release. The student is emailed the link.", badge: `${count("sent")} to sign` },
            { title: "Signed", text: "The student acknowledges Form 12 and signs online; the contract is then frozen.", badge: `${count("signed")} signed` },
            { title: "Fees", text: "QuickBooks invoices each Schedule B instalment once the contract is signed. Collect no more than two months of fees at a time unless the fees are insured.", badge: `${unpaid} unpaid`, href: "/admin/company/quickbooks", action: "QuickBooks" },
            { title: "Class starts", text: "Students check in by QR, and the sessions are on the calendar.", href: "/admin/classes", action: "Classes" },
          ]}
        />
      </section>

      <div className="grid gap-5 2xl:grid-cols-[26rem_1fr] items-start">
        <form action={enrol} className="glass p-5 grid gap-3">
          <h2 className="font-display text-lg font-semibold">Enrol a student</h2>
          {application && (
            <div className="rounded-lg border border-(--color-border) p-3 text-sm">
              <p className="font-semibold">From application #{application.id}: {application.name}</p>
              <p className="text-(--color-muted)">{application.program} · {application.preferredStart}</p>
              <p className="mt-1 text-(--color-muted)">
                Check the entry requirements first: born {application.dateOfBirth ?? "not given"}
                {application.highestQualification ? ` · ${application.highestQualification}` : ""}
                {application.qualificationDetails ? ` (${application.qualificationDetails})` : ""}
                {application.workExperienceYears != null ? ` · ${application.workExperienceYears} years' working experience` : ""}.
              </p>
            </div>
          )}
          <div>
            <label htmlFor="e-class" className="admin-label">Class</label>
            <select id="e-class" name="classId" required defaultValue={sp.class ?? ""} className="admin-input">
              <option value="" disabled>Choose a class</option>
              {open.map((c) => (
                <option key={c.id} value={c.id}>{c.runCode} · {c.title ?? c.courseTitle}{c.startDate ? ` · ${dateRange(c.startDate, c.endDate)}` : ""}</option>
              ))}
            </select>
            {open.length === 0 && <p className="mt-1 text-sm text-(--color-muted)">No scheduled or ongoing class. <Link href="/admin/classes" className="underline">Create a class</Link> first.</p>}
          </div>
          <div>
            <label htmlFor="e-name" className="admin-label">Full name (as in NRIC, FIN or passport)</label>
            <input id="e-name" name="name" required minLength={2} defaultValue={application?.name ?? ""} className="admin-input" autoComplete="off" />
          </div>
          <div>
            <label htmlFor="e-email" className="admin-label">Email</label>
            <input id="e-email" name="email" type="email" required defaultValue={application?.email ?? ""} className="admin-input" autoComplete="off" />
          </div>
          <div>
            <label htmlFor="e-phone" className="admin-label">Mobile number</label>
            <input id="e-phone" name="phone" type="tel" defaultValue={application?.phone ?? ""} className="admin-input" autoComplete="off" />
          </div>
          <div className="grid grid-cols-[8rem_1fr] gap-3">
            <div>
              <label htmlFor="e-idtype" className="admin-label">ID type</label>
              <select id="e-idtype" name="idType" defaultValue={application?.idType ?? "passport"} className="admin-input">
                {ID_TYPES.map((t) => <option key={t} value={t}>{ID_LABELS[t]}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="e-idno" className="admin-label">ID number</label>
              <input id="e-idno" name="idNumber" defaultValue={application?.idNumber ?? ""} className="admin-input" autoComplete="off" />
            </div>
          </div>
          <div>
            <label htmlFor="e-nat" className="admin-label">Nationality</label>
            <input id="e-nat" name="nationality" defaultValue={application?.nationality ?? ""} className="admin-input" autoComplete="off" />
          </div>
          <button className="admin-btn">Enrol and draft contract</button>
          <p className="text-xs text-(--color-muted)">An existing account with the same email is reused. The student signs in at /studentlogin with an email code.</p>
        </form>

        <section className="glass rounded-xl overflow-x-auto">
          <div className="px-5 py-3 border-b border-(--color-border)">
            <h2 className="font-display text-lg font-semibold">Student contracts ({contracts.length})</h2>
          </div>
          <table className="admin-table">
            <thead><tr><th>Contract no.</th><th>Student</th><th>Course</th><th>Status</th><th>Next step</th><th>Signed</th><th className="text-right">Actions</th></tr></thead>
            <tbody>
              {contracts.map(({ c, runCode, courseTitle, name, email }) => (
                <tr key={c.id}>
                  <td className="font-mono">{c.contractNo}</td>
                  <td>
                    <div className="font-semibold max-w-[14rem] truncate">{name}</div>
                    <div className="text-xs text-(--color-muted) max-w-[14rem] truncate">{email}</div>
                  </td>
                  <td className="max-w-[18rem] truncate" title={courseTitle}><span className="font-mono">{runCode}</span> · {courseTitle}</td>
                  <td><ContractStatusText status={c.status} /></td>
                  <td className="text-sm text-(--color-muted)">{NEXT[c.status] ?? ""}</td>
                  <td>{c.signedAt ? c.signedAt.toLocaleDateString("en-SG", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Singapore" }) : ""}</td>
                  <td className="text-right">
                    <div className="inline-flex gap-2">
                      <Link href={`/admin/enrolments/${c.id}`} className="admin-btn-ghost">{c.status === "draft" ? "Edit" : "Open"}</Link>
                      <Link href={`/lms/contracts/${c.id}`} className="admin-btn-ghost">View contract</Link>
                    </div>
                  </td>
                </tr>
              ))}
              {contracts.length === 0 && <tr><td colSpan={7} className="text-center text-(--color-muted) py-6">No contracts yet. Enrol the first student to draft one.</td></tr>}
            </tbody>
          </table>
        </section>
      </div>
    </div>
  );
}

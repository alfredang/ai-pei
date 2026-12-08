import Link from "next/link";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { classes, courses, studentContracts, users } from "@/db/schema";
import { requireStaff } from "@/lib/admin-role";
import { ID_TYPES, enrolStudent } from "@/lib/enrolment";
import { dateRange } from "@/lib/lms";
import { requestOrigin } from "@/lib/request-origin";
import { syncClassCalendar } from "@/lib/google-calendar";
import { SavedToast } from "@/app/admin/_components/SavedToast";
import { ContractStatusText } from "./ContractStatusText";

export const dynamic = "force-dynamic";
export const metadata = { title: "Enrolments" };

const ERRORS: Record<string, string> = {
  email: "Enter a valid email address.",
  name: "Enter the student's full name as in their NRIC, FIN or passport.",
  class: "Choose the class to enrol the student in.",
};

const ID_LABELS: Record<string, string> = { nric: "NRIC", fin: "FIN", passport: "Passport" };

/** Enrol a student in a class and manage their PEI-Student Contracts. */
export default async function EnrolmentsPage({ searchParams }: { searchParams: Promise<{ err?: string; class?: string }> }) {
  await requireStaff(["admin", "principal"]);
  const sp = await searchParams;
  const [open, contracts] = await Promise.all([
    db
      .select({ id: classes.id, runCode: classes.runCode, title: classes.title, startDate: classes.startDate, endDate: classes.endDate, courseTitle: courses.title })
      .from(classes)
      .innerJoin(courses, eq(courses.id, classes.courseId))
      .where(inArray(classes.status, ["scheduled", "ongoing"]))
      .orderBy(desc(classes.startDate)),
    db
      .select({ c: studentContracts, runCode: classes.runCode, courseTitle: courses.title, name: users.name, email: users.email })
      .from(studentContracts)
      .innerJoin(classes, eq(classes.id, studentContracts.classId))
      .innerJoin(courses, eq(courses.id, classes.courseId))
      .innerJoin(users, eq(users.id, studentContracts.userId))
      .orderBy(desc(studentContracts.createdAt)),
  ]);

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
        <h1 className="text-3xl font-bold">Enrolments</h1>
        <p className="mt-1 text-sm text-(--color-muted) max-w-3xl">
          Enrol a student in a class. This creates their LMS account, their place in the class and a draft PEI-Student Contract (Standard Contract version 4.0 with the Form 12 Advisory Note),
          filled in from the class and its course proposal. Check the contract, then release it to the student to sign online.
        </p>
      </div>
      {sp.err && ERRORS[sp.err] && <p role="alert" className="text-red-300">{ERRORS[sp.err]}</p>}

      <div className="grid gap-5 2xl:grid-cols-[26rem_1fr] items-start">
        <form action={enrol} className="glass p-5 grid gap-3">
          <h2 className="font-display text-lg font-semibold">Enrol a student</h2>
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
            <input id="e-name" name="name" required minLength={2} className="admin-input" autoComplete="off" />
          </div>
          <div>
            <label htmlFor="e-email" className="admin-label">Email</label>
            <input id="e-email" name="email" type="email" required className="admin-input" autoComplete="off" />
          </div>
          <div>
            <label htmlFor="e-phone" className="admin-label">Mobile number</label>
            <input id="e-phone" name="phone" type="tel" className="admin-input" autoComplete="off" />
          </div>
          <div className="grid grid-cols-[8rem_1fr] gap-3">
            <div>
              <label htmlFor="e-idtype" className="admin-label">ID type</label>
              <select id="e-idtype" name="idType" defaultValue="passport" className="admin-input">
                {ID_TYPES.map((t) => <option key={t} value={t}>{ID_LABELS[t]}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="e-idno" className="admin-label">ID number</label>
              <input id="e-idno" name="idNumber" className="admin-input" autoComplete="off" />
            </div>
          </div>
          <div>
            <label htmlFor="e-nat" className="admin-label">Nationality</label>
            <input id="e-nat" name="nationality" className="admin-input" autoComplete="off" />
          </div>
          <button className="admin-btn">Enrol and draft contract</button>
          <p className="text-xs text-(--color-muted)">An existing account with the same email is reused. The student signs in at /learnerlogin with an email code.</p>
        </form>

        <section className="glass rounded-xl overflow-x-auto">
          <div className="px-5 py-3 border-b border-(--color-border)">
            <h2 className="font-display text-lg font-semibold">Student contracts ({contracts.length})</h2>
          </div>
          <table className="admin-table">
            <thead><tr><th>Contract no.</th><th>Student</th><th>Course</th><th>Status</th><th>Signed</th><th className="text-right">Actions</th></tr></thead>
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
                  <td>{c.signedAt ? c.signedAt.toLocaleDateString("en-SG", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Singapore" }) : ""}</td>
                  <td className="text-right">
                    <div className="inline-flex gap-2">
                      <Link href={`/admin/enrolments/${c.id}`} className="admin-btn-ghost">{c.status === "draft" ? "Edit" : "Open"}</Link>
                      <Link href={`/lms/contracts/${c.id}`} className="admin-btn-ghost">View contract</Link>
                    </div>
                  </td>
                </tr>
              ))}
              {contracts.length === 0 && <tr><td colSpan={6} className="text-center text-(--color-muted) py-6">No contracts yet. Enrol the first student to draft one.</td></tr>}
            </tbody>
          </table>
        </section>
      </div>
    </div>
  );
}

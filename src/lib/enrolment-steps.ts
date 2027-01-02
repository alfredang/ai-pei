/**
 * Where a student, or the whole intake, stands in enrolment: enrolled →
 * contract signed → fees paid → class started. Read by the student's LMS home
 * and the admin Enrolments page.
 */
import { and, desc, eq, ne } from "drizzle-orm";
import { db } from "@/db";
import { classes, courses, invoices, studentContracts } from "@/db/schema";
import { formatDate, todaySgt } from "@/lib/lms";
import type { ProcessStep } from "@/components/portal/ProcessSteps";

/** The student's own steps for their latest enrolment, or null when there is nothing left to do. */
export async function studentEnrolmentSteps(userId: number): Promise<{ course: string; steps: ProcessStep[] } | null> {
  const [row] = await db
    .select({ c: studentContracts, cls: classes, courseTitle: courses.title })
    .from(studentContracts)
    .innerJoin(classes, eq(classes.id, studentContracts.classId))
    .innerJoin(courses, eq(courses.id, classes.courseId))
    .where(and(eq(studentContracts.userId, userId), ne(studentContracts.status, "void")))
    .orderBy(desc(studentContracts.createdAt))
    .limit(1);
  if (!row) return null;
  const bills = await db
    .select({ status: invoices.status })
    .from(invoices)
    .where(and(eq(invoices.userId, userId), eq(invoices.classId, row.cls.id)));

  const signed = row.c.status === "signed";
  const released = row.c.status === "sent";
  const unpaid = bills.some((b) => b.status === "unpaid");
  const paid = bills.length > 0 && !unpaid;
  const started = row.cls.status === "ongoing" || row.cls.status === "completed" || (!!row.cls.startDate && row.cls.startDate <= todaySgt());
  if (signed && paid && started) return null;

  const steps: ProcessStep[] = [
    { title: "Enrolled", text: `Your place in class ${row.cls.runCode} is confirmed.`, state: "done" },
    signed
      ? { title: "Contract signed", text: "You can read or print your signed contract at any time.", state: "done", href: `/lms/contracts/${row.c.id}`, action: "View contract" }
      : released
        ? { title: "Read and sign your contract", text: "Read the Advisory Note (Form 12) and the PEI-Student Contract, then sign online.", state: "current", href: `/lms/contracts/${row.c.id}`, action: "Read and sign" }
        : { title: "Contract", text: "We are preparing your contract. You will get an email when it is ready to sign.", state: "current" },
    paid
      ? { title: "Fees paid", text: "Thank you. Your receipts are under Receipts.", state: "done", href: "/lms/receipts", action: "View receipts" }
      : unpaid
        ? { title: "Pay your course fees", text: "An invoice is waiting for payment.", state: signed ? "current" : "todo", href: "/lms/billing", action: "View invoice" }
        : { title: "Course fees", text: "We will send your invoice. Fees are paid in the instalments set out in your contract.", state: "todo" },
    started
      ? { title: "Class started", text: "Your timetable, live class link and class group are on the class page.", state: "done", href: `/lms/classes/${row.cls.id}`, action: "Open class" }
      : {
          title: "Start your class",
          text: row.cls.startDate ? `Your class starts on ${formatDate(row.cls.startDate)}, live online.` : "We will confirm your start date.",
          state: "todo",
          href: `/lms/classes/${row.cls.id}`,
          action: "Open class",
        },
  ];
  return { course: row.courseTitle, steps };
}

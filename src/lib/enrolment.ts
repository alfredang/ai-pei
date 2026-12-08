/**
 * Student enrolment by an admin: the account, the class place and the draft
 * PEI-Student Contract in one step, plus the emails that go with it. Emails
 * never block enrolment: a send that fails is reported, not thrown.
 */
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { classMembers, studentContracts, users } from "@/db/schema";
import { ensureContract, loadContract } from "@/lib/contracts";
import { sendSystemEmail } from "@/lib/email";
import { renderEmailTemplate } from "@/lib/email-templates";
import { formatDate } from "@/lib/lms";
import { legacyRoleFor, normaliseRoles } from "@/lib/roles";

export const ID_TYPES = ["nric", "fin", "passport"] as const;

export type EnrolInput = {
  classId: number;
  email: string;
  name: string;
  phone: string | null;
  idType: string | null;
  idNumber: string | null;
  nationality: string | null;
};

async function trySend(to: string, key: string, vars: Record<string, string>): Promise<boolean> {
  try {
    const { subject, html } = await renderEmailTemplate(key, vars);
    await sendSystemEmail({ to, subject, html });
    return true;
  } catch (err) {
    console.error(`[email] ${key} to student failed:`, err instanceof Error ? err.message : err);
    return false;
  }
}

/** Enrol a student in a class and open their draft contract. */
export async function enrolStudent(input: EnrolInput, createdById: number | null, origin: string) {
  let [u] = await db.select().from(users).where(eq(users.email, input.email)).limit(1);
  if (!u) {
    if (input.name.length < 2) return { ok: false as const, reason: "name" };
    const passwordHash = await bcrypt.hash(crypto.randomBytes(32).toString("hex"), 10);
    [u] = await db
      .insert(users)
      .values({ email: input.email, name: input.name, passwordHash, roles: ["student"], role: legacyRoleFor(["student"]) })
      .returning();
  }
  const roles = normaliseRoles([...normaliseRoles(u.roles), "student"]);
  const idType = input.idNumber && (ID_TYPES as readonly string[]).includes(input.idType ?? "") ? input.idType : u.idType;
  await db
    .update(users)
    .set({
      roles,
      role: legacyRoleFor(roles),
      phone: input.phone ?? u.phone,
      idType,
      idNumber: input.idNumber ?? u.idNumber,
      nationality: input.nationality ?? u.nationality,
    })
    .where(eq(users.id, u.id));
  await db
    .insert(classMembers)
    .values({ classId: input.classId, userId: u.id, role: "student", status: "enrolled" })
    .onConflictDoUpdate({ target: [classMembers.classId, classMembers.userId, classMembers.role], set: { status: "enrolled" } });

  const contract = await ensureContract(input.classId, u.id, createdById);
  if (!contract) return { ok: false as const, reason: "class" };
  const row = await loadContract(contract.id);
  const emailed = row
    ? await trySend(u.email, "class_enrolment", {
        NAME: u.name,
        COURSE: row.course.title,
        CLASS: row.cls.runCode,
        START_DATE: row.cls.startDate ? formatDate(row.cls.startDate) : "to be confirmed",
        LMS_URL: `${origin}/studentlogin`,
      })
    : false;
  return { ok: true as const, contractId: contract.id, emailed };
}

/** Release a contract to the student (they can then read and sign it) and email them the link. */
export async function releaseContract(contractId: number, origin: string): Promise<{ ok: boolean; emailed: boolean }> {
  const row = await loadContract(contractId);
  if (!row || row.contract.status === "void") return { ok: false, emailed: false };
  if (row.contract.status === "draft") {
    await db.update(studentContracts).set({ status: "sent", sentAt: new Date(), updatedAt: new Date() }).where(eq(studentContracts.id, contractId));
  }
  const emailed = await trySend(row.student.email, "student_contract", {
    NAME: row.student.name,
    COURSE: row.course.title,
    CLASS: row.cls.runCode,
    CONTRACT_NO: row.contract.contractNo,
    CONTRACT_URL: `${origin}/lms/contracts/${contractId}`,
  });
  return { ok: true, emailed };
}

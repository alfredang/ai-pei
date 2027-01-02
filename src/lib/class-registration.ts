import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { classes, classMembers, users } from "@/db/schema";
import { legacyRoleFor, normaliseRoles, type Role } from "@/lib/roles";

export type RegistrationPayload = {
  name: string;
  phone: string | null;
  runCode: string;
  role: "student" | "teacher";
};

export function normaliseRunCode(v: unknown): string {
  return String(v ?? "").trim().toUpperCase().replace(/\s+/g, "");
}

/** The class a Course Run ID opens for registration, or a reason it cannot. */
export async function findOpenClass(runCode: string) {
  if (!runCode) return { ok: false as const, reason: "Enter the Course Run ID from your course administrator." };
  const [cls] = await db.select().from(classes).where(eq(classes.runCode, runCode)).limit(1);
  if (!cls) {
    return { ok: false as const, reason: `We could not find Course Run ID ${runCode}. Check it with your course administrator.` };
  }
  if (cls.status === "completed" || cls.status === "cancelled") {
    return { ok: false as const, reason: `Class ${runCode} is ${cls.status} and no longer takes registrations.` };
  }
  return { ok: true as const, cls };
}

/**
 * Apply a confirmed registration (email ownership already proved by a code).
 * Students are enrolled at once and get the student role. Teachers join as
 * "pending" and only get the teacher role when an admin approves them.
 */
export async function applyRegistration(email: string, p: RegistrationPayload) {
  const found = await findOpenClass(p.runCode);
  if (!found.ok) return found;
  const cls = found.cls;

  let [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (!user) {
    const roles: Role[] = p.role === "student" ? ["student"] : [];
    const passwordHash = await bcrypt.hash(crypto.randomBytes(32).toString("hex"), 10);
    [user] = await db
      .insert(users)
      .values({ email, name: p.name, phone: p.phone, passwordHash, roles, role: legacyRoleFor(roles) })
      .returning();
  } else if (p.role === "student" && !normaliseRoles(user.roles).includes("student")) {
    const roles = normaliseRoles([...normaliseRoles(user.roles), "student"]);
    [user] = await db.update(users).set({ roles }).where(eq(users.id, user.id)).returning();
  }

  await db
    .insert(classMembers)
    .values({
      classId: cls.id,
      userId: user.id,
      role: p.role,
      status: p.role === "student" ? "enrolled" : "pending",
    })
    // A walk-in who registers properly gets a real place; any other earlier place is left as it is.
    .onConflictDoUpdate({
      target: [classMembers.classId, classMembers.userId, classMembers.role],
      set: { status: p.role === "student" ? "enrolled" : "pending" },
      setWhere: eq(classMembers.status, "walkin"),
    });
  // An earlier place in the class is kept as it is (an approved teacher stays approved).
  const [member] = await db
    .select({ status: classMembers.status })
    .from(classMembers)
    .where(and(eq(classMembers.classId, cls.id), eq(classMembers.userId, user.id), eq(classMembers.role, p.role)))
    .limit(1);

  return { ok: true as const, user, cls, memberStatus: member?.status ?? null };
}

import crypto from "node:crypto";
import { db } from "@/db";
import { users } from "@/db/schema";
import { and, asc, eq, ilike, or, sql } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/admin-role";
import { PORTAL_ROLES, ROLES, ROLE_LABELS, isStaff, legacyRoleFor, normaliseRoles, isRole, type Role } from "@/lib/roles";
import { SavedToast } from "@/app/admin/_components/SavedToast";

export const dynamic = "force-dynamic";

/** True when deleting the user would also delete student or class records (kept for five years). */
async function hasRecords(userId: number): Promise<boolean> {
  const result = await db.execute(sql`
    SELECT EXISTS (SELECT 1 FROM class_members WHERE user_id = ${userId})
        OR EXISTS (SELECT 1 FROM student_contracts WHERE user_id = ${userId})
        OR EXISTS (SELECT 1 FROM attendance WHERE user_id = ${userId})
        OR EXISTS (SELECT 1 FROM exam_submissions WHERE user_id = ${userId})
        OR EXISTS (SELECT 1 FROM invoices WHERE user_id = ${userId})
        OR EXISTS (SELECT 1 FROM certificates WHERE user_id = ${userId}) AS found`);
  return (result.rows[0] as { found?: boolean } | undefined)?.found === true;
}

const ERRORS: Record<string, string> = {
  invalid: "Enter an email, a name, and a password of at least 8 characters (or leave the password blank).",
  duplicate: "A user with that email already exists.",
  password: "Passwords need at least 8 characters.",
  self: "You cannot delete your own account.",
  records: "This person has class, contract, attendance, exam, fee or certificate records, which a PEI keeps for five years. Switch the account off (untick Active) instead of deleting it.",
  selfadmin: "You cannot remove your own Principal role or switch yourself off.",
  scope: "Staff accounts (Admin, Principal, Developer, Marketing) are managed by the Principal.",
};

/**
 * Who manages whom (owner's rule, 8 Dec 2026): the Principal manages every
 * account, staff included; an Admin manages students and teachers only, and
 * can neither open a staff account nor grant a staff role.
 */
function scopeOf(actorRoles: readonly Role[]): { all: boolean; grantable: readonly Role[] } {
  const all = actorRoles.includes("principal");
  return { all, grantable: all ? ROLES : PORTAL_ROLES };
}

/** The account an action is about, refused when it is outside the actor's scope. */
async function targetUser(id: number, all: boolean) {
  const [u] = await db.select({ id: users.id, roles: users.roles }).from(users).where(eq(users.id, id)).limit(1);
  if (!u) redirect("/admin/users?err=invalid");
  if (!all && isStaff(normaliseRoles(u.roles))) redirect("/admin/users?err=scope");
  return u;
}

const ROLE_HELP: Record<string, string> = {
  student: "Opens their enrolled classes in the LMS.",
  teacher: "Opens the classes they teach: attendance, announcements, exam grading.",
  developer: "Builds courses: lessons, materials and exams.",
  marketing: "Newsletter, blog, affiliates and leads.",
  principal: "Configuration and analytics of the LMS, governance, and the staff accounts.",
  admin: "Daily operation: classes, students and teachers, website and settings.",
};

function rolesFrom(formData: FormData) {
  return normaliseRoles(formData.getAll("roles").map(String).filter(isRole));
}

export default async function UsersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; role?: string; err?: string }>;
}) {
  const viewer = await requireStaff(["admin", "principal"]);
  const { all, grantable } = scopeOf(viewer.roles);
  const sp = await searchParams;
  const q = (sp.q ?? "").trim();
  const roleFilter = isRole(sp.role) && grantable.includes(sp.role) ? sp.role : "";

  const filters = [];
  if (q) filters.push(or(ilike(users.email, `%${q}%`), ilike(users.name, `%${q}%`)));
  if (roleFilter) filters.push(sql`${roleFilter} = ANY(${users.roles})`);
  // An Admin sees students and teachers only: staff accounts never reach the page.
  if (!all) filters.push(sql`NOT (${users.roles} && ARRAY['developer','marketing','admin','principal']::text[])`);
  const list = await db
    .select()
    .from(users)
    .where(filters.length ? and(...filters) : undefined)
    .orderBy(asc(users.name))
    .limit(300);
  const [{ total }] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(users)
    .where(all ? undefined : sql`NOT (${users.roles} && ARRAY['developer','marketing','admin','principal']::text[])`);

  async function createUser(formData: FormData) {
    "use server";
    const session = await requireStaff(["admin", "principal"]);
    const allowed = scopeOf(session.roles).grantable;
    const email = String(formData.get("email") ?? "").trim().toLowerCase();
    const name = String(formData.get("name") ?? "").trim().slice(0, 255);
    const password = String(formData.get("password") ?? "");
    const roles = rolesFrom(formData).filter((r) => allowed.includes(r));
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || name.length < 2 || (password && password.length < 8)) {
      redirect("/admin/users?err=invalid");
    }
    // No password: the person signs in with an email code until they set one.
    const passwordHash = await bcrypt.hash(password || crypto.randomBytes(32).toString("hex"), 12);
    let ok = true;
    try {
      await db.insert(users).values({ email, name, passwordHash, roles, role: legacyRoleFor(roles) });
    } catch {
      ok = false;
    }
    if (!ok) redirect("/admin/users?err=duplicate");
    revalidatePath("/admin/users");
    redirect("/admin/users?saved=1");
  }

  async function updateUser(formData: FormData) {
    "use server";
    const session = await requireStaff(["admin", "principal"]);
    const { all: full, grantable: allowed } = scopeOf(session.roles);
    const id = Number(formData.get("id"));
    const active = formData.get("active") === "on";
    if (!id) return;
    const before = normaliseRoles((await targetUser(id, full)).roles);
    // Roles outside the actor's scope are kept as they were, never taken from the form.
    const picked = rolesFrom(formData);
    const roles = ROLES.filter((r) => (allowed.includes(r) ? picked.includes(r) : before.includes(r)));
    if (String(id) === session.id && (!roles.includes("principal") || !active)) redirect("/admin/users?err=selfadmin");
    await db.update(users).set({ roles, role: legacyRoleFor(roles), active }).where(eq(users.id, id));
    revalidatePath("/admin/users");
    redirect("/admin/users?saved=1");
  }

  async function updateIdentity(formData: FormData) {
    "use server";
    const session = await requireStaff(["admin", "principal"]);
    const id = Number(formData.get("id"));
    if (!id) return;
    await targetUser(id, scopeOf(session.roles).all);
    const t = String(formData.get("idType") ?? "");
    const idType = ["nric", "fin", "passport"].includes(t) ? t : null;
    const idNumber = String(formData.get("idNumber") ?? "").trim().toUpperCase().slice(0, 32) || null;
    const nationality = String(formData.get("nationality") ?? "").trim().slice(0, 64) || null;
    await db.update(users).set({ idType: idNumber ? idType : null, idNumber, nationality }).where(eq(users.id, id));
    revalidatePath("/admin/users");
    redirect("/admin/users?saved=1");
  }

  async function resetPassword(formData: FormData) {
    "use server";
    const session = await requireStaff(["admin", "principal"]);
    const id = Number(formData.get("id"));
    const password = String(formData.get("password") ?? "");
    if (!id || password.length < 8) redirect("/admin/users?err=password");
    await targetUser(id, scopeOf(session.roles).all);
    const passwordHash = await bcrypt.hash(password, 12);
    await db.update(users).set({ passwordHash }).where(eq(users.id, id));
    revalidatePath("/admin/users");
    redirect("/admin/users?saved=1");
  }

  async function deleteUser(formData: FormData) {
    "use server";
    const session = await requireStaff(["admin", "principal"]);
    const id = Number(formData.get("id"));
    if (!id) redirect("/admin/users?err=invalid");
    if (String(id) === session.id) redirect("/admin/users?err=self");
    await targetUser(id, scopeOf(session.roles).all);
    if (await hasRecords(id)) redirect("/admin/users?err=records");
    await db.delete(users).where(eq(users.id, id));
    revalidatePath("/admin/users");
    redirect("/admin/users?saved=1");
  }

  return (
    <div className="grid gap-5">
      <SavedToast />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">Users</h1>
          <p className="mt-1 text-sm text-(--color-muted)">
            {total} accounts. A person can hold several roles; they switch between them with “View as”.
            {!all && " Students and teachers are managed here; staff accounts are managed by the Principal."}
          </p>
        </div>
        <form className="flex gap-2" role="search">
          <label htmlFor="q" className="sr-only">Search users</label>
          <input id="q" name="q" defaultValue={q} placeholder="Search name or email" className="admin-input w-64" />
          <label htmlFor="role" className="sr-only">Role</label>
          <select id="role" name="role" defaultValue={roleFilter} className="admin-input w-40">
            <option value="">All roles</option>
            {grantable.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
          </select>
          <button className="admin-btn-ghost">Filter</button>
        </form>
      </div>

      {sp.err && ERRORS[sp.err] && <p role="alert" className="text-red-300">{ERRORS[sp.err]}</p>}

      <details className="glass p-5">
        <summary className="cursor-pointer font-display text-lg font-semibold">Add a user</summary>
        <form action={createUser} className="mt-4 grid gap-4 md:grid-cols-3">
          <div>
            <label htmlFor="new-email" className="admin-label">Email</label>
            <input id="new-email" name="email" type="email" required className="admin-input" />
          </div>
          <div>
            <label htmlFor="new-name" className="admin-label">Name</label>
            <input id="new-name" name="name" required className="admin-input" />
          </div>
          <div>
            <label htmlFor="new-password" className="admin-label">Password (optional, min 8)</label>
            <input id="new-password" name="password" type="password" minLength={8} autoComplete="new-password" className="admin-input" />
          </div>
          <fieldset className="md:col-span-3">
            <legend className="admin-label">Roles</legend>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
              {grantable.map((r) => (
                <label key={r} className="flex items-start gap-2 p-2 rounded-lg border border-(--color-border) cursor-pointer hover:border-(--color-cyan)">
                  <input type="checkbox" name="roles" value={r} className="mt-1 w-4 h-4 accent-[#10B981]" />
                  <span>
                    <span className="font-semibold">{ROLE_LABELS[r]}</span>
                    <span className="block text-xs text-(--color-muted)">{ROLE_HELP[r]}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <div className="md:col-span-3 flex justify-end">
            <button className="admin-btn">Add user</button>
          </div>
        </form>
      </details>

      <div className="glass rounded-xl overflow-x-auto">
        <table className="admin-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Roles and access</th>
              <th>Email</th>
              <th>Last sign-in</th>
              <th className="text-right">Password / delete</th>
            </tr>
          </thead>
          <tbody>
            {list.map((u) => {
              const roles = normaliseRoles(u.roles);
              return (
                <tr key={u.id}>
                  <td className="max-w-[12rem] truncate">
                    <div className="font-semibold truncate">{u.name}</div>
                    {!u.active && <div className="status-text status-bad">✕ Switched off</div>}
                    <details className="mt-1">
                      <summary className="text-xs text-(--color-muted) cursor-pointer">ID document{u.idNumber ? "" : " (not set)"}</summary>
                      <form action={updateIdentity} className="mt-2 grid gap-1.5 w-48">
                        <input type="hidden" name="id" value={u.id} />
                        <label htmlFor={`idt-${u.id}`} className="sr-only">ID type for {u.name}</label>
                        <select id={`idt-${u.id}`} name="idType" defaultValue={u.idType ?? "passport"} className="admin-input !min-h-[34px] !py-1">
                          <option value="passport">Passport</option>
                          <option value="nric">NRIC</option>
                          <option value="fin">FIN</option>
                        </select>
                        <label htmlFor={`idn-${u.id}`} className="sr-only">ID number for {u.name}</label>
                        <input id={`idn-${u.id}`} name="idNumber" defaultValue={u.idNumber ?? ""} placeholder="ID number" autoComplete="off" className="admin-input !min-h-[34px] !py-1" />
                        <label htmlFor={`nat-${u.id}`} className="sr-only">Nationality of {u.name}</label>
                        <input id={`nat-${u.id}`} name="nationality" defaultValue={u.nationality ?? ""} placeholder="Nationality" className="admin-input !min-h-[34px] !py-1" />
                        <button className="admin-btn-ghost">Save ID</button>
                      </form>
                    </details>
                  </td>
                  <td>
                    <form action={updateUser} className="flex items-center gap-3">
                      <input type="hidden" name="id" value={u.id} />
                      {grantable.map((r) => (
                        <label key={r} className="inline-flex items-center gap-1 text-sm cursor-pointer" title={ROLE_HELP[r]}>
                          <input type="checkbox" name="roles" value={r} defaultChecked={roles.includes(r)} className="w-4 h-4 accent-[#10B981]" />
                          {ROLE_LABELS[r]}
                        </label>
                      ))}
                      <label className="inline-flex items-center gap-1 text-sm cursor-pointer border-l border-(--color-border) pl-3">
                        <input type="checkbox" name="active" defaultChecked={u.active} className="w-4 h-4 accent-[#10B981]" />
                        Active
                      </label>
                      <button className="admin-btn-ghost">Save</button>
                    </form>
                  </td>
                  <td className="max-w-[16rem] truncate"><a href={`mailto:${u.email}`} className="hover:text-(--color-cyan)">{u.email}</a></td>
                  <td className="text-(--color-muted)">
                    {u.lastLoginAt ? u.lastLoginAt.toLocaleDateString("en-SG", { day: "numeric", month: "short", year: "numeric" }) : "Never"}
                  </td>
                  <td className="text-right">
                    <div className="inline-flex items-center gap-2">
                      <form action={resetPassword} className="inline-flex gap-1">
                        <input type="hidden" name="id" value={u.id} />
                        <label htmlFor={`pw-${u.id}`} className="sr-only">New password for {u.name}</label>
                        <input id={`pw-${u.id}`} type="password" name="password" minLength={8} placeholder="New password" autoComplete="new-password" className="admin-input !min-h-[34px] !py-1 w-36" />
                        <button className="admin-btn-ghost">Set</button>
                      </form>
                      <form action={deleteUser}>
                        <input type="hidden" name="id" value={u.id} />
                        <button className="admin-btn-danger" aria-label={`Delete ${u.name}`}>Delete</button>
                      </form>
                    </div>
                  </td>
                </tr>
              );
            })}
            {list.length === 0 && (
              <tr><td colSpan={5} className="text-center text-(--color-muted) py-8">No users match.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

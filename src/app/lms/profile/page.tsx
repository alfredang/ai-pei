import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { users } from "@/db/schema";
import { requirePortalUser } from "@/lib/lms";
import { ROLE_LABELS } from "@/lib/roles";

export default async function ProfilePage({ searchParams }: { searchParams: Promise<{ saved?: string; err?: string }> }) {
  const sp = await searchParams;
  const user = await requirePortalUser("/lms/profile");

  async function saveProfile(formData: FormData) {
    "use server";
    const me = await requirePortalUser("/lms/profile");
    const name = String(formData.get("name") ?? "").trim().slice(0, 255);
    const phone = String(formData.get("phone") ?? "").trim().slice(0, 50) || null;
    if (name.length < 2) redirect("/lms/profile?err=name");
    await db.update(users).set({ name, phone }).where(eq(users.id, me.id));
    revalidatePath("/lms", "layout");
    redirect("/lms/profile?saved=profile");
  }

  async function savePassword(formData: FormData) {
    "use server";
    const me = await requirePortalUser("/lms/profile");
    const pw = String(formData.get("password") ?? "");
    const confirm = String(formData.get("confirm") ?? "");
    if (pw.length < 8 || pw.length > 200) redirect("/lms/profile?err=short");
    if (pw !== confirm) redirect("/lms/profile?err=match");
    await db.update(users).set({ passwordHash: await bcrypt.hash(pw, 12) }).where(eq(users.id, me.id));
    redirect("/lms/profile?saved=password");
  }

  const errors: Record<string, string> = {
    name: "Enter your name as shown on your passport.",
    short: "Use at least 8 characters for your password.",
    match: "The two passwords do not match.",
  };

  return (
    <div className="grid gap-4 lg:grid-cols-2 items-start">
      <section className="portal-panel p-5">
        <h1 className="font-display text-2xl font-bold">My profile</h1>
        <p className="mt-1 text-(--color-muted)">
          {user.email} · {user.roles.map((r) => ROLE_LABELS[r]).join(", ")}
        </p>
        {sp.saved === "profile" && <p role="status" className="mt-3 status-text status-ok">✓ Profile saved</p>}
        {sp.err === "name" && <p role="alert" className="mt-3 portal-error">{errors.name}</p>}
        <form action={saveProfile} className="mt-4 grid gap-3">
          <div>
            <label htmlFor="name" className="portal-label">Name</label>
            <input id="name" name="name" required defaultValue={user.name} autoComplete="name" className="portal-input" />
          </div>
          <div>
            <label htmlFor="phone" className="portal-label">Phone or WhatsApp (optional)</label>
            <input id="phone" name="phone" type="tel" defaultValue={user.phone ?? ""} autoComplete="tel" className="portal-input" />
          </div>
          <button className="portal-btn">Save profile</button>
        </form>
      </section>
      <section className="portal-panel p-5">
        <h2 className="font-display text-xl font-bold">Password</h2>
        <p className="mt-1 text-(--color-muted)">
          You can always sign in with a one-time email code. Set a password if you would also like to sign in with one.
        </p>
        {sp.saved === "password" && <p role="status" className="mt-3 status-text status-ok">✓ Password saved</p>}
        {(sp.err === "short" || sp.err === "match") && <p role="alert" className="mt-3 portal-error">{errors[sp.err]}</p>}
        <form action={savePassword} className="mt-4 grid gap-3">
          <div>
            <label htmlFor="password" className="portal-label">New password</label>
            <input id="password" name="password" type="password" minLength={8} required autoComplete="new-password" className="portal-input" />
          </div>
          <div>
            <label htmlFor="confirm" className="portal-label">Confirm new password</label>
            <input id="confirm" name="confirm" type="password" minLength={8} required autoComplete="new-password" className="portal-input" />
          </div>
          <button className="portal-btn">Set password</button>
        </form>
      </section>
    </div>
  );
}

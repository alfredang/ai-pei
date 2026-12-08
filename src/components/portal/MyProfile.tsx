/* eslint-disable @next/next/no-img-element */
import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { ROLE_LABELS, type Role } from "@/lib/roles";
import { THEME_COOKIE, parseThemePref } from "@/lib/ui-theme";
import { saveMyPassword, saveMyProfile } from "@/lib/profile-actions";
import { RoleSwitcher } from "./RoleSwitcher";
import { ThemeSwitcher } from "./ThemeSwitcher";

const ERRORS: Record<string, string> = {
  name: "Enter your name as shown on your passport.",
  email: "Enter a valid secondary email address.",
  link: "Photo and LinkedIn links must start with https://.",
  short: "Use at least 8 characters for your password.",
  match: "The two passwords do not match.",
};

function initials(name: string) {
  return name.replace(/^(dr|mr|mrs|ms|prof)\.?\s+/i, "").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "?";
}

/** My Profile, shared by /admin/profile (staff) and /lms/profile (learners). */
export async function MyProfile({
  userId,
  roles,
  activeRole,
  back,
  saved,
  err,
}: {
  userId: number;
  roles: Role[];
  activeRole: Role | null;
  back: "/admin/profile" | "/lms/profile";
  saved?: string;
  err?: string;
}) {
  const [u] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!u) return null;
  const theme = parseThemePref((await cookies()).get(THEME_COOKIE)?.value);
  const profileErr = err && ["name", "email", "link"].includes(err) ? ERRORS[err] : null;
  const passwordErr = err && ["short", "match"].includes(err) ? ERRORS[err] : null;

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)] items-start">
      <div className="grid gap-4">
        <section className="portal-panel p-5 text-center">
          {u.photoUrl ? (
            <img src={u.photoUrl} alt="" referrerPolicy="no-referrer" className="mx-auto w-28 h-28 rounded-full object-cover border border-(--color-border)" />
          ) : (
            <span aria-hidden className="mx-auto grid place-items-center w-28 h-28 rounded-full bg-(--color-bg-deeper) text-3xl font-bold text-(--color-cyan)">{initials(u.name)}</span>
          )}
          <h1 className="mt-3 font-display text-xl font-bold">{u.name}</h1>
          {u.jobTitle && <p className="text-(--color-muted)">{u.jobTitle}</p>}
          <p className="mt-1 text-sm text-(--color-muted) break-all">{u.email}</p>
          {u.linkedinUrl && (
            <a href={u.linkedinUrl} target="_blank" rel="noopener noreferrer" className="portal-link mt-2 inline-block text-sm">LinkedIn profile</a>
          )}
        </section>

        <section className="portal-panel p-5">
          <h2 className="font-display text-lg font-bold">Roles</h2>
          <p className="mt-1 text-sm text-(--color-muted)">{roles.map((r) => ROLE_LABELS[r]).join(" · ")}</p>
          {roles.length > 1 ? (
            <div className="mt-3 profile-role">
              <RoleSwitcher roles={roles} active={activeRole} />
              <p className="mt-2 text-sm text-(--color-muted)">“View as” changes the menu and the pages you land on.</p>
            </div>
          ) : (
            <p className="mt-2 text-sm text-(--color-muted)">An Admin can give you more roles.</p>
          )}
        </section>

        <section className="portal-panel p-5">
          <h2 className="font-display text-lg font-bold">Theme</h2>
          <ThemeSwitcher initial={theme} className="mt-3" />
          <p className="mt-2 text-sm text-(--color-muted)">System follows your device setting.</p>
        </section>
      </div>

      <div className="grid gap-4">
        <section className="portal-panel p-5">
          <h2 className="font-display text-xl font-bold">My profile</h2>
          {saved === "profile" && <p role="status" className="mt-3 status-text status-ok">✓ Profile saved</p>}
          {profileErr && <p role="alert" className="mt-3 portal-error">{profileErr}</p>}
          <form action={saveMyProfile} className="mt-4 grid gap-3 sm:grid-cols-2">
            <input type="hidden" name="back" value={back} />
            <div>
              <label htmlFor="name" className="portal-label">Name</label>
              <input id="name" name="name" required defaultValue={u.name} autoComplete="name" className="portal-input" />
            </div>
            <div>
              <label htmlFor="jobTitle" className="portal-label">Job title (optional)</label>
              <input id="jobTitle" name="jobTitle" defaultValue={u.jobTitle ?? ""} autoComplete="organization-title" className="portal-input" />
            </div>
            <div>
              <label htmlFor="email" className="portal-label">Sign-in email</label>
              <input id="email" value={u.email} readOnly className="portal-input" />
            </div>
            <div>
              <label htmlFor="secondaryEmail" className="portal-label">Secondary email (optional)</label>
              <input id="secondaryEmail" name="secondaryEmail" type="email" defaultValue={u.secondaryEmail ?? ""} className="portal-input" />
            </div>
            <div>
              <label htmlFor="phone" className="portal-label">Phone or WhatsApp (optional)</label>
              <input id="phone" name="phone" type="tel" defaultValue={u.phone ?? ""} autoComplete="tel" className="portal-input" />
            </div>
            <div>
              <label htmlFor="linkedinUrl" className="portal-label">LinkedIn profile link (optional)</label>
              <input id="linkedinUrl" name="linkedinUrl" type="url" placeholder="https://www.linkedin.com/in/…" defaultValue={u.linkedinUrl ?? ""} className="portal-input" />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="photoUrl" className="portal-label">Profile photo link (optional)</label>
              <input id="photoUrl" name="photoUrl" type="url" placeholder="https://…" defaultValue={u.photoUrl ?? ""} className="portal-input" />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="bio" className="portal-label">Short profile (optional)</label>
              <textarea id="bio" name="bio" rows={4} defaultValue={u.bio ?? ""} className="portal-input" />
            </div>
            <div className="sm:col-span-2">
              <button className="portal-btn">Save profile</button>
            </div>
          </form>
        </section>

        <section className="portal-panel p-5">
          <h2 className="font-display text-xl font-bold">Password</h2>
          <p className="mt-1 text-(--color-muted)">
            You can always sign in with a one-time email code. Set a password if you would also like to sign in with one.
          </p>
          {saved === "password" && <p role="status" className="mt-3 status-text status-ok">✓ Password saved</p>}
          {passwordErr && <p role="alert" className="mt-3 portal-error">{passwordErr}</p>}
          <form action={saveMyPassword} className="mt-4 grid gap-3 sm:grid-cols-2">
            <input type="hidden" name="back" value={back} />
            <div>
              <label htmlFor="password" className="portal-label">New password</label>
              <input id="password" name="password" type="password" minLength={8} required autoComplete="new-password" className="portal-input" />
            </div>
            <div>
              <label htmlFor="confirm" className="portal-label">Confirm new password</label>
              <input id="confirm" name="confirm" type="password" minLength={8} required autoComplete="new-password" className="portal-input" />
            </div>
            <div className="sm:col-span-2">
              <button className="portal-btn">Set password</button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}

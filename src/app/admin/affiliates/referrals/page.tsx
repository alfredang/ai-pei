import { db } from "@/db";
import { affiliates, affiliateReferrals } from "@/db/schema";
import { desc, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import Link from "next/link";
import { ensureAffiliateTables, REFERRAL_STATUSES } from "@/lib/ensure-affiliate-tables";
import { requireStaff } from "@/lib/admin-role";
import { ID_TYPE_LABELS, canSeeIdentity } from "@/lib/attendance-sheet";

export const dynamic = "force-dynamic";

export default async function ReferralsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  // The Principal reviews applications too: enrolling is Admin's and the Principal's (Agentic Workflows → Programme Application).
  const staff = await requireStaff(["admin", "marketing", "principal"]);
  // ID numbers are for Admin and Principal only; Marketing sees that one was given.
  const showId = canSeeIdentity(staff.roles);
  const params = await searchParams;
  await ensureAffiliateTables();

  // ?affiliate=<id> filters to one affiliate; ?affiliate=none shows direct/unmatched.
  const filter = Array.isArray(params.affiliate) ? params.affiliate[0] : params.affiliate;
  const where =
    filter === "none"
      ? isNull(affiliateReferrals.affiliateId)
      : filter && Number(filter)
        ? eq(affiliateReferrals.affiliateId, Number(filter))
        : undefined;

  const [rows, allAffiliates] = await Promise.all([
    db
      .select({ r: affiliateReferrals, affiliateName: affiliates.name })
      .from(affiliateReferrals)
      .leftJoin(affiliates, eq(affiliates.id, affiliateReferrals.affiliateId))
      .where(where)
      .orderBy(desc(affiliateReferrals.createdAt)),
    db.select({ id: affiliates.id, name: affiliates.name }).from(affiliates).orderBy(affiliates.name),
  ]);

  async function setStatus(formData: FormData) {
    "use server";
    await requireStaff(["admin", "marketing", "principal"]);
    const id = Number(formData.get("id"));
    const status = String(formData.get("status") ?? "");
    if (!id || !REFERRAL_STATUSES.some((s) => s.value === status)) return;
    await db.update(affiliateReferrals).set({ status }).where(eq(affiliateReferrals.id, id));
    revalidatePath("/admin/affiliates/referrals");
    revalidatePath("/admin/affiliates");
  }

  const tab = (href: string, label: string, active: boolean) => (
    <Link
      key={href}
      href={href}
      className={`px-3 py-1 rounded-full text-xs border ${
        active ? "border-(--color-cyan) text-(--color-cyan)" : "border-white/10 text-(--color-muted) hover:text-white"
      }`}
    >
      {label}
    </Link>
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="page-title">Student Applications</h1>
        <div className="flex items-center gap-4">
          {(staff.roles.includes("admin") || staff.roles.includes("marketing")) && (
            <Link href="/admin/affiliates" className="text-sm text-(--color-cyan) hover:underline">
              ← Affiliates
            </Link>
          )}
          <span className="text-sm text-(--color-muted) font-mono">[ {rows.length} shown ]</span>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {tab("/admin/affiliates/referrals", "All", !filter)}
        {allAffiliates.map((a) =>
          tab(`/admin/affiliates/referrals?affiliate=${a.id}`, a.name, filter === String(a.id)),
        )}
        {tab("/admin/affiliates/referrals?affiliate=none", "Direct / unmatched", filter === "none")}
      </div>

      <section className="glass rounded-xl p-6 overflow-x-auto">
        {rows.length === 0 ? (
          <p className="text-sm text-(--color-muted)">No applications yet.</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-left text-[11px] uppercase text-(--color-muted)">
              <tr>
                <th className="px-2 py-2">Received</th>
                <th className="px-2 py-2">Student</th>
                <th className="px-2 py-2">Nationality</th>
                <th className="px-2 py-2">Programme</th>
                <th className="px-2 py-2">Preferred start</th>
                <th className="px-2 py-2">Mode</th>
                <th className="px-2 py-2">Affiliate</th>
                <th className="px-2 py-2">Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ r, affiliateName }) => (
                <tr key={r.id} className="border-t border-white/5 hover:bg-white/5 align-top">
                  <td className="px-2 py-2 text-xs font-mono text-(--color-muted) whitespace-nowrap">
                    {new Date(r.createdAt).toLocaleDateString("en-GB")}
                  </td>
                  <td className="px-2 py-2">
                    <div className="font-medium">{r.name}</div>
                    <div className="text-xs text-(--color-muted)">
                      <a href={`mailto:${r.email}`} className="hover:underline">{r.email}</a> · {r.phone}
                    </div>
                    {r.message && <div className="text-xs text-(--color-muted) mt-1 whitespace-pre-wrap">{r.message}</div>}
                    {(r.idNumber || r.dateOfBirth || r.highestQualification) && (
                      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs">
                        {r.idNumber && (
                          <>
                            <dt className="text-(--color-muted)">ID</dt>
                            <dd className="font-mono">
                              {ID_TYPE_LABELS[r.idType ?? ""] ?? "ID"} {showId ? r.idNumber : "(Admin only)"}
                            </dd>
                          </>
                        )}
                        {r.dateOfBirth && (
                          <>
                            <dt className="text-(--color-muted)">Born</dt>
                            <dd>
                              {r.dateOfBirth} (age {ageNow(r.dateOfBirth)})
                            </dd>
                          </>
                        )}
                        {r.highestQualification && (
                          <>
                            <dt className="text-(--color-muted)">Qualification</dt>
                            <dd>
                              {r.highestQualification}
                              {r.qualificationDetails && <div className="text-(--color-muted)">{r.qualificationDetails}</div>}
                            </dd>
                          </>
                        )}
                        {r.workExperienceYears != null && (
                          <>
                            <dt className="text-(--color-muted)">Experience</dt>
                            <dd>{r.workExperienceYears} years</dd>
                          </>
                        )}
                      </dl>
                    )}
                  </td>
                  <td className="px-2 py-2">{r.nationality}</td>
                  <td className="px-2 py-2">{r.program}</td>
                  <td className="px-2 py-2 whitespace-nowrap">{r.preferredStart}</td>
                  <td className="px-2 py-2">{r.mode ?? "—"}</td>
                  <td className="px-2 py-2 text-xs">
                    {affiliateName ?? (r.affiliateCode ? `Unknown "${r.affiliateCode}"` : "Direct")}
                  </td>
                  <td className="px-2 py-2">
                    <form action={setStatus} className="flex items-center gap-2">
                      <input type="hidden" name="id" value={r.id} />
                      <select
                        name="status"
                        defaultValue={r.status}
                        className="px-2 py-1 bg-white/5 border border-white/10 rounded text-xs"
                      >
                        {REFERRAL_STATUSES.map((s) => (
                          <option key={s.value} value={s.value} className="bg-(--color-bg-elevated)">
                            {s.label}
                          </option>
                        ))}
                      </select>
                      <button className="text-xs text-(--color-cyan) hover:underline">Save</button>
                    </form>
                    {showId && (
                      <Link href={`/admin/enrolments?application=${r.id}`} className="mt-2 inline-block text-xs text-(--color-cyan) hover:underline whitespace-nowrap">
                        Enrol and draft contract →
                      </Link>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}

/** Age in whole years today (SGT), from "YYYY-MM-DD". */
function ageNow(dob: string): number {
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Singapore" });
  const [y, m, d] = dob.split("-").map(Number);
  const [ty, tm, td] = today.split("-").map(Number);
  return ty - y - (tm < m || (tm === m && td < d) ? 1 : 0);
}

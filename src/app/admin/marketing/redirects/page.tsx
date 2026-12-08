import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { asc, count, eq, ilike, or } from "drizzle-orm";
import { db } from "@/db";
import { redirects } from "@/db/schema";
import { requireStaff } from "@/lib/admin-role";
import { Notice, PageHeading, TextField } from "@/components/admin/StaffForm";

export const dynamic = "force-dynamic";

const PAGE = "/admin/marketing/redirects";
function goTo(k: "msg" | "err", text: string): never {
  redirect(`${PAGE}?${k}=${encodeURIComponent(text)}`);
}

// The site honours the redirects table for missing one-level pages (/old-page)
// and missing blog posts (/blog/old-post); see src/app/[slug] and src/app/blog/[slug].
const COVERED = /^\/(blog\/)?[^/?#]+$/;

function normaliseFrom(raw: string): string {
  let p = raw.trim();
  try {
    if (/^https?:\/\//i.test(p)) p = new URL(p).pathname;
  } catch {
    // keep as typed
  }
  if (!p.startsWith("/")) p = `/${p}`;
  return p.length > 1 ? p.replace(/\/+$/, "") : p;
}

export default async function RedirectsPage({
  searchParams,
}: {
  searchParams: Promise<{ msg?: string; err?: string; q?: string }>;
}) {
  await requireStaff(["admin"]);
  const { msg, err, q } = await searchParams;
  const term = (q ?? "").trim();

  const [[total], rows] = await Promise.all([
    db.select({ n: count() }).from(redirects),
    db
      .select()
      .from(redirects)
      .where(term ? or(ilike(redirects.fromPath, `%${term}%`), ilike(redirects.toPath, `%${term}%`)) : undefined)
      .orderBy(asc(redirects.fromPath))
      .limit(300),
  ]);

  async function add(formData: FormData) {
    "use server";
    await requireStaff(["admin"]);
    const fromPath = normaliseFrom(String(formData.get("fromPath") ?? ""));
    const toPath = String(formData.get("toPath") ?? "").trim();
    if (fromPath === "/" || !COVERED.test(fromPath)) {
      goTo("err", "The old address must look like /old-page or /blog/old-post.");
    }
    if (/^\/(admin|api|lms|adminlogin|studentlogin|learnerlogin)(\/|$)/.test(fromPath)) {
      goTo("err", "System addresses can't be redirected.");
    }
    if (!toPath || !(toPath.startsWith("/") || /^https:\/\//.test(toPath)) || toPath.startsWith("//")) {
      goTo("err", "The new address must start with / or https://.");
    }
    if (toPath === fromPath) goTo("err", "The old and new addresses are the same.");
    await db
      .insert(redirects)
      .values({ fromPath, toPath, statusCode: 301 })
      .onConflictDoUpdate({ target: redirects.fromPath, set: { toPath } });
    revalidatePath(PAGE);
    goTo("msg", `Redirect saved: ${fromPath} → ${toPath}`);
  }

  async function remove(formData: FormData) {
    "use server";
    await requireStaff(["admin"]);
    const id = Number(formData.get("id"));
    if (!Number.isInteger(id)) return;
    await db.delete(redirects).where(eq(redirects.id, id));
    revalidatePath(PAGE);
    goTo("msg", "Redirect deleted.");
  }

  return (
    <div>
      <Notice msg={msg} err={err} />
      <PageHeading
        title="URL Redirects"
        description={`Send visitors from an old or renamed address to its new page. ${total.n} redirect${
          total.n === 1 ? "" : "s"
        } in total. They apply only when the old address no longer has a page of its own.`}
      />
      <div className="grid lg:grid-cols-[1fr_340px] gap-6 items-start">
        <div className="glass overflow-hidden">
          <form className="p-4 border-b border-white/10 flex gap-2" action={PAGE}>
            <input
              name="q"
              defaultValue={term}
              placeholder="Search old or new address"
              className="flex-1 px-3 py-2 bg-white/3 border border-white/10 rounded-lg text-sm focus:outline-none focus:border-(--color-cyan)"
            />
            <button className="px-4 py-2 rounded-lg border border-white/15 text-sm hover:bg-white/5">Search</button>
          </form>
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-(--color-muted)">
              <tr>
                <th className="px-4 py-2 font-medium">Old address</th>
                <th className="px-4 py-2 font-medium">Goes to</th>
                <th className="px-4 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {rows.length === 0 && (
                <tr>
                  <td colSpan={3} className="px-4 py-6 text-(--color-muted)">
                    {term ? "No redirects match." : "No redirects yet."}
                  </td>
                </tr>
              )}
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-2 font-mono text-xs break-all">{r.fromPath}</td>
                  <td className="px-4 py-2 font-mono text-xs break-all text-(--color-text)">{r.toPath}</td>
                  <td className="px-4 py-2 text-right">
                    <form action={remove}>
                      <input type="hidden" name="id" value={r.id} />
                      <button className="text-xs text-red-300 hover:underline">Delete</button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length === 300 && (
            <p className="px-4 py-3 text-xs text-(--color-muted) border-t border-white/10">Showing the first 300. Search to find others.</p>
          )}
        </div>
        <form action={add} className="glass p-5 space-y-4">
          <h3 className="font-semibold">Add a redirect</h3>
          <TextField name="fromPath" label="Old address" placeholder="/old-page or /blog/old-post" required />
          <TextField name="toPath" label="New address" placeholder="/courses/ai or https://…" required />
          <p className="text-xs text-(--color-muted)">
            Works for one-level pages (/old-page) and blog posts (/blog/old-post). Saving an old address that already
            exists replaces its target.
          </p>
          <button className="btn-primary w-full">Save redirect</button>
        </form>
      </div>
    </div>
  );
}

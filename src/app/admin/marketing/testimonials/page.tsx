/* eslint-disable @next/next/no-img-element */
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { asc, count, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { testimonials } from "@/db/staff-schema";
import { requireStaff } from "@/lib/admin-role";
import { Notice, PageHeading, StatusPill, TextArea, TextField } from "@/components/admin/StaffForm";

export const dynamic = "force-dynamic";

const PAGE = "/admin/marketing/testimonials";
function goTo(k: "msg" | "err", text: string): never {
  redirect(`${PAGE}?${k}=${encodeURIComponent(text)}`);
}

type Row = typeof testimonials.$inferSelect;

function readForm(formData: FormData) {
  const str = (k: string) => String(formData.get(k) ?? "").trim();
  const ratingRaw = str("rating");
  const rating = ratingRaw ? Number(ratingRaw) : null;
  return {
    name: str("name"),
    role: str("role") || null,
    country: str("country") || null,
    course: str("course") || null,
    quote: str("quote"),
    rating,
    photoUrl: str("photoUrl") || null,
    consent: formData.get("consent") === "on",
    sortOrder: Number(str("sortOrder") || 0),
  };
}

function validate(v: ReturnType<typeof readForm>): string | null {
  if (!v.name) return "The student's name is required.";
  if (!v.quote) return "The testimonial text is required.";
  if (v.quote.length > 2000) return "Keep the testimonial under 2,000 characters.";
  if (v.rating !== null && !(Number.isInteger(v.rating) && v.rating >= 1 && v.rating <= 5)) return "Rating must be 1 to 5.";
  if (v.photoUrl && !/^https:\/\//.test(v.photoUrl)) return "The photo must be a full https:// link.";
  if (!Number.isInteger(v.sortOrder)) return "Order must be a whole number.";
  return null;
}

export default async function TestimonialsPage({
  searchParams,
}: {
  searchParams: Promise<{ msg?: string; err?: string; edit?: string }>;
}) {
  await requireStaff(["admin", "marketing"]);
  const { msg, err, edit } = await searchParams;
  const editId = Number(edit);

  const [rows, [live]] = await Promise.all([
    db.select().from(testimonials).orderBy(desc(testimonials.published), asc(testimonials.sortOrder), desc(testimonials.createdAt)),
    db.select({ n: count() }).from(testimonials).where(eq(testimonials.published, true)),
  ]);
  const editing = rows.find((r) => r.id === editId) ?? null;

  async function save(formData: FormData) {
    "use server";
    await requireStaff(["admin", "marketing"]);
    const id = Number(formData.get("id") || 0);
    const v = readForm(formData);
    const problem = validate(v);
    if (problem) goTo("err", problem);
    if (id) {
      // Withdrawing consent also unpublishes.
      await db
        .update(testimonials)
        .set({ ...v, ...(v.consent ? {} : { published: false, featured: false }), updatedAt: new Date() })
        .where(eq(testimonials.id, id));
      revalidatePath(PAGE);
      goTo("msg", "Testimonial updated.");
    }
    await db.insert(testimonials).values(v);
    revalidatePath(PAGE);
    goTo("msg", "Testimonial added. Publish it once the student has agreed.");
  }

  async function toggle(formData: FormData) {
    "use server";
    await requireStaff(["admin", "marketing"]);
    const id = Number(formData.get("id"));
    const field = String(formData.get("field"));
    if (!Number.isInteger(id) || !["published", "featured"].includes(field)) return;
    const [row] = await db.select().from(testimonials).where(eq(testimonials.id, id)).limit(1);
    if (!row) return;
    const next = !(field === "published" ? row.published : row.featured);
    if (next && !row.consent) goTo("err", "Record the student's consent before publishing their testimonial.");
    await db
      .update(testimonials)
      .set(
        field === "published"
          ? { published: next, ...(next ? {} : { featured: false }), updatedAt: new Date() }
          : { featured: next, ...(next ? { published: true } : {}), updatedAt: new Date() },
      )
      .where(eq(testimonials.id, id));
    revalidatePath(PAGE);
  }

  async function remove(formData: FormData) {
    "use server";
    await requireStaff(["admin", "marketing"]);
    const id = Number(formData.get("id"));
    if (!Number.isInteger(id)) return;
    await db.delete(testimonials).where(eq(testimonials.id, id));
    revalidatePath(PAGE);
    goTo("msg", "Testimonial deleted.");
  }

  return (
    <div>
      <Notice msg={msg} err={err} />
      <PageHeading
        title="Testimonials"
        description={`What students say about their courses. ${live.n} published of ${rows.length}. A testimonial can only be published once the student has agreed to it being used.`}
      />
      <div className="grid lg:grid-cols-[1fr_360px] gap-6 items-start">
        <div className="space-y-3">
          {rows.length === 0 && <p className="glass p-5 text-sm text-(--color-muted)">No testimonials yet.</p>}
          {rows.map((t: Row) => (
            <div key={t.id} className={`glass p-5 ${t.id === editId ? "ring-2 ring-(--color-cyan)/50" : ""}`}>
              <div className="flex items-start gap-4">
                {t.photoUrl ? (
                  <img src={t.photoUrl} alt="" className="w-12 h-12 rounded-full object-cover shrink-0" />
                ) : (
                  <span className="w-12 h-12 rounded-full bg-white/10 grid place-items-center text-sm font-bold shrink-0">
                    {t.name.slice(0, 1).toUpperCase()}
                  </span>
                )}
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{t.name}</span>
                    {t.country && <span className="text-xs text-white/50">{t.country}</span>}
                    {t.rating ? <span className="text-xs text-amber-300">{"★".repeat(t.rating)}</span> : null}
                    <StatusPill tone={t.published ? "ok" : "off"}>{t.published ? "Published" : "Hidden"}</StatusPill>
                    {t.featured && <StatusPill tone="warn">Featured</StatusPill>}
                    {!t.consent && <StatusPill tone="warn">No consent</StatusPill>}
                  </div>
                  {(t.role || t.course) && (
                    <div className="text-xs text-white/55 mt-0.5">{[t.role, t.course].filter(Boolean).join(" · ")}</div>
                  )}
                  <p className="text-sm mt-2 whitespace-pre-line">“{t.quote}”</p>
                  <div className="flex flex-wrap gap-4 mt-3 text-xs">
                    <form action={toggle}>
                      <input type="hidden" name="id" value={t.id} />
                      <input type="hidden" name="field" value="published" />
                      <button className="text-(--color-cyan) hover:underline">{t.published ? "Unpublish" : "Publish"}</button>
                    </form>
                    <form action={toggle}>
                      <input type="hidden" name="id" value={t.id} />
                      <input type="hidden" name="field" value="featured" />
                      <button className="text-(--color-cyan) hover:underline">{t.featured ? "Unfeature" : "Feature"}</button>
                    </form>
                    <a href={`${PAGE}?edit=${t.id}`} className="text-(--color-cyan) hover:underline">
                      Edit
                    </a>
                    <form action={remove}>
                      <input type="hidden" name="id" value={t.id} />
                      <button className="text-red-300 hover:underline">Delete</button>
                    </form>
                    <span className="text-white/40">Order {t.sortOrder}</span>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>

        <form action={save} key={editing?.id ?? "new"} className="glass p-5 space-y-4 lg:sticky lg:top-6">
          <h3 className="font-semibold">{editing ? `Edit: ${editing.name}` : "Add a testimonial"}</h3>
          {editing && <input type="hidden" name="id" value={editing.id} />}
          <TextField name="name" label="Student's name" defaultValue={editing?.name ?? ""} required />
          <div className="grid grid-cols-2 gap-3">
            <TextField name="country" label="Country" defaultValue={editing?.country ?? ""} placeholder="Vietnam" />
            <TextField
              name="rating"
              label="Rating (1-5)"
              type="number"
              defaultValue={editing?.rating ? String(editing.rating) : ""}
            />
          </div>
          <TextField
            name="course"
            label="Course"
            defaultValue={editing?.course ?? ""}
            placeholder="Advanced Certificate in Cyber Security"
          />
          <TextField name="role" label="Role / job title" defaultValue={editing?.role ?? ""} placeholder="IT Engineer" />
          <TextArea name="quote" label="Testimonial" rows={5} defaultValue={editing?.quote ?? ""} />
          <TextField
            name="photoUrl"
            label="Photo link (optional)"
            type="url"
            defaultValue={editing?.photoUrl ?? ""}
            placeholder="https://…"
          />
          <TextField name="sortOrder" label="Order" type="number" defaultValue={String(editing?.sortOrder ?? 0)} />
          <label className="flex items-start gap-3 text-sm">
            <input type="checkbox" name="consent" defaultChecked={editing?.consent ?? false} className="mt-1" />
            <span>The student has agreed in writing that we may publish this testimonial, with their name and photo.</span>
          </label>
          <div className="flex gap-3">
            <button className="btn-primary flex-1">{editing ? "Save changes" : "Add testimonial"}</button>
            {editing && (
              <a href={PAGE} className="px-4 py-2 rounded-lg border border-white/15 text-sm hover:bg-white/5 grid place-items-center">
                Cancel
              </a>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}

import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { emailTemplates } from "@/db/staff-schema";
import { requireStaff } from "@/lib/admin-role";
import { fillTemplate, getEmailTemplate, templateDef } from "@/lib/email-templates";
import { sendSystemEmail } from "@/lib/email";
import { Notice, PageHeading, TextArea, TextField } from "@/components/admin/StaffForm";

export const dynamic = "force-dynamic";

const SAMPLE: Record<string, string> = {
  CODE: "482913",
  NAME: "Aisha Rahman",
  COURSE: "Advanced Certificate in Artificial Intelligence",
  CLASS: "C000042",
  START_DATE: "12 Jan 2027",
  LMS_URL: "https://www.tertiaryinfotech.edu.sg/studentlogin",
  CERT_URL: "https://www.tertiaryinfotech.edu.sg/lms",
  UNSUBSCRIBE_URL: "https://www.tertiaryinfotech.edu.sg/api/newsletter/unsubscribe?t=sample",
};

export default async function EditEmailTemplate({
  params,
  searchParams,
}: {
  params: Promise<{ key: string }>;
  searchParams: Promise<{ msg?: string; err?: string }>;
}) {
  await requireStaff(["admin"]);
  const { key } = await params;
  const { msg, err } = await searchParams;
  const def = templateDef(key);
  if (!def) notFound();
  const current = await getEmailTemplate(key);
  const preview = fillTemplate(current, SAMPLE);
  const base = `/admin/company/email-templates/${key}`;

  async function save(formData: FormData) {
    "use server";
    const s = await requireStaff(["admin"]);
    const subject = String(formData.get("subject") ?? "").trim();
    const html = String(formData.get("html") ?? "");
    if (!subject || !html.trim()) redirect(`${base}?err=` + encodeURIComponent("Subject and body are both required."));
    if (key === "newsletter_footer" && !html.includes("{UNSUBSCRIBE_URL}")) {
      redirect(`${base}?err=` + encodeURIComponent("The newsletter footer must keep the {UNSUBSCRIBE_URL} link."));
    }
    await db
      .insert(emailTemplates)
      .values({ key, subject, html, updatedBy: s.email })
      .onConflictDoUpdate({ target: emailTemplates.key, set: { subject, html, updatedBy: s.email, updatedAt: new Date() } });
    revalidatePath("/admin/company/email-templates");
    redirect(`${base}?msg=` + encodeURIComponent("Template saved."));
  }

  async function reset() {
    "use server";
    await requireStaff(["admin"]);
    await db.delete(emailTemplates).where(eq(emailTemplates.key, key));
    revalidatePath("/admin/company/email-templates");
    redirect(`${base}?msg=` + encodeURIComponent("Template reset to the default."));
  }

  async function sendTest() {
    "use server";
    const s = await requireStaff(["admin"]);
    const filled = fillTemplate(await getEmailTemplate(key), SAMPLE);
    let error: string | null = null;
    try {
      await sendSystemEmail({ to: s.email, subject: `[Test] ${filled.subject}`, html: filled.html });
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    }
    if (error) redirect(`${base}?err=` + encodeURIComponent(`Test email failed: ${error}`));
    redirect(`${base}?msg=` + encodeURIComponent(`Test email sent to ${s.email}.`));
  }

  return (
    <div>
      <Link href="/admin/company/email-templates" className="text-sm text-(--color-cyan) hover:underline">
        ← All email templates
      </Link>
      <div className="mt-4">
        <Notice msg={msg} err={err} />
        <PageHeading title={def.label} description={def.description} />
      </div>
      <div className="grid lg:grid-cols-2 gap-6 items-start">
        <div className="space-y-4">
          <form action={save} className="glass p-6 space-y-5">
            <TextField name="subject" label="Subject" defaultValue={current.subject} required />
            <TextArea name="html" label="Body (HTML)" rows={16} mono defaultValue={current.html} />
            <div className="flex flex-wrap gap-3 pt-1">
              <button className="btn-primary">Save</button>
            </div>
          </form>
          <div className="flex flex-wrap gap-3">
            <form action={sendTest}>
              <button className="px-4 py-2 rounded-lg border border-white/15 text-sm hover:bg-white/5 transition">
                Send test to me
              </button>
            </form>
            <form action={reset}>
              <button className="px-4 py-2 rounded-lg border border-white/15 text-sm text-(--color-text) hover:bg-white/5 transition">
                Reset to default
              </button>
            </form>
          </div>
          <div className="glass p-5">
            <h3 className="kicker mb-3">Placeholders</h3>
            <ul className="space-y-1.5 text-sm">
              {def.variables.map((v) => (
                <li key={v.token}>
                  <code className="font-mono text-(--color-cyan)">{v.token}</code>{" "}
                  <span className="text-(--color-muted)">— {v.description}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <div className="glass p-4">
          <h3 className="kicker mb-2">Preview (sample values, last saved version)</h3>
          <p className="text-sm mb-3">
            <span className="text-(--color-muted)">Subject:</span> {preview.subject}
          </p>
          <iframe
            title="Email preview"
            sandbox=""
            srcDoc={`<!doctype html><html><body style="margin:0;padding:16px;background:#fff">${preview.html}</body></html>`}
            className="w-full h-[520px] rounded-lg bg-white"
          />
        </div>
      </div>
    </div>
  );
}

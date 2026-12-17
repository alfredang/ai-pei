import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { certificates } from "@/db/schema";
import { emailTemplates } from "@/db/staff-schema";
import { requireStaff } from "@/lib/admin-role";
import { fillTemplate, getEmailTemplate, getTemplateAddressing, parseAddressList, templateDef } from "@/lib/email-templates";
import { sendSystemEmail, type MailAttachment } from "@/lib/email";
import { SAMPLE_CLASS_VALUES } from "@/lib/class-emails";
import { renderCertificatePdf } from "@/lib/certificate-pdf";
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
  ...SAMPLE_CLASS_VALUES,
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
  const addressing = def.addressing ?? null;
  const addr = await getTemplateAddressing(key);
  const me = (await requireStaff(["admin"])).email;

  async function save(formData: FormData) {
    "use server";
    const s = await requireStaff(["admin"]);
    const subject = String(formData.get("subject") ?? "").trim();
    const html = String(formData.get("html") ?? "");
    if (!subject || !html.trim()) redirect(`${base}?err=` + encodeURIComponent("Subject and body are both required."));
    if (key === "newsletter_footer" && !html.includes("{UNSUBSCRIBE_URL}")) {
      redirect(`${base}?err=` + encodeURIComponent("The newsletter footer must keep the {UNSUBSCRIBE_URL} link."));
    }
    // Addressed (class) templates also keep their To and CC lists.
    let lists: { toList?: string; ccList?: string } = {};
    if (templateDef(key)?.addressing) {
      const to = parseAddressList(String(formData.get("to_list") ?? ""));
      const cc = parseAddressList(String(formData.get("cc_list") ?? ""));
      const bad = [...to.invalid, ...cc.invalid];
      if (bad.length) redirect(`${base}?err=` + encodeURIComponent(`Not an email address: ${bad.join(", ")}`));
      if (templateDef(key)?.addressing?.mode !== "student" && !to.valid.length) redirect(`${base}?err=` + encodeURIComponent("This email needs a To address."));
      lists = { toList: to.valid.join(", "), ccList: cc.valid.join(", ") };
    }
    await db
      .insert(emailTemplates)
      .values({ key, subject, html, updatedBy: s.email, ...lists })
      .onConflictDoUpdate({ target: emailTemplates.key, set: { subject, html, updatedBy: s.email, updatedAt: new Date(), ...lists } });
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

  async function sendTest(formData: FormData) {
    "use server";
    const s = await requireStaff(["admin"]);
    // The test goes only to the addresses typed here (no CC or Bcc), with sample values.
    const targets = parseAddressList(String(formData.get("test_to") ?? "") || s.email);
    if (targets.invalid.length || !targets.valid.length) {
      redirect(`${base}?err=` + encodeURIComponent(`Not an email address: ${targets.invalid.join(", ") || "(none)"}`));
    }
    const filled = fillTemplate(await getEmailTemplate(key), SAMPLE);
    let attachments: MailAttachment[] | undefined;
    let note = "";
    if (key === "module_certificate") {
      // Attach the latest certificate issued, as a sample of the PDF the students get.
      const [cert] = await db.select({ id: certificates.id, certNo: certificates.certNo }).from(certificates).orderBy(desc(certificates.id)).limit(1);
      if (cert) {
        try {
          attachments = [{ filename: `${cert.certNo} (sample).pdf`, content: await renderCertificatePdf(cert.id), contentType: "application/pdf" }];
        } catch (e) {
          note = ` Without the certificate PDF: ${e instanceof Error ? e.message : String(e)}`;
        }
      } else {
        note = " No certificate has been issued yet, so no PDF is attached.";
      }
    }
    let error: string | null = null;
    try {
      await sendSystemEmail({ to: targets.valid.join(", "), subject: `[Test] ${filled.subject}`, html: filled.html, attachments });
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    }
    if (error) redirect(`${base}?err=` + encodeURIComponent(`Test email failed: ${error}`));
    redirect(`${base}?msg=` + encodeURIComponent(`Test email sent to ${targets.valid.join(", ")}.${note}`));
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
            {addressing && (
              <div className="grid gap-4">
                {addressing.mode !== "student" ? (
                  <TextField name="to_list" label="To" defaultValue={addr.to} required />
                ) : (
                  <p className="text-sm">
                    <span className="text-(--color-muted)">To:</span> each student, one email per student
                  </p>
                )}
                <TextArea name="cc_list" label="CC list (comma or one per line)" rows={2} defaultValue={addr.cc} />
                <p className="text-xs text-(--color-muted)">
                  {addressing.mode === "alert" ? (
                    <>
                      Every escalation checkpoint of the <Link href="/admin/agentic-workflows" className="text-(--color-cyan) hover:underline">Agentic Workflows</Link> alerts these
                      addresses, at most once a day per open item. Sent from the academy's mailbox.
                    </>
                  ) : (
                    <>
                      {addressing.mode === "class"
                        ? "Every student of the class whose contract has been sent or signed is in Bcc, so students do not see each other's addresses. Sent from the academy's mailbox."
                        : "The student's Certificate of Achievement is attached as a PDF. Sent from the academy's mailbox."}{" "}
                      Schedule: <Link href="/admin/company/class-emails" className="text-(--color-cyan) hover:underline">Class Emails</Link>.
                    </>
                  )}
                </p>
              </div>
            )}
            <TextField name="subject" label="Subject" defaultValue={current.subject} required />
            <TextArea name="html" label="Body (HTML)" rows={16} mono defaultValue={current.html} />
            <div className="flex flex-wrap gap-3 pt-1">
              <button className="btn-primary">Save</button>
            </div>
          </form>
          <div className="flex flex-wrap items-end gap-3">
            <form action={sendTest} className="flex flex-wrap items-end gap-2">
              <label className="grid gap-1 text-sm">
                <span className="text-(--color-muted)">Send a test to</span>
                <input
                  name="test_to"
                  type="text"
                  defaultValue={me}
                  className="w-72 max-w-full px-3 py-2 text-sm bg-white/3 border border-white/10 rounded-lg focus:outline-none focus:border-(--color-cyan)"
                />
              </label>
              <button className="px-4 py-2 rounded-lg border border-white/15 text-sm hover:bg-white/5 transition">
                Send test email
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

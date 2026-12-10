/* eslint-disable @next/next/no-img-element */
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/admin-role";
import { readSettings, writeSettings } from "@/lib/staff-settings";
import { Notice, PageHeading, TextArea, TextField } from "@/components/admin/StaffForm";

export const dynamic = "force-dynamic";

const KEYS = [
  "principal_name",
  "principal_title",
  "principal_email",
  "principal_phone",
  "principal_appointed_on",
  "principal_qualifications",
  "principal_bio",
  "principal_signature_url",
] as const;

export default async function PrincipalPage({
  searchParams,
}: {
  searchParams: Promise<{ msg?: string; err?: string }>;
}) {
  await requireStaff(["admin", "principal"]);
  const { msg, err } = await searchParams;
  const v = await readSettings(KEYS);

  async function save(formData: FormData) {
    "use server";
    await requireStaff(["admin", "principal"]);
    const entries: Record<string, string> = {};
    for (const k of KEYS) entries[k] = String(formData.get(k) ?? "").trim();
    if (entries.principal_email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(entries.principal_email)) {
      redirect("/admin/company?err=" + encodeURIComponent("Enter a valid email address for the Principal."));
    }
    // An https link, or a PNG/JPEG data URL (kept out of the public repo and media library).
    if (entries.principal_signature_url && !/^(https?:\/\/|data:image\/(png|jpeg);base64,)/.test(entries.principal_signature_url)) {
      redirect("/admin/company?err=" + encodeURIComponent("The signature image must be a full https:// link or a PNG data URL."));
    }
    await writeSettings(entries);
    revalidatePath("/admin/company");
    redirect("/admin/company?msg=" + encodeURIComponent("Principal details saved."));
  }

  return (
    <div className="max-w-3xl">
      <Notice msg={msg} err={err} />
      <PageHeading
        title="Principal"
        description="The academy's Principal (academic head). Their name, title and signature appear on certificates and official letters."
      />
      <form action={save} className="glass p-6 space-y-5">
        <div className="grid sm:grid-cols-2 gap-5">
          <TextField name="principal_name" label="Full name" defaultValue={v.principal_name} required />
          <TextField
            name="principal_title"
            label="Title shown on documents"
            defaultValue={v.principal_title || "Principal"}
          />
          <TextField name="principal_email" label="Email" type="email" defaultValue={v.principal_email} />
          <TextField name="principal_phone" label="Phone" type="tel" defaultValue={v.principal_phone} />
          <TextField
            name="principal_appointed_on"
            label="Appointed on"
            type="date"
            defaultValue={v.principal_appointed_on}
          />
        </div>
        <TextArea
          name="principal_qualifications"
          label="Qualifications"
          rows={3}
          defaultValue={v.principal_qualifications}
          placeholder="One per line, e.g. PhD in Computer Science, National University of Singapore"
        />
        <TextArea name="principal_bio" label="Short profile" rows={4} defaultValue={v.principal_bio} />
        <TextField
          name="principal_signature_url"
          label="Signature image link"
          type="url"
          defaultValue={v.principal_signature_url}
          placeholder="https://…/signature.png"
          hint="Upload a PNG with a transparent background in Media, then paste its link here."
        />
        {v.principal_signature_url && (
          <div className="rounded-lg bg-white p-4 inline-block">
            <img src={v.principal_signature_url} alt="Principal's signature" className="h-16 w-auto" />
          </div>
        )}
        <div className="pt-2">
          <button className="btn-primary">Save</button>
        </div>
      </form>
    </div>
  );
}

import Link from "next/link";
import { db } from "@/db";
import { emailTemplates } from "@/db/staff-schema";
import { requireStaff } from "@/lib/admin-role";
import { EMAIL_TEMPLATES } from "@/lib/email-templates";
import { PageHeading, StatusPill } from "@/components/admin/StaffForm";

export const dynamic = "force-dynamic";

export default async function EmailTemplatesPage() {
  await requireStaff(["admin"]);
  const saved = await db.select({ key: emailTemplates.key, updatedAt: emailTemplates.updatedAt }).from(emailTemplates);
  const savedAt = new Map(saved.map((r) => [r.key, r.updatedAt]));

  return (
    <div className="max-w-4xl">
      <PageHeading
        title="Email Templates"
        description="The emails the system sends. Edit the wording and layout; the {PLACEHOLDERS} are filled in when each email goes out."
      />
      <div className="glass divide-y divide-white/10">
        {EMAIL_TEMPLATES.map((t) => {
          const at = savedAt.get(t.key);
          return (
            <Link
              key={t.key}
              href={`/admin/company/email-templates/${t.key}`}
              className="p-5 flex items-start gap-4 hover:bg-white/3 transition"
            >
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-3">
                  <h3 className="font-semibold">{t.label}</h3>
                  {at ? <StatusPill tone="ok">Customised</StatusPill> : <StatusPill tone="off">Default</StatusPill>}
                </div>
                <p className="text-sm text-(--color-muted) mt-1">{t.description}</p>
              </div>
              <span className="text-xs text-(--color-muted) shrink-0 pt-1">
                {at ? `Edited ${at.toISOString().slice(0, 10)}` : ""} Edit →
              </span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

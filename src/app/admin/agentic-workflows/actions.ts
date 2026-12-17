"use server";

import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/admin-role";
import { resolveEscalationById } from "@/lib/escalations";

/** Email Alerts tab: a person has dealt with an open escalation item. */
export async function markEscalationResolved(formData: FormData) {
  const session = await requireStaff(["admin", "principal"]);
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id) || id <= 0) return;
  await resolveEscalationById(id, session.email);
  const workflow = String(formData.get("workflow") ?? "").replace(/[^a-z0-9-]/g, "");
  revalidatePath(workflow ? `/admin/agentic-workflows/${workflow}` : "/admin/agentic-workflows");
}

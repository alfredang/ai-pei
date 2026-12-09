import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/admin-role";
import { DEFAULT_EXAM_BRIEFING, getExamBriefing, saveExamBriefing } from "@/lib/exam-kinds";
import { Notice, PageHeading, TextArea } from "@/components/admin/StaffForm";

export const dynamic = "force-dynamic";

const PAGE = "/admin/company/exam-briefing";

async function save(formData: FormData) {
  "use server";
  await requireStaff(["admin", "principal"]);
  // "Use the standard briefing" clears the setting, so the code default applies.
  await saveExamBriefing(formData.get("reset") === "1" ? "" : String(formData.get("briefing") ?? ""));
  revalidatePath(PAGE);
  redirect(`${PAGE}?msg=` + encodeURIComponent("Exam Briefing saved."));
}

/** The Exam Briefing shown on every class page (as the Training Provider template in ai-lms-tms). */
export default async function ExamBriefingPage({ searchParams }: { searchParams: Promise<{ msg?: string; err?: string }> }) {
  await requireStaff(["admin", "principal"]);
  const { msg, err } = await searchParams;
  const { points, custom } = await getExamBriefing();

  return (
    <div className="max-w-3xl">
      <Notice msg={msg} err={err} />
      <PageHeading
        title="Exam Briefing"
        description="Shown to students and trainers in the Exam area of every class page. Enter one point per line. Leave it blank to use the standard briefing."
      />
      <form action={save} className="glass p-6 space-y-5">
        <TextArea name="briefing" label="Briefing points (one per line)" rows={10} defaultValue={custom} placeholder={DEFAULT_EXAM_BRIEFING.join("\n")} />
        <div className="flex flex-wrap gap-3">
          <button className="btn-primary">Save</button>
          {custom && (
            <button name="reset" value="1" className="admin-btn-ghost">Use the standard briefing</button>
          )}
        </div>
      </form>
      <section className="glass p-6 mt-6">
        <h3 className="kicker mb-3">Preview (student and trainer view)</h3>
        <ul className="grid gap-2 text-sm list-disc pl-5">
          {points.map((p, i) => <li key={i}>{p}</li>)}
        </ul>
      </section>
    </div>
  );
}

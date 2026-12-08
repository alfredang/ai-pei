/* eslint-disable @next/next/no-img-element */
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/admin-role";
import { BOARDS, BOARD_MAX_MEMBERS, getBoardMembers, saveBoardMembers, type BoardMember } from "@/lib/boards";
import { Notice, PageHeading, TextArea, TextField } from "@/components/admin/StaffForm";

export const dynamic = "force-dynamic";

const PAGE = "/admin/company/boards";

async function save(formData: FormData) {
  "use server";
  await requireStaff(["admin", "principal"]);
  const get = (i: number, k: string) => String(formData.get(`m${i}_${k}`) ?? "").trim();
  const members: BoardMember[] = [];
  for (let i = 0; i < BOARD_MAX_MEMBERS; i++) {
    if (!get(i, "name")) continue;
    for (const k of ["photoUrl", "linkedinUrl"]) {
      if (get(i, k) && !/^https:\/\//.test(get(i, k))) {
        redirect(`${PAGE}?err=` + encodeURIComponent(`${get(i, "name")}: the photo and LinkedIn links must start with https://`));
      }
    }
    members.push({
      name: get(i, "name"),
      role: get(i, "role"),
      credentials: get(i, "credentials"),
      summary: get(i, "summary"),
      photoUrl: get(i, "photoUrl"),
      linkedinUrl: get(i, "linkedinUrl"),
      boards: BOARDS.map((b) => b.key).filter((k) => formData.get(`m${i}_board_${k}`) === "on"),
    });
  }
  if (!members.length) redirect(`${PAGE}?err=` + encodeURIComponent("Keep at least one board member."));
  const empty = BOARDS.find((b) => !members.some((m) => m.boards.includes(b.key)));
  if (empty) redirect(`${PAGE}?err=` + encodeURIComponent(`The ${empty.name} needs at least one member.`));
  await saveBoardMembers(members);
  revalidatePath("/academic-and-examination-board");
  redirect(`${PAGE}?msg=` + encodeURIComponent("Board members saved."));
}

export default async function BoardsPage({ searchParams }: { searchParams: Promise<{ msg?: string; err?: string }> }) {
  await requireStaff(["admin", "principal"]);
  const { msg, err } = await searchParams;
  const members = await getBoardMembers();
  const rows = [...members, ...Array.from({ length: Math.max(1, BOARD_MAX_MEMBERS - members.length) }, () => null)].slice(
    0,
    Math.min(BOARD_MAX_MEMBERS, members.length + 1),
  );

  return (
    <div className="max-w-3xl">
      <Notice msg={msg} err={err} />
      <PageHeading
        title="Board Members"
        description="The members of the Academic Board and the Examination Board, as shown on the public Academic and Examination Board page. Keep this list the same as the one registered with the regulator. Tick the boards each member sits on. Clear a name to remove a member."
      />
      <form action={save} className="space-y-6">
        {rows.map((m, i) => (
          <fieldset key={i} className="glass p-6 space-y-5">
            <legend className="kicker px-2">{m ? `Member ${i + 1}` : "Add a member"}</legend>
            <div className="flex items-start gap-5">
              {m?.photoUrl ? (
                <img src={m.photoUrl} alt="" className="w-20 h-20 rounded-full object-cover shrink-0" />
              ) : (
                <div className="w-20 h-20 rounded-full shrink-0 grid place-items-center border border-(--color-border) text-xs text-(--color-muted)">
                  No photo
                </div>
              )}
              <div className="grid sm:grid-cols-2 gap-5 flex-1">
                <TextField name={`m${i}_name`} label="Name" defaultValue={m?.name} />
                <TextField name={`m${i}_role`} label="Role on the boards" defaultValue={m?.role} />
              </div>
            </div>
            <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
              <span className="text-(--color-muted)">Sits on:</span>
              {BOARDS.map((b) => (
                <label key={b.key} className="inline-flex items-center gap-2">
                  <input type="checkbox" name={`m${i}_board_${b.key}`} defaultChecked={m ? m.boards.includes(b.key) : true} />
                  {b.name}
                </label>
              ))}
            </div>
            <TextField name={`m${i}_credentials`} label="Qualifications (one line)" defaultValue={m?.credentials} />
            <TextArea name={`m${i}_summary`} label="Brief summary" rows={3} defaultValue={m?.summary} />
            <div className="grid sm:grid-cols-2 gap-5">
              <TextField
                name={`m${i}_photoUrl`}
                label="Profile photo link"
                type="url"
                defaultValue={m?.photoUrl}
                placeholder="https://…/photo.jpg"
                hint="Upload a square photo in Media, then paste its link."
              />
              <TextField
                name={`m${i}_linkedinUrl`}
                label="LinkedIn profile"
                type="url"
                defaultValue={m?.linkedinUrl}
                placeholder="https://www.linkedin.com/in/…"
              />
            </div>
          </fieldset>
        ))}
        <div className="flex items-center gap-4">
          <button className="btn-primary">Save</button>
          <a href="/academic-and-examination-board.html" target="_blank" rel="noopener noreferrer" className="text-sm text-(--color-cyan) hover:underline">
            View the public page ↗
          </a>
        </div>
      </form>
    </div>
  );
}

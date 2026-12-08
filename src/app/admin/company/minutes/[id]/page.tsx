/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { boardMinutes, type MinuteItem } from "@/db/schema";
import { requireStaff } from "@/lib/admin-role";
import { validateSignature } from "@/lib/attendance";
import { BOARD_LABEL, isBoardKind, isDay, MAX_ITEMS } from "@/lib/board-minutes";
import { readSettings } from "@/lib/staff-settings";
import { Notice } from "@/components/admin/StaffForm";
import { PrintButton } from "@/components/portal/PrintButton";
import { SignaturePad } from "@/components/portal/SignaturePad";

export const dynamic = "force-dynamic";

const LIST = "/admin/company/minutes";
const str = (f: FormData, k: string, max: number) => String(f.get(k) ?? "").trim().slice(0, max);
const longDate = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
const lines = (t: string | null) => (t ?? "").split("\n").map((l) => l.trim()).filter(Boolean);

async function save(formData: FormData) {
  "use server";
  await requireStaff(["admin", "principal"]);
  const id = Number(formData.get("id"));
  const page = `${LIST}/${id}`;
  const meetingDate = str(formData, "meetingDate", 10);
  if (!isDay(meetingDate)) redirect(`${page}?err=${encodeURIComponent("Enter the meeting date.")}`);
  const items: MinuteItem[] = [];
  for (let i = 0; i < MAX_ITEMS; i++) {
    const title = str(formData, `i${i}_title`, 300);
    const discussion = str(formData, `i${i}_discussion`, 6000);
    if (!title && !discussion) continue;
    items.push({ title, discussion, action: str(formData, `i${i}_action`, 1000), owner: str(formData, `i${i}_owner`, 120), due: str(formData, `i${i}_due`, 60) });
  }
  // Signed minutes are frozen: the update only touches a draft.
  await db
    .update(boardMinutes)
    .set({
      meetingDate,
      startTime: str(formData, "startTime", 5) || null,
      endTime: str(formData, "endTime", 5) || null,
      venue: str(formData, "venue", 255) || null,
      chair: str(formData, "chair", 255) || null,
      attendees: str(formData, "attendees", 4000) || null,
      absent: str(formData, "absent", 2000) || null,
      items,
      updatedAt: new Date(),
    })
    .where(and(eq(boardMinutes.id, id), eq(boardMinutes.status, "draft")));
  redirect(`${page}?msg=${encodeURIComponent("Minutes saved.")}`);
}

async function sign(formData: FormData) {
  "use server";
  // The minutes are signed by the Principal (who chairs the boards).
  const session = await requireStaff(["principal"]);
  const id = Number(formData.get("id"));
  const page = `${LIST}/${id}`;
  if (!session.roles.includes("principal")) redirect(`${page}?err=${encodeURIComponent("Only the Principal can sign the minutes.")}`);
  const image = validateSignature(formData.get("signature"));
  if (!image) redirect(`${page}?err=${encodeURIComponent("We could not read the signature. Please sign again inside the box.")}#sign`);
  const s = await readSettings(["principal_title"] as const);
  await db
    .update(boardMinutes)
    .set({
      status: "signed",
      signature: image,
      signedName: session.name,
      signedTitle: s.principal_title || "Principal",
      signedAt: new Date(),
      signedById: Number(session.id),
      updatedAt: new Date(),
    })
    .where(and(eq(boardMinutes.id, id), eq(boardMinutes.status, "draft")));
  redirect(`${page}?msg=${encodeURIComponent("Minutes signed. They can no longer be edited.")}`);
}

async function remove(formData: FormData) {
  "use server";
  await requireStaff(["admin", "principal"]);
  const id = Number(formData.get("id"));
  await db.delete(boardMinutes).where(and(eq(boardMinutes.id, id), eq(boardMinutes.status, "draft")));
  redirect(`${LIST}?msg=${encodeURIComponent("Draft deleted.")}`);
}

export default async function MinutePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ msg?: string; err?: string; edit?: string }>;
}) {
  const session = await requireStaff(["admin", "principal"]);
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const sp = await searchParams;
  const [[m], company] = await Promise.all([
    db.select().from(boardMinutes).where(eq(boardMinutes.id, id)).limit(1),
    readSettings(["company_name"] as const),
  ]);
  if (!m) notFound();
  const draft = m.status === "draft";
  const editing = draft && sp.edit === "1";
  const board = BOARD_LABEL[isBoardKind(m.board) ? m.board : "joint"];
  const isPrincipal = session.roles.includes("principal");
  const field = "w-full px-3 py-2.5 rounded-lg border border-(--color-border) bg-(--ui-field)";
  const itemRows = editing ? [...m.items, { title: "", discussion: "", action: "", owner: "", due: "" }].slice(0, MAX_ITEMS) : m.items;

  return (
    <div className="space-y-6">
      <div className="print:hidden space-y-4">
        <Notice msg={sp.msg} err={sp.err} />
        <div className="flex flex-wrap items-center gap-3">
          <Link href={LIST} className="text-sm text-(--color-cyan) hover:underline">
            ← All minutes
          </Link>
          <span className="font-mono text-sm">{m.refNo}</span>
          <span className="text-sm text-(--color-muted)">{draft ? "Draft: not signed yet" : `Signed by ${m.signedName}`}</span>
          <div className="ml-auto flex flex-wrap gap-2">
            {draft && !editing && (
              <Link href={`${LIST}/${id}?edit=1`} className="portal-btn-ghost">
                Edit
              </Link>
            )}
            {editing && (
              <Link href={`${LIST}/${id}`} className="portal-btn-ghost">
                Cancel editing
              </Link>
            )}
            {!editing && <PrintButton label="Download PDF (print)" />}
          </div>
        </div>
        {!editing && (
          <p className="text-xs text-(--color-muted)">
            &ldquo;Download PDF&rdquo; opens the print window: choose &ldquo;Save as PDF&rdquo; as the printer.
          </p>
        )}
      </div>

      {editing ? (
        <form action={save} className="space-y-6 max-w-4xl">
          <input type="hidden" name="id" value={id} />
          <div className="glass p-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            <label className="block"><span className="kicker block mb-2">Meeting date</span><input type="date" name="meetingDate" required defaultValue={m.meetingDate} className={field} /></label>
            <label className="block"><span className="kicker block mb-2">Starts</span><input type="time" name="startTime" defaultValue={m.startTime ?? ""} className={field} /></label>
            <label className="block"><span className="kicker block mb-2">Ends</span><input type="time" name="endTime" defaultValue={m.endTime ?? ""} className={field} /></label>
            <label className="block"><span className="kicker block mb-2">Venue</span><input name="venue" defaultValue={m.venue ?? ""} maxLength={255} className={field} /></label>
            <label className="block sm:col-span-2 lg:col-span-4"><span className="kicker block mb-2">Chairperson</span><input name="chair" defaultValue={m.chair ?? ""} maxLength={255} className={field} /></label>
            <label className="block sm:col-span-2"><span className="kicker block mb-2">Present (one per line)</span><textarea name="attendees" rows={4} defaultValue={m.attendees ?? ""} className={field} /></label>
            <label className="block sm:col-span-2"><span className="kicker block mb-2">Absent with apologies (one per line)</span><textarea name="absent" rows={4} defaultValue={m.absent ?? ""} className={field} /></label>
          </div>
          {itemRows.map((it, i) => (
            <fieldset key={i} className="glass p-6 grid gap-4">
              <legend className="kicker px-2">{i < m.items.length ? `Item ${i + 1}` : "Add an item"}</legend>
              <label className="block"><span className="kicker block mb-2">Agenda item</span><input name={`i${i}_title`} defaultValue={it.title} maxLength={300} className={field} /></label>
              <label className="block"><span className="kicker block mb-2">Discussion and decision</span><textarea name={`i${i}_discussion`} rows={4} defaultValue={it.discussion} className={field} /></label>
              <div className="grid gap-4 sm:grid-cols-[1fr_12rem_10rem]">
                <label className="block"><span className="kicker block mb-2">Follow-up action</span><input name={`i${i}_action`} defaultValue={it.action} maxLength={1000} className={field} /></label>
                <label className="block"><span className="kicker block mb-2">By whom</span><input name={`i${i}_owner`} defaultValue={it.owner} maxLength={120} className={field} /></label>
                <label className="block"><span className="kicker block mb-2">By when</span><input name={`i${i}_due`} defaultValue={it.due} maxLength={60} className={field} /></label>
              </div>
            </fieldset>
          ))}
          <p className="text-xs text-(--color-muted)">Clear an item&apos;s title and discussion to remove it.</p>
          <button className="btn-primary">Save minutes</button>
        </form>
      ) : (
        <>
          <article className="minutes-sheet relative mx-auto w-full max-w-[210mm] bg-[#fff] text-[#111] shadow-lg print:shadow-none px-[18mm] py-[16mm] text-[11pt] leading-[1.5]">
            <header className="text-center mb-6">
              <p className="font-bold text-[13pt]">{company.company_name || "Tertiary Infotech Academy Pte. Ltd."}</p>
              <h1 className="font-bold text-[14pt] mt-2 uppercase">Minutes of Meeting</h1>
              <p className="mt-1">{board}</p>
            </header>
            <table className="w-full mb-5 text-[10.5pt]">
              <tbody>
                {[
                  ["Reference", m.refNo],
                  ["Date", longDate(m.meetingDate)],
                  ["Time", m.startTime ? `${m.startTime}${m.endTime ? ` to ${m.endTime}` : ""} (Singapore time)` : ""],
                  ["Venue", m.venue ?? ""],
                  ["Chairperson", m.chair ?? ""],
                  ["Present", lines(m.attendees).join(", ")],
                  ["Absent with apologies", lines(m.absent).join(", ") || "None"],
                ]
                  .filter(([, v]) => v)
                  .map(([k, v]) => (
                    <tr key={k}>
                      <th className="text-left align-top font-semibold w-[45mm] py-0.5 pr-3">{k}</th>
                      <td className="align-top py-0.5">{v}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
            <table className="w-full border-collapse text-[10.5pt]">
              <thead>
                <tr>
                  {["S/No", "Discussion item", "Follow-up action", "By whom", "By when"].map((h) => (
                    <th key={h} className="border border-[#333] bg-[#eee] px-2 py-1.5 text-left font-semibold">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {m.items.map((it, i) => (
                  <tr key={i}>
                    <td className="border border-[#333] px-2 py-1.5 align-top w-[12mm]">{i + 1}</td>
                    <td className="border border-[#333] px-2 py-1.5 align-top">
                      <p className="font-semibold">{it.title}</p>
                      <p className="whitespace-pre-line">{it.discussion}</p>
                    </td>
                    <td className="border border-[#333] px-2 py-1.5 align-top w-[36mm] whitespace-pre-line">{it.action || "Nil"}</td>
                    <td className="border border-[#333] px-2 py-1.5 align-top w-[24mm]">{it.owner}</td>
                    <td className="border border-[#333] px-2 py-1.5 align-top w-[22mm]">{it.due}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <footer className="mt-10 break-inside-avoid">
              <p className="mb-2">Confirmed as a true record of the meeting:</p>
              {m.signature ? (
                <img src={m.signature} alt={`Signature of ${m.signedName}`} className="h-[22mm] w-auto" />
              ) : (
                <div className="h-[22mm]" />
              )}
              <div className="border-t border-[#333] w-[75mm] pt-1">
                <p className="font-semibold">{m.signedName ?? m.chair ?? ""}</p>
                <p>{m.signedTitle ?? "Chairperson"}</p>
                <p>
                  Date:{" "}
                  {m.signedAt
                    ? m.signedAt.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Singapore" })
                    : ""}
                </p>
              </div>
            </footer>
          </article>

          {draft && (
            <section id="sign" className="glass p-6 max-w-2xl print:hidden grid gap-3">
              <h2 className="text-lg font-bold">Sign the minutes</h2>
              {isPrincipal ? (
                <form action={sign} className="grid gap-3">
                  <input type="hidden" name="id" value={id} />
                  <p className="text-sm text-(--color-muted)">
                    Signing as <strong className="text-(--color-text)">{session.name}</strong>. Your signature and today&apos;s date are placed on the minutes,
                    which can then no longer be edited.
                  </p>
                  <SignaturePad submitLabel="Sign the minutes" />
                </form>
              ) : (
                <p className="text-sm text-(--color-muted)">The Principal signs the minutes. Sign in as the Principal to sign this set.</p>
              )}
              <form action={remove} className="pt-2">
                <input type="hidden" name="id" value={id} />
                <button className="text-sm text-(--ui-bad) hover:underline min-h-9">Delete this draft</button>
              </form>
            </section>
          )}
        </>
      )}
    </div>
  );
}

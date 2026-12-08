import Link from "next/link";
import { redirect } from "next/navigation";
import { desc } from "drizzle-orm";
import { db } from "@/db";
import { boardMinutes } from "@/db/schema";
import { requireStaff } from "@/lib/admin-role";
import { BOARD_LABEL, defaultPeople, defaultPeriodStart, draftItems, isBoardKind, isDay, nextRefNo, type BoardKind } from "@/lib/board-minutes";
import { todaySgt } from "@/lib/lms";
import { Notice, PageHeading, StatusPill } from "@/components/admin/StaffForm";

export const dynamic = "force-dynamic";

const PAGE = "/admin/company/minutes";
const fail = (m: string): never => redirect(`${PAGE}?err=${encodeURIComponent(m)}`);

async function generate(formData: FormData) {
  "use server";
  const session = await requireStaff(["admin", "principal"]);
  const board = String(formData.get("board") ?? "");
  const meetingDate = String(formData.get("meetingDate") ?? "");
  if (!isBoardKind(board)) fail("Choose which board met.");
  if (!isDay(meetingDate)) fail("Enter the meeting date.");
  const kind = board as BoardKind;
  let from = String(formData.get("from") ?? "");
  let to = String(formData.get("to") ?? "");
  if (!isDay(to)) to = meetingDate;
  if (!isDay(from)) from = await defaultPeriodStart(kind, meetingDate);
  if (from > to) fail("The period must start before it ends.");

  const [items, people, refNo] = await Promise.all([draftItems(kind, from, to), defaultPeople(), nextRefNo(meetingDate)]);
  const [row] = await db
    .insert(boardMinutes)
    .values({
      refNo,
      board: kind,
      meetingDate,
      startTime: String(formData.get("startTime") ?? "").slice(0, 5) || null,
      endTime: String(formData.get("endTime") ?? "").slice(0, 5) || null,
      venue: String(formData.get("venue") ?? "").trim().slice(0, 255) || null,
      chair: people.chair,
      attendees: people.attendees,
      items,
      createdById: Number(session.id),
    })
    .returning({ id: boardMinutes.id });
  redirect(`${PAGE}/${row.id}?msg=${encodeURIComponent("Draft minutes generated. Review each item, then sign.")}`);
}

export default async function MinutesPage({ searchParams }: { searchParams: Promise<{ msg?: string; err?: string }> }) {
  await requireStaff(["admin", "principal"]);
  const { msg, err } = await searchParams;
  const rows = await db.select().from(boardMinutes).orderBy(desc(boardMinutes.meetingDate), desc(boardMinutes.id));
  const today = todaySgt();
  const field = "w-full px-3 py-2.5 rounded-lg border border-(--color-border) bg-(--ui-field) min-h-11";

  return (
    <div className="max-w-5xl space-y-8">
      <Notice msg={msg} err={err} />
      <PageHeading
        title="Board Minutes"
        description="Minutes of the Academic Board and the Examination Board. Generate a draft from the LMS records of a period, edit it, have the Principal sign it, then print or save it as a PDF."
      />

      <form action={generate} className="glass p-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4 items-end">
        <label className="block lg:col-span-2">
          <span className="kicker block mb-2">Board</span>
          <select name="board" defaultValue="joint" className={field}>
            <option value="joint">{BOARD_LABEL.joint} (joint meeting)</option>
            <option value="academic">{BOARD_LABEL.academic}</option>
            <option value="examination">{BOARD_LABEL.examination}</option>
          </select>
        </label>
        <label className="block">
          <span className="kicker block mb-2">Meeting date</span>
          <input type="date" name="meetingDate" required defaultValue={today} className={field} />
        </label>
        <label className="block">
          <span className="kicker block mb-2">Venue</span>
          <input name="venue" maxLength={255} placeholder="e.g. Online (Zoom)" className={field} />
        </label>
        <label className="block">
          <span className="kicker block mb-2">Starts</span>
          <input type="time" name="startTime" defaultValue="10:00" className={field} />
        </label>
        <label className="block">
          <span className="kicker block mb-2">Ends</span>
          <input type="time" name="endTime" defaultValue="11:30" className={field} />
        </label>
        <label className="block">
          <span className="kicker block mb-2">Period reviewed from</span>
          <input type="date" name="from" className={field} />
        </label>
        <label className="block">
          <span className="kicker block mb-2">To</span>
          <input type="date" name="to" className={field} />
        </label>
        <p className="text-xs text-(--color-muted) sm:col-span-2 lg:col-span-3">
          Leave the period empty to review everything since this board&apos;s last meeting (or the last 3 months for a first meeting) up to the meeting date.
        </p>
        <button className="btn-primary justify-center">Generate minutes</button>
      </form>

      <section className="glass overflow-hidden">
        {rows.length === 0 ? (
          <p className="p-6 text-(--color-muted)">No minutes yet. Generate the first set above.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left border-b border-(--color-border)">
                  <th className="px-5 py-3">Reference</th>
                  <th className="px-5 py-3">Board</th>
                  <th className="px-5 py-3">Meeting date</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Signed by</th>
                  <th className="px-5 py-3"><span className="sr-only">Open</span></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-b border-(--color-border) last:border-0">
                    <td className="px-5 py-3 font-mono">{r.refNo}</td>
                    <td className="px-5 py-3">{BOARD_LABEL[isBoardKind(r.board) ? r.board : "joint"]}</td>
                    <td className="px-5 py-3 whitespace-nowrap">{r.meetingDate}</td>
                    <td className="px-5 py-3">
                      <StatusPill tone={r.status === "signed" ? "ok" : "warn"}>{r.status === "signed" ? "Signed" : "Draft"}</StatusPill>
                    </td>
                    <td className="px-5 py-3">{r.signedName ?? "Not signed"}</td>
                    <td className="px-5 py-3 text-right">
                      <Link href={`${PAGE}/${r.id}`} className="text-(--color-cyan) hover:underline">
                        Open
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

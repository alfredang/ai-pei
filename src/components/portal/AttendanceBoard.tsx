"use client";

/**
 * The teacher's attendance table, as on ai-mms: Present or Absent (with a reason)
 * per student, bulk marking, counters and rate cards, signatures that enlarge,
 * and walk-ins. Marks change on screen until "Save Attendance". The table
 * re-reads check-ins every 20 seconds while nothing is unsaved.
 */
import { useRouter } from "next/navigation";
import { startTransition, useEffect, useRef, useState } from "react";
import { SignaturePad } from "@/components/portal/SignaturePad";

export type BoardSignature = { image: string; who: string; at: string; capturedBy: string | null };
export type BoardRow = {
  userId: number;
  name: string;
  email: string;
  phone: string | null;
  walkin: boolean;
  present: boolean;
  reason: string;
  checkedIn: boolean; // marked by the student's own check-in
  seen: string; // when the stored mark was last written, to spot a later check-in on save
  signature: BoardSignature | null;
};

type Action = (data: FormData) => Promise<void>;

const dialogClass = "m-auto w-[min(94vw,28rem)] rounded-xl border border-(--color-border) bg-(--color-bg-elevated) text-(--color-text) p-5 backdrop:bg-black/60";

export function AttendanceBoard({
  sessionId,
  heading,
  dayName,
  rows,
  save,
  add,
  remove,
}: {
  sessionId: number;
  heading: string;
  dayName: string;
  rows: BoardRow[];
  save: Action;
  add: Action;
  remove: Action;
}) {
  const router = useRouter();
  // Unsaved changes only, laid over the stored marks: an unedited row always shows what is stored.
  const [edits, setEdits] = useState<Record<number, Partial<BoardRow>>>({});
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [zoom, setZoom] = useState<BoardSignature | null>(null);
  const zoomRef = useRef<HTMLDialogElement>(null);
  const addRef = useRef<HTMLDialogElement>(null);
  const removeRef = useRef<HTMLFormElement>(null);
  const marks = rows.map((r) => ({ ...r, ...edits[r.userId] }));
  const dirty = Object.keys(edits).length > 0;
  const chosen = new Set(marks.filter((r) => picked.has(r.userId)).map((r) => r.userId));

  useEffect(() => {
    if (dirty) return;
    const t = setInterval(() => document.visibilityState === "visible" && !document.querySelector("dialog[open]") && router.refresh(), 20_000);
    return () => clearInterval(t);
  }, [dirty, router]);

  function change(ids: Iterable<number>, patch: Partial<BoardRow>) {
    setEdits((old) => {
      const next = { ...old };
      for (const id of ids) next[id] = { ...next[id], ...patch };
      return next;
    });
  }

  function refresh() {
    if (dirty && !window.confirm("You have unsaved attendance changes. Refresh and discard them?")) return;
    setEdits({});
    router.refresh();
  }

  const total = marks.length;
  const present = marks.filter((r) => r.present).length;
  const rate = total ? Math.round((present / total) * 100) : 0;
  const rateClass = rate >= 75 ? "status-ok" : rate >= 50 ? "status-warn" : "status-bad";

  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-3 gap-3">
        {[
          { value: String(total), label: "No. of Students", cls: "" },
          { value: String(present), label: `Present · ${dayName}`, cls: "status-ok" },
          { value: `${rate}%`, label: "Attendance Rate", cls: rateClass },
        ].map((card) => (
          <div key={card.label} className="portal-panel p-3 text-center">
            <div className={`font-display text-2xl font-bold tabular-nums ${card.cls}`}>{card.value}</div>
            <div className="text-xs text-(--color-muted)">{card.label}</div>
          </div>
        ))}
      </div>

      <section className="portal-panel overflow-hidden">
        <div className="px-5 py-3 border-b border-(--color-border) flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg font-semibold">{heading}</h2>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-(--color-muted)" aria-live="polite">{dirty ? "Unsaved changes" : "Updates every 20 seconds"}</span>
            <button type="button" className="portal-btn-ghost" onClick={refresh}>Refresh</button>
            <button type="button" className="portal-btn-ghost" onClick={() => addRef.current?.showModal()}>+ Add Student</button>
          </div>
        </div>
        <div className="px-5 py-2 border-b border-(--color-border) flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm">
            <span className="mr-3">Present <strong className="tabular-nums">{present}</strong></span>
            <span className="mr-3">Absent <strong className="tabular-nums">{total - present}</strong></span>
            <span className="mr-3">Total <strong className="tabular-nums">{total}</strong></span>
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="portal-btn-ghost" disabled={!chosen.size} onClick={() => change(chosen, { present: true, reason: "" })}>
              Mark Present{chosen.size ? ` (${chosen.size})` : ""}
            </button>
            <button type="button" className="portal-btn-ghost" disabled={!chosen.size} onClick={() => change(chosen, { present: false })}>
              Mark Absent{chosen.size ? ` (${chosen.size})` : ""}
            </button>
            <button type="button" className="portal-btn-ghost" disabled={!total} onClick={() => change(marks.map((r) => r.userId), { present: true, reason: "" })}>
              All Present
            </button>
          </div>
        </div>

        {total === 0 ? (
          <p className="p-5 text-(--color-muted)">No students are enrolled. Use “+ Add Student”.</p>
        ) : (
          <form
            onSubmit={(e) => {
              // Sent by hand: React's form reset would untick the boxes on screen.
              e.preventDefault();
              const data = new FormData(e.currentTarget);
              startTransition(async () => {
                setEdits({});
                await save(data);
              });
            }}
          >
            <input type="hidden" name="sessionId" value={sessionId} />
            <div className="overflow-x-auto">
              <table className="portal-table">
                <thead>
                  <tr>
                    <th>
                      <input
                        type="checkbox"
                        aria-label="Select all students"
                        className="w-4 h-4 accent-[#047857]"
                        checked={chosen.size === total}
                        onChange={(e) => setPicked(e.target.checked ? new Set(marks.map((r) => r.userId)) : new Set())}
                      />
                    </th>
                    <th>#</th><th>Student</th><th>Email</th><th>Attendance</th><th>Reason of absence</th><th />
                  </tr>
                </thead>
                <tbody>
                  {marks.map((r, i) => (
                    <tr key={r.userId}>
                      <td>
                        <input
                          type="checkbox"
                          aria-label={`Select ${r.name}`}
                          className="w-4 h-4 accent-[#047857]"
                          checked={picked.has(r.userId)}
                          onChange={(e) => {
                            const next = new Set(picked);
                            if (e.target.checked) next.add(r.userId);
                            else next.delete(r.userId);
                            setPicked(next);
                          }}
                        />
                      </td>
                      <td className="text-(--color-muted)">{i + 1}</td>
                      <td>
                        <span className="font-semibold">{r.name}</span>
                        {r.walkin && <span className="ml-2 text-xs font-bold uppercase status-info">Walk-in</span>}
                        {r.checkedIn && <div className="text-xs text-(--color-cyan)">Checked in by student</div>}
                      </td>
                      <td className="text-sm">
                        {r.email}
                        {r.phone && <div className="text-xs text-(--color-muted)">{r.phone}</div>}
                      </td>
                      <td>
                        <input type="hidden" name={`att_${r.userId}`} value={r.present ? "present" : "absent"} />
                        <input type="hidden" name={`seen_${r.userId}`} value={r.seen} />
                        <div className="flex items-center gap-3">
                          <label className="inline-flex items-center gap-2 min-h-[36px] cursor-pointer">
                            <input
                              type="checkbox"
                              className="w-4 h-4 accent-[#047857]"
                              aria-label={`${r.name} present`}
                              checked={r.present}
                              onChange={(e) => change([r.userId], e.target.checked ? { present: true, reason: "" } : { present: false })}
                            />
                            <span className={`w-16 font-semibold ${r.present ? "status-ok" : "status-bad"}`}>{r.present ? "Present" : "Absent"}</span>
                          </label>
                          {r.signature && (
                            <button
                              type="button"
                              title="Enlarge the signature"
                              onClick={() => {
                                setZoom(r.signature);
                                zoomRef.current?.showModal();
                              }}
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={r.signature.image} alt={`Signature of ${r.name}`} className="h-9 w-auto max-w-[8rem] bg-[#fff] rounded border border-(--color-border)" />
                            </button>
                          )}
                        </div>
                      </td>
                      <td>
                        {!r.present && (
                          <input
                            name={`reason_${r.userId}`}
                            aria-label={`Reason of absence for ${r.name}`}
                            value={r.reason}
                            onChange={(e) => change([r.userId], { reason: e.target.value })}
                            maxLength={255}
                            placeholder="Enter reason..."
                            className="portal-input min-w-[10rem]"
                          />
                        )}
                      </td>
                      <td>
                        {r.walkin && (
                          <button
                            type="button"
                            className="portal-btn-ghost"
                            onClick={() => {
                              const form = removeRef.current;
                              if (!form || !window.confirm(`Remove ${r.name} from this class's attendance?`)) return;
                              (form.elements.namedItem("userId") as HTMLInputElement).value = String(r.userId);
                              form.requestSubmit();
                            }}
                          >
                            Remove
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="px-5 py-3 border-t border-(--color-border) flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-(--color-muted)">Saving records every student shown: those not ticked are saved as Absent.</p>
              <button className="portal-btn-sm">Save Attendance</button>
            </div>
          </form>
        )}
      </section>

      <form ref={removeRef} action={remove} className="hidden">
        <input type="hidden" name="sessionId" value={sessionId} />
        <input type="hidden" name="userId" />
      </form>

      <dialog ref={addRef} className={dialogClass}>
        <form
          action={async (data) => {
            addRef.current?.close();
            await add(data);
          }}
          className="grid gap-3"
        >
          <h2 className="font-display text-lg font-semibold">Add a walk-in student</h2>
          <p className="text-sm text-(--color-muted)">For someone attending who is not enrolled. They are recorded on attendance only and get no LMS access.</p>
          <input type="hidden" name="sessionId" value={sessionId} />
          <div>
            <label htmlFor="walkin-name" className="portal-label">Name</label>
            <input id="walkin-name" name="name" required minLength={2} maxLength={200} className="portal-input" />
          </div>
          <div>
            <label htmlFor="walkin-email" className="portal-label">Email</label>
            <input id="walkin-email" name="email" type="email" required maxLength={255} className="portal-input" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" className="portal-btn-ghost" onClick={() => addRef.current?.close()}>Cancel</button>
            <button className="portal-btn-sm">Add Student</button>
          </div>
        </form>
      </dialog>

      <dialog ref={zoomRef} className={dialogClass} onClick={() => zoomRef.current?.close()}>
        {zoom && (
          <figure className="grid gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={zoom.image} alt={`Signature of ${zoom.who}`} className="w-full bg-[#fff] rounded-lg border border-(--color-border)" />
            <figcaption className="text-sm">
              Signed by {zoom.who} on {zoom.at}
              {zoom.capturedBy ? ` (on ${zoom.capturedBy}'s phone)` : ""}
            </figcaption>
            <button type="button" className="portal-btn-ghost justify-center">Close</button>
          </figure>
        )}
      </dialog>
    </div>
  );
}

/** "Sign as Teacher" / "Sign again": the teacher's signature for a session, in a pop-up. */
export function TeacherSign({ sessionId, signed, future, sign }: { sessionId: number; signed: boolean; future: boolean; sign: Action }) {
  const ref = useRef<HTMLDialogElement | null>(null);
  const [open, setOpen] = useState(false);
  // Opened as the element appears, so the pad inside is measured at its real size.
  const show = (d: HTMLDialogElement | null) => {
    ref.current = d;
    if (d && !d.open) d.showModal();
  };

  return (
    <div className="grid gap-2 justify-items-start">
      <button
        type="button"
        className="portal-btn-sm"
        disabled={future}
        onClick={() => setOpen(true)}
      >
        {signed ? "Sign again" : "Sign as Teacher"}
      </button>
      {future && <p className="text-sm status-warn">You can sign only for today&apos;s or past sessions.</p>}
      {open && (
        <dialog ref={show} className={dialogClass} onClose={() => setOpen(false)}>
          <form
            action={async (data) => {
              ref.current?.close();
              await sign(data);
            }}
            className="grid gap-3"
          >
            <h2 className="font-display text-lg font-semibold">Teacher signature</h2>
            <p className="text-sm text-(--color-muted)">I certify that the students marked present attended this session.</p>
            <input type="hidden" name="sessionId" value={sessionId} />
            <SignaturePad submitLabel="Save signature" />
            <button type="button" className="portal-btn-ghost justify-center" onClick={() => ref.current?.close()}>Cancel</button>
          </form>
        </dialog>
      )}
    </div>
  );
}

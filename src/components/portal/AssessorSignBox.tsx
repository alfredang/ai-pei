"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { SignaturePad } from "./SignaturePad";

type Action = (data: FormData) => Promise<void>;

/**
 * The assessor's sign-off box on the Grading Roster. Ticking it stamps the
 * assessor's saved signature on the student's submitted exams; the first time,
 * the signature is drawn here and saved. Unticking removes it.
 */
export function AssessorSignBox({ userId, student, signed, disabled, hasSignature, sign }: { userId: number; student: string; signed: boolean; disabled: boolean; hasSignature: boolean; sign: Action }) {
  const ref = useRef<HTMLDialogElement | null>(null);
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  // Opened as the element appears, so the pad inside is measured at its real size.
  const show = (d: HTMLDialogElement | null) => {
    ref.current = d;
    if (d && !d.open) d.showModal();
  };
  const send = (data: FormData) => start(() => sign(data));

  function toggle(on: boolean) {
    if (on && !hasSignature) return setOpen(true);
    if (!on && !window.confirm(`Remove your signature from ${student}'s exams?`)) return;
    const data = new FormData();
    data.set("userId", String(userId));
    data.set("signed", on ? "1" : "0");
    send(data);
  }

  return (
    <>
      <input
        type="checkbox"
        className="h-5 w-5 cursor-pointer accent-(--ui-btn) disabled:cursor-not-allowed"
        checked={signed}
        disabled={disabled || pending}
        onChange={(e) => toggle(e.target.checked)}
        aria-label={`Assessor sign for ${student}`}
        title={disabled ? "Nothing submitted yet" : signed ? "Signed" : "Sign as assessor"}
      />
      {open && (
        <dialog ref={show} className="m-auto w-[min(92vw,30rem)] rounded-xl border border-(--color-border) bg-(--color-bg-elevated) p-5 text-left font-normal normal-case whitespace-normal text-(--color-text) backdrop:bg-black/50" onClose={() => setOpen(false)}>
          <form
            action={(data) => {
              ref.current?.close();
              send(data);
            }}
            className="grid grid-cols-[minmax(0,1fr)] gap-3"
          >
            <h2 className="font-display text-lg font-semibold">Assessor signature</h2>
            <p className="text-sm text-(--color-muted)">I confirm that I assessed {student}&apos;s submitted exams. Your signature is saved, so you draw it only once.</p>
            <input type="hidden" name="userId" value={userId} />
            <input type="hidden" name="signed" value="1" />
            <SignaturePad submitLabel="Save and sign" />
            <button type="button" className="portal-btn-ghost justify-center" onClick={() => ref.current?.close()}>Cancel</button>
          </form>
        </dialog>
      )}
    </>
  );
}

/** Reads the page again every 20 s, so new submissions tick themselves. */
export function AutoRefresh() {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => document.visibilityState === "visible" && router.refresh(), 20_000);
    return () => clearInterval(t);
  }, [router]);
  return null;
}

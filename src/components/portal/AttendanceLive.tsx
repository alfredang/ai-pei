"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

/**
 * Keeps the teacher's attendance table current while students check in: it
 * reloads the marks every 20 seconds until the teacher starts changing a mark
 * (so nothing typed is lost), and offers "Refresh" and "Mark all present".
 */
export function AttendanceLive() {
  const router = useRouter();
  const ref = useRef<HTMLDivElement>(null);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    const form = ref.current?.closest("form");
    if (!form) return;
    const onChange = () => setDirty(true);
    form.addEventListener("change", onChange);
    return () => form.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    if (dirty) return;
    const t = setInterval(() => document.visibilityState === "visible" && router.refresh(), 20_000);
    return () => clearInterval(t);
  }, [dirty, router]);

  function allPresent() {
    const form = ref.current?.closest("form");
    form?.querySelectorAll<HTMLInputElement>('input[type="radio"][value="present"]').forEach((r) => {
      // Leave a mark that is already set (late, absent, excused) as it is.
      const set = form.querySelector<HTMLInputElement>(`input[type="radio"][name="${r.name}"]:checked`);
      if (!set) r.checked = true;
    });
    setDirty(true);
  }

  return (
    <div ref={ref} className="flex flex-wrap items-center gap-2">
      <span className="text-xs text-(--color-muted)" aria-live="polite">
        {dirty ? "Unsaved changes" : "Updates every 20 seconds"}
      </span>
      <button type="button" className="portal-btn-ghost" onClick={() => router.refresh()}>
        Refresh
      </button>
      <button type="button" className="portal-btn-ghost" onClick={allPresent}>
        Mark unmarked as present
      </button>
    </div>
  );
}

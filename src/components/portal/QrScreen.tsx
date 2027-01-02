"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

/** A QR on the teacher's screen: "Full screen" for the room, and (when `refreshMs` is set) the page re-read so the open session stays current. */
export function QrScreen({ children, refreshMs }: { children: React.ReactNode; refreshMs?: number }) {
  const router = useRouter();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!refreshMs) return;
    const t = setInterval(() => document.visibilityState === "visible" && router.refresh(), refreshMs);
    return () => clearInterval(t);
  }, [refreshMs, router]);

  return (
    <div className="grid gap-3 justify-items-center">
      <div ref={ref} className="grid content-center justify-items-center gap-3 bg-(--color-bg) text-(--color-text) p-3 [&:fullscreen]:overflow-auto">
        {children}
      </div>
      <button type="button" className="portal-btn-ghost print:hidden" onClick={() => ref.current?.requestFullscreen?.()}>
        Full screen
      </button>
    </div>
  );
}

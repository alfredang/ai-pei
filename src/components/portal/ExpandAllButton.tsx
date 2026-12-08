"use client";

import { useState } from "react";

/** Opens or closes every <details> inside the element with `data-expand-scope={scope}`. */
export function ExpandAllButton({ scope, label = "modules" }: { scope: string; label?: string }) {
  const [open, setOpen] = useState(false);
  function toggle() {
    const next = !open;
    document.querySelectorAll<HTMLDetailsElement>(`[data-expand-scope="${scope}"] details`).forEach((d) => (d.open = next));
    setOpen(next);
  }
  return (
    <button type="button" onClick={toggle} aria-expanded={open} className="portal-btn-ghost">
      {open ? `Collapse all ${label}` : `Expand all ${label}`}
    </button>
  );
}

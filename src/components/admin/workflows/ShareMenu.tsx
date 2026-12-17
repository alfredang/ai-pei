"use client";

import { useEffect, useRef, useState } from "react";

/** Share this page: copy the link, email it, or send it on WhatsApp (as ai-lms-tms's workflow pages). */
export function ShareMenu({ title }: { title: string }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  const url = () => window.location.href;
  const text = () => `${title}: Agentic Workflow, Tertiary Infotech Academy`;

  return (
    <div ref={ref} className="relative">
      <button type="button" className="admin-btn-ghost" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        Share
      </button>
      {open && (
        <div role="menu" className="wf-menu">
          <button
            type="button"
            role="menuitem"
            onClick={async () => {
              await navigator.clipboard?.writeText(url()).catch(() => undefined);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
          >
            {copied ? "Link copied" : "Copy link"}
          </button>
          <a role="menuitem" href="#" onClick={(e) => { e.preventDefault(); window.location.href = `mailto:?subject=${encodeURIComponent(text())}&body=${encodeURIComponent(url())}`; }}>
            Email
          </a>
          <a role="menuitem" href="#" onClick={(e) => { e.preventDefault(); window.open(`https://wa.me/?text=${encodeURIComponent(`${text()} ${url()}`)}`, "_blank", "noopener,noreferrer"); }}>
            WhatsApp
          </a>
        </div>
      )}
    </div>
  );
}

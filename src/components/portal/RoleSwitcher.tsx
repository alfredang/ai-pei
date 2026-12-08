"use client";

import { useEffect, useRef, useState } from "react";
import { HiCheck, HiChevronDown, HiEye } from "react-icons/hi2";
import { ROLE_LABELS, type Role } from "@/lib/roles";

/**
 * "View as" switcher for users holding more than one role. Each entry is a
 * real view: picking it changes the menu and the landing page.
 */
export function RoleSwitcher({
  roles,
  active,
  compact = false,
  pill = false,
}: {
  roles: Role[];
  active: Role | null;
  compact?: boolean;
  /** The top-bar look: a rounded pill with an eye icon. */
  pill?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<Role | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (roles.length < 2) return null;

  async function pick(role: Role) {
    if (role === active) return setOpen(false);
    setBusy(role);
    setError(null);
    try {
      const res = await fetch("/api/session/role", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Could not switch view.");
      window.location.href = data.redirect;
    } catch (e) {
      setError((e as Error).message);
      setBusy(null);
    }
  }

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        title="View as"
        className={pill ? "role-switch-trigger view-as-pill" : "role-switch-trigger"}
      >
        {pill && <HiEye className="w-4 h-4" aria-hidden />}
        {!compact && <span className={pill ? "role-switch-label hidden md:inline" : "role-switch-label"}>{pill ? "View As:" : "View as"}</span>}
        <span className="font-semibold">{active ? ROLE_LABELS[active] : "Choose"}</span>
        <HiChevronDown className={`w-4 h-4 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
      </button>
      {open && (
        <ul role="listbox" aria-label="View as" className="role-switch-menu">
          {roles.map((r) => (
            <li key={r}>
              <button
                type="button"
                role="option"
                aria-selected={r === active}
                disabled={busy !== null}
                onClick={() => pick(r)}
                className="role-switch-option"
              >
                <span className="w-4">{r === active && <HiCheck className="w-4 h-4" aria-hidden />}</span>
                {ROLE_LABELS[r]}
                {busy === r && <span className="ml-auto text-xs">Switching…</span>}
              </button>
            </li>
          ))}
          {error && <li className="px-3 py-2 text-xs text-red-500">{error}</li>}
        </ul>
      )}
    </div>
  );
}

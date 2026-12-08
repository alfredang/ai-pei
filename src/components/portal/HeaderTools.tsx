"use client";

/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { HiArrowRightOnRectangle, HiMoon, HiSun, HiUserCircle } from "react-icons/hi2";
import { RoleSwitcher } from "./RoleSwitcher";
import { chooseTheme } from "./ThemeSwitcher";
import type { ThemePref } from "@/lib/ui-theme";
import type { Role } from "@/lib/roles";

/** Initials for the avatar, without a title such as Dr or Ms. */
function initialsOf(name: string) {
  return (
    name
      .replace(/^(Dr|Mr|Ms|Mrs|Mdm|Prof)\.?\s+/i, "")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase())
      .join("") || "?"
  );
}

/** Date and time in Singapore, refreshed every 15 seconds. */
function SgtClock() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 15_000);
    return () => clearInterval(t);
  }, []);
  if (!now) return <span className="bo-clock" aria-hidden />;
  const date = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "2-digit", month: "short", timeZone: "Asia/Singapore" }).format(now);
  const time = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Singapore" }).format(now);
  return (
    <span className="bo-clock" title="Singapore time">
      <span>{date.replace(",", "")}</span>
      <strong>{time}</strong>
    </span>
  );
}

/**
 * The right-hand side of the back-office top bar (staff and LMS): theme
 * toggle, "View As" role pill, the person's avatar with its menu, and the clock.
 */
export function HeaderTools({
  theme,
  roles,
  activeRole,
  name,
  photoUrl,
  profileHref,
  loginHref,
}: {
  theme: ThemePref;
  roles: Role[];
  activeRole: Role | null;
  name: string;
  photoUrl: string | null;
  profileHref: string;
  loginHref: string;
}) {
  const [dark, setDark] = useState(theme === "dark");
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  // Follow the theme actually applied (System resolves in the boot script).
  useEffect(() => {
    const el = document.querySelector<HTMLElement>('[data-ui="backend"]');
    if (!el) return;
    const sync = () => setDark(el.dataset.theme === "dark");
    sync();
    const mo = new MutationObserver(sync);
    mo.observe(el, { attributes: true, attributeFilter: ["data-theme"] });
    return () => mo.disconnect();
  }, []);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function signOut() {
    await fetch("/api/session/logout", { method: "POST" });
    window.location.href = loginHref;
  }

  return (
    <div className="bo-tools">
      <button
        type="button"
        className="icon-btn-round"
        onClick={() => chooseTheme(dark ? "light" : "dark")}
        aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}
        title={dark ? "Light theme" : "Dark theme"}
      >
        {dark ? <HiSun className="w-5 h-5" aria-hidden /> : <HiMoon className="w-5 h-5" aria-hidden />}
      </button>
      <RoleSwitcher roles={roles} active={activeRole} pill />
      <div ref={ref} className="relative">
        <button
          type="button"
          className="bo-avatar"
          onClick={() => setOpen((v) => !v)}
          aria-haspopup="menu"
          aria-expanded={open}
          aria-label={`Account menu for ${name}`}
        >
          {photoUrl ? <img src={photoUrl} alt="" /> : <span>{initialsOf(name)}</span>}
        </button>
        {open && (
          <div role="menu" className="role-switch-menu w-60">
            <div className="px-3 py-2 text-sm font-semibold truncate" title={name}>{name}</div>
            <Link role="menuitem" href={profileHref} className="role-switch-option" onClick={() => setOpen(false)}>
              <HiUserCircle className="w-4 h-4" aria-hidden /> My Profile
            </Link>
            <button role="menuitem" type="button" className="role-switch-option" onClick={signOut}>
              <HiArrowRightOnRectangle className="w-4 h-4" aria-hidden /> Sign out
            </button>
          </div>
        )}
      </div>
      <SgtClock />
    </div>
  );
}

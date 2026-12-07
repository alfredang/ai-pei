"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { HiArrowRightOnRectangle, HiBars3, HiXMark } from "react-icons/hi2";
import { RoleSwitcher } from "./RoleSwitcher";
import type { Role } from "@/lib/roles";

const NAV = [
  { href: "/lms", label: "My Classes" },
  { href: "/courses", label: "Browse Courses" },
  { href: "/lms/profile", label: "Profile" },
];

export function PortalHeader({
  brand,
  name,
  roles,
  activeRole,
  isStaff,
}: {
  brand: { shortName: string; logoUrl: string | null };
  name: string;
  roles: Role[];
  activeRole: Role | null;
  isStaff: boolean;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  async function signOut() {
    await fetch("/api/session/logout", { method: "POST" });
    window.location.href = "/learnerlogin";
  }

  const isActive = (href: string) =>
    href === "/lms" ? pathname === "/lms" || pathname.startsWith("/lms/classes") : pathname.startsWith(href);

  return (
    <header className="portal-header">
      <div className="portal-shell flex h-16 items-center gap-3">
        <Link href="/lms" className="flex items-center gap-2 min-w-0">
          {brand.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={brand.logoUrl} alt="" className="w-9 h-9 rounded-md object-contain shrink-0" />
          ) : (
            <span data-theme="dark" className="w-9 h-9 rounded-lg bg-gradient-to-br from-(--color-purple) to-(--color-cyan) grid place-items-center text-xs font-mono font-bold shrink-0">TI</span>
          )}
          <span className="min-w-0">
            <span className="block font-display font-bold leading-tight truncate">{brand.shortName}</span>
            <span className="block text-xs text-(--color-muted) leading-tight">Learning Management System</span>
          </span>
        </Link>

        <nav className="hidden md:flex items-center gap-1 ml-6" aria-label="Portal">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} aria-current={isActive(n.href) ? "page" : undefined} className="portal-nav-link">
              {n.label}
            </Link>
          ))}
          {isStaff && (
            <Link href="/admin" className="portal-nav-link">Staff portal</Link>
          )}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <RoleSwitcher roles={roles} active={activeRole} />
          <span className="hidden lg:block text-sm text-(--color-muted) max-w-[12rem] truncate" title={name}>{name}</span>
          <button type="button" onClick={signOut} className="portal-icon-btn" aria-label="Sign out" title="Sign out">
            <HiArrowRightOnRectangle className="w-5 h-5" />
          </button>
          <button type="button" onClick={() => setOpen((v) => !v)} className="portal-icon-btn md:hidden" aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open}>
            {open ? <HiXMark className="w-5 h-5" /> : <HiBars3 className="w-5 h-5" />}
          </button>
        </div>
      </div>
      {open && (
        <nav className="md:hidden border-t border-(--color-border) portal-shell py-2 grid" aria-label="Portal (mobile)">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} onClick={() => setOpen(false)} aria-current={isActive(n.href) ? "page" : undefined} className="portal-nav-link">
              {n.label}
            </Link>
          ))}
          {isStaff && <Link href="/admin" className="portal-nav-link">Staff portal</Link>}
        </nav>
      )}
    </header>
  );
}

"use client";

/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  HiArrowTopRightOnSquare,
  HiBars3,
  HiOutlineBookOpen,
  HiOutlineChartBar,
  HiOutlineClock,
  HiOutlinePencilSquare,
  HiXMark,
} from "react-icons/hi2";
import { HeaderTools } from "./HeaderTools";
import type { ThemePref } from "@/lib/ui-theme";
import type { Role } from "@/lib/roles";
import { isNavActive, type HeaderIcon } from "@/lib/portal-nav";
import type { MobileAppLinks } from "@/lib/mobile-app-links";
import { AppStoreLinks } from "./AppStoreLinks";

export type HeaderLink = { href: string; label: string; external?: boolean; icon?: HeaderIcon };

const ICONS = { book: HiOutlineBookOpen, timer: HiOutlineClock, whiteboard: HiOutlinePencilSquare, poll: HiOutlineChartBar } as const;

/**
 * The back-office top bar, shared by the staff pages (/admin) and the LMS
 * (/lms): brand on the left, the view's links in the middle, and on the right
 * the theme toggle, "View As", the account avatar and the Singapore clock.
 */
export function PortalHeader({
  brand,
  homeHref,
  nav,
  mobileNav = [],
  name,
  photoUrl,
  roles,
  activeRole,
  theme,
  profileHref,
  loginHref,
  appLinks,
}: {
  brand: { shortName: string; logoUrl: string | null };
  homeHref: string;
  nav: HeaderLink[];
  /** Extra links for the small-screen menu only (the staff sidebar is hidden there). */
  mobileNav?: HeaderLink[];
  name: string;
  photoUrl: string | null;
  roles: Role[];
  activeRole: Role | null;
  theme: ThemePref;
  profileHref: string;
  loginHref: string;
  /** The mobile apps' store links (LMS only): App Store / Google Play pills after the links. */
  appLinks?: MobileAppLinks;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const icon = (n: HeaderLink) => {
    const Icon = n.icon && ICONS[n.icon];
    return Icon ? <Icon className="w-5 h-5" aria-hidden /> : null;
  };

  const link = (n: HeaderLink, onClick?: () => void) =>
    n.external ? (
      <a key={n.href} href={n.href} target="_blank" rel="noopener noreferrer" className="portal-nav-link" onClick={onClick}>
        {icon(n)}
        {n.label}
        {/* Links with an icon (the teacher's tools) show no arrow, as in ai-lms-tms. */}
        {!n.icon && <HiArrowTopRightOnSquare className="w-3.5 h-3.5 opacity-60" aria-hidden />}
        <span className="sr-only"> (opens in a new tab)</span>
      </a>
    ) : (
      <Link
        key={n.href}
        href={n.href}
        onClick={onClick}
        aria-current={n.href.startsWith("/lms") && isNavActive(n.href, pathname) ? "page" : undefined}
        className="portal-nav-link"
      >
        {icon(n)}
        {n.label}
      </Link>
    );

  return (
    <header className="portal-header print:hidden">
      <div className="flex h-14 sm:h-16 items-center gap-3 px-3 sm:px-4 lg:px-6">
        <Link href={homeHref} className="flex items-center gap-2.5 min-w-0 shrink-0">
          {brand.logoUrl ? (
            <img src={brand.logoUrl} alt="" className="w-8 h-8 rounded-lg object-cover shrink-0" />
          ) : (
            <span className="bo-brand-mark" aria-hidden>
              {brand.shortName.slice(0, 1).toUpperCase()}
            </span>
          )}
          <span className="hidden sm:block font-bold text-lg lg:text-xl leading-tight truncate">{brand.shortName}</span>
        </Link>

        <nav className="hidden xl:flex flex-1 items-center justify-center gap-1 min-w-0" aria-label="Main">
          {nav.map((n) => link(n))}
          {appLinks && <AppStoreLinks links={appLinks} className="pl-2" labelClassName="hidden min-[1440px]:inline" />}
        </nav>

        <div className="ml-auto xl:ml-0 flex items-center gap-2">
          <HeaderTools
            theme={theme}
            roles={roles}
            activeRole={activeRole}
            name={name}
            photoUrl={photoUrl}
            profileHref={profileHref}
            loginHref={loginHref}
          />
          {nav.length + mobileNav.length > 0 && (
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              className={`portal-icon-btn ${nav.length ? "xl:hidden" : "md:hidden"}`}
              aria-label={open ? "Close menu" : "Open menu"}
              aria-expanded={open}
            >
              {open ? <HiXMark className="w-5 h-5" /> : <HiBars3 className="w-5 h-5" />}
            </button>
          )}
        </div>
      </div>
      {open && (
        <nav className="xl:hidden border-t border-(--color-border) px-3 sm:px-4 py-2 grid" aria-label="Main (mobile)">
          <div className="grid md:hidden">{mobileNav.map((n) => link(n, () => setOpen(false)))}</div>
          {/* On a phone the full menu is already listed above: skip its repeats. */}
          {nav.map((n) => (
            <div key={n.href} className={mobileNav.some((m) => m.href === n.href) ? "hidden md:grid" : "grid"}>
              {link(n, () => setOpen(false))}
            </div>
          ))}
          {appLinks && <AppStoreLinks links={appLinks} className="py-2" />}
        </nav>
      )}
    </header>
  );
}

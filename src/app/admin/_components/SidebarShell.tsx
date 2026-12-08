"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  HiSquares2X2,
  HiDocumentText,
  HiNewspaper,
  HiAcademicCap,
  HiTag,
  HiHashtag,
  HiBars3,
  HiPhoto,
  HiInbox,
  HiLink,
  HiCog6Tooth,
  HiUsers,
  HiChevronDoubleLeft,
  HiChevronDoubleRight,
  HiCalendarDays,
  HiClipboardDocumentCheck,
  HiClipboardDocumentList,
  HiMegaphone,
  HiBuildingOffice2,
  HiPencilSquare,
  HiUserGroup,
  HiDocumentCheck,
  HiFingerPrint,
} from "react-icons/hi2";

const ICONS = {
  dashboard: HiSquares2X2,
  pages: HiDocumentText,
  posts: HiNewspaper,
  courses: HiAcademicCap,
  categories: HiTag,
  tags: HiHashtag,
  menus: HiBars3,
  media: HiPhoto,
  leads: HiInbox,
  affiliates: HiLink,
  settings: HiCog6Tooth,
  users: HiUsers,
  classes: HiCalendarDays,
  enrolments: HiClipboardDocumentList,
  exams: HiClipboardDocumentCheck,
  marketing: HiMegaphone,
  company: HiBuildingOffice2,
  attendance: HiFingerPrint,
  grading: HiPencilSquare,
  boards: HiUserGroup,
  minutes: HiDocumentCheck,
} as const;
type IconKey = keyof typeof ICONS;

export type NavItem = { group: string; href: string; label: string; icon: IconKey };

/** The staff menu, under the top bar. Collapses to an icon rail. */
export function SidebarShell({ items, version }: { items: NavItem[]; version: string }) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState<boolean>(false);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const stored = typeof window !== "undefined" ? localStorage.getItem("admin-sidebar-collapsed") : null;
    if (stored === "1") setCollapsed(true);
    setHydrated(true);
  }, []);

  function toggle() {
    setCollapsed((c) => {
      const next = !c;
      try {
        localStorage.setItem("admin-sidebar-collapsed", next ? "1" : "0");
      } catch {
        // ignore
      }
      return next;
    });
  }

  // The longest matching link is the current one (Board Minutes, not Company Settings).
  const activeHref = items
    .filter(({ href }) => (href === "/admin" ? pathname === "/admin" : pathname === href || pathname.startsWith(`${href}/`)))
    .sort((a, z) => z.href.length - a.href.length)[0]?.href;
  const groups = items.reduce<{ name: string; items: NavItem[] }[]>((acc, it) => {
    const last = acc[acc.length - 1];
    if (last && last.name === it.group) last.items.push(it);
    else acc.push({ name: it.group, items: [it] });
    return acc;
  }, []);

  return (
    <aside
      className={`${
        collapsed ? "w-14" : "w-64"
      } bo-sidebar shrink-0 hidden md:flex flex-col transition-[width] duration-200 print:hidden`}
      // Avoid hydration mismatch flicker: keep server-rendered width until hydrated.
      style={!hydrated ? { width: "16rem" } : undefined}
    >
      <div className={`flex ${collapsed ? "justify-center" : "justify-end"} border-b border-(--color-border) p-2`}>
        <button
          type="button"
          onClick={toggle}
          aria-label={collapsed ? "Expand menu" : "Collapse menu"}
          title={collapsed ? "Expand" : "Collapse"}
          className="portal-icon-btn w-9! h-9!"
        >
          {collapsed ? <HiChevronDoubleRight className="w-4 h-4" /> : <HiChevronDoubleLeft className="w-4 h-4" />}
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto p-3 space-y-4" aria-label="Staff menu">
        {groups.map((g) => (
          <div key={g.name || "top"} className="space-y-0.5">
            {g.name && !collapsed && <p className="bo-nav-group">{g.name}</p>}
            {g.name && collapsed && <hr className="border-(--color-border) mx-2" />}
            {g.items.map(({ href, label, icon }) => {
              const Icon = ICONS[icon];
              return (
                <Link
                  key={href}
                  href={href}
                  title={collapsed ? label : undefined}
                  aria-current={href === activeHref ? "page" : undefined}
                  className={`bo-nav-item ${collapsed ? "justify-center" : "gap-3"}`}
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden />
                  {!collapsed && <span className="truncate">{label}</span>}
                  {collapsed && <span className="sr-only">{label}</span>}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>
      {!collapsed && <p className="bo-version border-t border-(--color-border) px-4 py-2">version {version}</p>}
    </aside>
  );
}

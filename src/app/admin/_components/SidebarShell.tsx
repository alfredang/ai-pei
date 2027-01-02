"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment, useEffect, useState } from "react";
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
  HiCalendar,
  HiClipboardDocumentCheck,
  HiClipboardDocumentList,
  HiMegaphone,
  HiBuildingOffice2,
  HiPencilSquare,
  HiUserGroup,
  HiDocumentCheck,
  HiFingerPrint,
  HiChevronDown,
  HiBanknotes, HiReceiptPercent,
  HiTrophy,
  HiClock,
  HiPresentationChartBar,
  HiUserCircle,
  HiArrowTopRightOnSquare,
  HiDocumentDuplicate,
  HiPuzzlePiece,
  HiEnvelope,
  HiKey,
  HiHome,
  HiArrowPath,
  HiChartBar,
  HiBookOpen,
} from "react-icons/hi2";
import { ToolsMenu } from "@/components/portal/ToolsMenu";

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
  calendar: HiCalendar,
  enrolments: HiClipboardDocumentList,
  exams: HiClipboardDocumentCheck,
  marketing: HiMegaphone,
  company: HiBuildingOffice2,
  attendance: HiFingerPrint,
  grading: HiPencilSquare,
  boards: HiUserGroup,
  academic: HiAcademicCap,
  examboard: HiClipboardDocumentCheck,
  minutes: HiDocumentCheck,
  billing: HiBanknotes,
  receipts: HiReceiptPercent,
  certificates: HiTrophy,
  contract: HiDocumentDuplicate,
  timer: HiClock,
  whiteboard: HiPresentationChartBar,
  poll: HiChartBar,
  profile: HiUserCircle,
  integrations: HiPuzzlePiece,
  email: HiEnvelope,
  credentials: HiKey,
  home: HiHome,
  sync: HiArrowPath,
  workflows: HiBookOpen,
} as const;
type IconKey = keyof typeof ICONS;

export type NavItem = {
  group: string;
  href: string;
  label: string;
  icon: IconKey;
  external?: boolean;
  /** A heading inside the group (Agentic Workflows → its categories). */
  subgroup?: string;
  /** Shown in place of the icon (each Agentic Workflow's emoji). */
  emoji?: string;
};

/** Home links match exactly; "/lms" also covers its class pages. */
function matches(href: string, pathname: string): boolean {
  if (href === "/admin") return pathname === "/admin";
  if (href === "/lms") return pathname === "/lms" || pathname.startsWith("/lms/classes");
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * The role menu of /admin and /lms, under the top bar. The whole bar collapses
 * to an icon rail and expands again; each group opens and closes on its heading.
 */
export function SidebarShell({
  items,
  version,
  label = "Staff menu",
  tools = false,
}: {
  items: NavItem[];
  version: string;
  label?: string;
  /** The ai-lms-tms TOOLS catalogue (/lms student and teacher views), shown before the Account group. */
  tools?: boolean;
}) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState<boolean>(false);
  const [hydrated, setHydrated] = useState(false);
  const [closed, setClosed] = useState<string[]>([]);

  useEffect(() => {
    const stored = typeof window !== "undefined" ? localStorage.getItem("admin-sidebar-collapsed") : null;
    if (stored === "1") setCollapsed(true);
    try {
      const g = JSON.parse(localStorage.getItem("bo-sidebar-closed") ?? "[]");
      if (Array.isArray(g)) setClosed(g.filter((x) => typeof x === "string"));
    } catch {
      // ignore
    }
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

  function toggleGroup(name: string) {
    setClosed((c) => {
      const next = c.includes(name) ? c.filter((x) => x !== name) : [...c, name];
      try {
        localStorage.setItem("bo-sidebar-closed", JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }

  // The longest matching link is the current one (Board Minutes, not Company Settings).
  const activeHref = items
    .filter(({ href, external }) => !external && matches(href, pathname))
    .sort((a, z) => z.href.length - a.href.length)[0]?.href;
  // Arriving on a page opens its group and sub-group; a click on a heading can close them again.
  const active = items.find((it) => it.href === activeHref);
  const openKeys = [
    active?.group ?? "",
    active?.subgroup ? `${active.group}/${active.subgroup}` : "",
    pathname.startsWith("/lms/tools/") ? "Tools" : "",
  ]
    .filter(Boolean)
    .join("\n");
  useEffect(() => {
    if (!openKeys) return;
    const keys = openKeys.split("\n");
    setClosed((c) => {
      if (!c.some((k) => keys.includes(k))) return c;
      const next = c.filter((k) => !keys.includes(k));
      try {
        localStorage.setItem("bo-sidebar-closed", JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, [openKeys]);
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

      <nav className="flex-1 overflow-y-auto p-3 space-y-4" aria-label={label}>
        {groups.map((g, i) => {
          // Always open on the icon rail.
          const open = collapsed || !closed.includes(g.name);
          const toolsHere = tools && (g.name === "Account" || (i === groups.length - 1 && !groups.some((x) => x.name === "Account")));
          const toolsOpen = collapsed || !closed.includes("Tools");
          const toolsSection = (
            <div className="space-y-0.5">
              {!collapsed && (
                <button type="button" className="bo-nav-group" aria-expanded={toolsOpen} onClick={() => toggleGroup("Tools")}>
                  <span>Tools</span>
                  <HiChevronDown className={`w-3.5 h-3.5 shrink-0 transition-transform ${toolsOpen ? "" : "-rotate-90"}`} aria-hidden />
                </button>
              )}
              {collapsed && <hr className="border-(--color-border) mx-2" />}
              {toolsOpen && <ToolsMenu collapsed={collapsed} />}
            </div>
          );
          return (
            <Fragment key={g.name || "top"}>
              {toolsHere && g.name === "Account" && toolsSection}
              <div className="space-y-0.5">
                {g.name && !collapsed && (
                  <button type="button" className="bo-nav-group" aria-expanded={open} onClick={() => toggleGroup(g.name)}>
                    <span>{g.name}</span>
                    <HiChevronDown className={`w-3.5 h-3.5 shrink-0 transition-transform ${open ? "" : "-rotate-90"}`} aria-hidden />
                  </button>
                )}
                {g.name && collapsed && <hr className="border-(--color-border) mx-2" />}
                {open &&
                  g.items.map(({ href, label: text, icon, external, subgroup, emoji }, j) => {
                    const Icon = ICONS[icon];
                    const subKey = subgroup ? `${g.name}/${subgroup}` : "";
                    const subOpen = !subgroup || collapsed || !closed.includes(subKey);
                    const heading =
                      subgroup && !collapsed && g.items[j - 1]?.subgroup !== subgroup ? (
                        <button type="button" className="bo-nav-subgroup" aria-expanded={subOpen} onClick={() => toggleGroup(subKey)}>
                          <span className="truncate">{subgroup.replace(" ", "\u2002")}</span>
                          <HiChevronDown className={`w-3 h-3 shrink-0 transition-transform ${subOpen ? "" : "-rotate-90"}`} aria-hidden />
                        </button>
                      ) : null;
                    if (!subOpen) return <Fragment key={href}>{heading}</Fragment>;
                    const inner = (
                      <>
                        {emoji ? (
                          <span className="w-4 shrink-0 text-center text-sm leading-none" aria-hidden>
                            {emoji}
                          </span>
                        ) : (
                          <Icon className="w-4 h-4 shrink-0" aria-hidden />
                        )}
                        {!collapsed && <span className="truncate">{text}</span>}
                        {!collapsed && external && <HiArrowTopRightOnSquare className="w-3.5 h-3.5 shrink-0 ml-auto opacity-60" aria-hidden />}
                        {collapsed && <span className="sr-only">{text}</span>}
                        {external && <span className="sr-only"> (opens in a new tab)</span>}
                      </>
                    );
                    const cls = `bo-nav-item ${collapsed ? "justify-center" : "gap-3"}${subgroup && !collapsed ? " bo-nav-subitem" : ""}`;
                    return external ? (
                      <a key={href} href={href} target="_blank" rel="noopener noreferrer" title={collapsed ? text : undefined} className={cls}>
                        {inner}
                      </a>
                    ) : (
                      <Fragment key={href}>
                        {heading}
                        <Link href={href} title={collapsed ? text : undefined} aria-current={href === activeHref ? "page" : undefined} className={cls}>
                          {inner}
                        </Link>
                      </Fragment>
                    );
                  })}
              </div>
              {toolsHere && g.name !== "Account" && toolsSection}
            </Fragment>
          );
        })}
      </nav>
      {!collapsed && <p className="bo-version border-t border-(--color-border) px-4 py-2">version {version}</p>}
    </aside>
  );
}

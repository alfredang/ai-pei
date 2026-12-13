"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { HiArrowTopRightOnSquare, HiChevronDown } from "react-icons/hi2";
import { TOOL_GROUPS, type ToolLink } from "@/lib/portal-tools";
import { TOOL_ICONS } from "./tool-icons";

function ToolItem({ label, icon, href }: ToolLink) {
  const Icon = TOOL_ICONS[icon];
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="bo-nav-item bo-tool-link gap-2.5">
      <Icon className="w-4 h-4 shrink-0" aria-hidden />
      <span className="truncate">{label}</span>
      <HiArrowTopRightOnSquare className="bo-tool-ext w-3 h-3 shrink-0 ml-auto" aria-hidden />
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}

/**
 * The sidebar TOOLS groups of the student and teacher views, as ai-lms-tms:
 * a group opens its links on click and, when it has one, shows its card page
 * (/lms/tools/<key>). GenAI and Agentic AI nest their categories.
 */
export function ToolsMenu({ collapsed }: { collapsed: boolean }) {
  const pathname = usePathname();
  const activeKey = pathname.startsWith("/lms/tools/") ? pathname.slice("/lms/tools/".length).split("/")[0] : null;
  // The group whose page is shown starts open.
  const [open, setOpen] = useState<string[]>(activeKey ? [activeKey] : []);
  const toggle = (key: string) => setOpen((o) => (o.includes(key) ? o.filter((k) => k !== key) : [...o, key]));

  return (
    <>
      {TOOL_GROUPS.map((g) => {
        const Icon = TOOL_ICONS[g.icon];
        const isOpen = !collapsed && open.includes(g.key);
        const inner = (
          <>
            <Icon className="w-4 h-4 shrink-0" aria-hidden />
            {collapsed ? (
              <span className="sr-only">{g.label}</span>
            ) : (
              <>
                <span className="truncate">{g.label}</span>
                <HiChevronDown className={`w-4 h-4 shrink-0 ml-auto transition-transform ${isOpen ? "" : "-rotate-90"}`} aria-hidden />
              </>
            )}
          </>
        );
        const cls = `bo-nav-item w-full ${collapsed ? "justify-center" : "gap-3"}`;
        return (
          <div key={g.key}>
            {g.page ? (
              <Link
                href={`/lms/tools/${g.key}`}
                onClick={() => toggle(g.key)}
                title={collapsed ? g.label : undefined}
                aria-current={activeKey === g.key ? "page" : undefined}
                aria-expanded={isOpen}
                className={cls}
              >
                {inner}
              </Link>
            ) : (
              <button type="button" onClick={() => toggle(g.key)} title={collapsed ? g.label : undefined} aria-expanded={isOpen} className={cls}>
                {inner}
              </button>
            )}
            {isOpen && (
              <div className="ml-5 pl-2 border-l border-(--color-border) space-y-0.5 py-0.5">
                {"items" in g
                  ? g.items.map((it) => <ToolItem key={it.href + it.label} {...it} />)
                  : g.groups.map((c) => {
                      const sub = `${g.key}:${c.category}`;
                      const subOpen = open.includes(sub);
                      return (
                        <div key={c.category}>
                          <button type="button" className="bo-nav-group justify-start! pt-1.5" aria-expanded={subOpen} onClick={() => toggle(sub)}>
                            <HiChevronDown className={`w-3 h-3 shrink-0 transition-transform ${subOpen ? "" : "-rotate-90"}`} aria-hidden />
                            <span>{c.category}</span>
                          </button>
                          {subOpen && c.items.map((it) => <ToolItem key={it.href + it.label} {...it} />)}
                        </div>
                      );
                    })}
              </div>
            )}
          </div>
        );
      })}
    </>
  );
}

import Link from "next/link";
import { requirePortalUser } from "@/lib/lms";
import { TOOL_GROUPS } from "@/lib/portal-tools";
import { TOOL_ICONS } from "@/components/portal/tool-icons";

export const metadata = { title: "Tools" };

/** Every tools group of the sidebar (ai-lms-tms catalogue), for small screens where the sidebar is hidden. */
export default async function ToolsPage() {
  await requirePortalUser("/lms/tools");
  return (
    <div className="grid gap-5">
      <h1 className="page-title">Tools</h1>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {TOOL_GROUPS.map((g) => {
          const Icon = TOOL_ICONS[g.icon];
          const count = "items" in g ? g.items.length : g.groups.reduce((n, c) => n + c.items.length, 0);
          return (
            <li key={g.key}>
              <Link href={`/lms/tools/${g.key}`} className="portal-panel tool-card">
                <span className="tool-card-icon" aria-hidden>
                  <Icon className="w-6 h-6" />
                </span>
                <span className="font-semibold text-lg">{g.label}</span>
                <span className="text-sm text-(--color-muted)">{count} tools</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

import Link from "next/link";
import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/admin-role";
import { AGENTIC_WORKFLOWS, WORKFLOW_CATEGORIES, categoryOf, workflowOf, workflowsIn } from "@/lib/agentic-workflows";
import { workflowStatuses } from "@/lib/agentic-workflow-status";
import { StatusChip } from "@/components/admin/workflows/FlowChart";
import { toView } from "./view";

export const dynamic = "force-dynamic";
export const metadata = { title: "Agentic Workflows" };

/**
 * Agentic Workflows (Admin, Principal), as in ai-lms-tms: every automated process
 * as an animated flow chart with its escalation checkpoints. Landing (categories)
 * → /admin/agentic-workflows/<category> → /admin/agentic-workflows/<workflow>.
 * The definitions are in src/lib/agentic-workflows.ts.
 */
export default async function AgenticWorkflowsPage({ searchParams }: { searchParams: Promise<{ category?: string; workflow?: string; tab?: string }> }) {
  await requireStaff(["admin", "principal"]);
  // Links shared before the pages had their own addresses.
  const sp = await searchParams;
  if (workflowOf(sp.workflow)) redirect(`/admin/agentic-workflows/${sp.workflow}${sp.tab ? `?tab=${encodeURIComponent(sp.tab)}` : ""}`);
  if (categoryOf(sp.category)) redirect(`/admin/agentic-workflows/${sp.category}`);

  const statuses = await workflowStatuses(AGENTIC_WORKFLOWS);
  const count = (state: string) => AGENTIC_WORKFLOWS.filter((w) => statuses[w.id]?.state === state).length;

  return (
    <div className="max-w-6xl grid gap-6">
      <div>
        <h1 className="page-title">Agentic Workflows</h1>
        <p className="mt-1 text-sm text-(--color-muted) max-w-3xl">
          Every automated process of the portal as an animated flow chart: what starts it, each step and decision, the emails it sends, and the escalation
          checkpoints where it stops and alerts the admin. The status is read live from the portal.
        </p>
        <p className="mt-2 text-sm">
          <strong>{count("active")}</strong> active · <strong>{count("inactive")}</strong> inactive · <strong>{count("stopped")}</strong> stopped · <strong>{count("manual")}</strong> manual
        </p>
      </div>
      <div className="grid gap-5 md:grid-cols-2">
        {WORKFLOW_CATEGORIES.map((c) => {
          const items = workflowsIn(c.id);
          if (!items.length) return null;
          return (
            <section key={c.id} className="glass p-6 grid gap-3 content-start">
              <Link href={`/admin/agentic-workflows/${c.id}`} className="hover:underline w-fit">
                <h2 className="text-xl font-bold">
                  <span aria-hidden>{c.icon}</span> {c.title}
                </h2>
              </Link>
              <p className="text-sm text-(--color-muted)">{c.description}</p>
              <ul className="grid gap-1.5 text-sm">
                {items.map((w) => (
                  <li key={w.id}>
                    <Link href={`/admin/agentic-workflows/${w.id}`} className="flex items-center justify-between gap-2 rounded-md px-2 py-1.5 hover:bg-(--ui-row-hover)">
                      <span className="min-w-0 truncate">
                        <span aria-hidden className="mr-1.5">{w.icon}</span>{w.title}
                        {w.parent && <span className="text-xs text-(--color-muted)"> · subflow</span>}
                      </span>
                      <span className="shrink-0">
                        <StatusChip status={toView(statuses[w.id])} />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}

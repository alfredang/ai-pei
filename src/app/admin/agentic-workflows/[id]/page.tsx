import Link from "next/link";
import { notFound } from "next/navigation";
import { canAccessRoute, requireStaff } from "@/lib/admin-role";
import { TRIGGER_LABEL, categoryOf, checkpointsOf, openedBy, workflowOf, workflowsIn } from "@/lib/agentic-workflows";
import { workflowStatuses } from "@/lib/agentic-workflow-status";
import { openEscalations, recentlyResolved } from "@/lib/escalations";
import { getTemplateAddressing, parseAddressList } from "@/lib/email-templates";
import { FlowChart, StatusChip } from "@/components/admin/workflows/FlowChart";
import { StatusPill } from "@/components/admin/StaffForm";
import { escalationView, toView } from "../view";
import { workflowExecutions } from "@/lib/workflow-executions";

export const dynamic = "force-dynamic";

const SELF = "/admin/agentic-workflows";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return { title: `${workflowOf(id)?.title ?? categoryOf(id)?.title ?? "Agentic Workflows"} · Agentic Workflows` };
}

function updatedText(iso: string) {
  return new Date(`${iso}T00:00:00+08:00`).toLocaleDateString("en-SG", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Singapore" });
}

export default async function WorkflowPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const session = await requireStaff(["admin", "principal"]);
  const { id } = await params;
  const { tab = "flow" } = await searchParams;
  // Link only to pages this user may open (a Principal cannot open Class Emails or QuickBooks).
  const canOpen = (href: string) => (href.startsWith("/lms") ? session.roles.includes("admin") : canAccessRoute(session.roles, href));

  // A category: its workflows as cards.
  const category = categoryOf(id);
  if (category) {
    const items = workflowsIn(category.id);
    const statuses = await workflowStatuses(items);
    return (
      <div className="max-w-6xl grid gap-6">
        <Link href={SELF} className="text-sm text-(--color-cyan) hover:underline w-fit">
          ← Back to Agentic Workflows
        </Link>
        <div>
          <h1 className="page-title">
            <span aria-hidden>{category.icon}</span> {category.title}
          </h1>
          <p className="mt-1 text-sm text-(--color-muted)">{category.description}</p>
        </div>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {items.map((w) => {
            const parent = w.parent ? workflowOf(w.parent) : undefined;
            return (
              <Link key={w.id} href={`${SELF}/${w.id}`} className="glass card-hover p-5 flex flex-col gap-2">
                <div className="flex items-start justify-between gap-3">
                  <h2 className="font-semibold">
                    <span aria-hidden className="mr-1.5">{w.icon}</span>{w.title}
                  </h2>
                  <StatusChip status={toView(statuses[w.id])} />
                </div>
                {parent && <p className="text-xs text-(--color-muted)">Subflow of {parent.title}</p>}
                <p className="text-sm text-(--color-muted) flex-1">{w.description}</p>
                <p className="text-xs text-(--color-muted)">
                  {[...new Set(w.triggers.map((t) => TRIGGER_LABEL[t.kind]))].join(" · ")} · {checkpointsOf(w).length} escalation point{checkpointsOf(w).length === 1 ? "" : "s"}
                </p>
                <p className="text-sm text-(--color-cyan) font-medium">Open the flow →</p>
              </Link>
            );
          })}
        </div>
      </div>
    );
  }

  const workflow = workflowOf(id);
  if (!workflow) notFound();
  const cat = categoryOf(workflow.category)!;
  // Each item is kept under the chart that reached it (escalate()'s workflow), also when a checkpoint is drawn on two.
  const [statuses, open, resolvedRows, addr, runs] = await Promise.all([
    workflowStatuses([workflow]),
    openEscalations([workflow.id]),
    recentlyResolved(workflow.id),
    getTemplateAddressing("escalation_alert"),
    workflowExecutions(workflow.id),
  ]);
  const to = parseAddressList(addr.to).valid;
  const cc = parseAddressList(addr.cc).valid.filter((e) => !to.includes(e));
  const status = statuses[workflow.id];
  const manage = (workflow.manage ?? []).filter((m) => canOpen(m.href));
  const callers = openedBy(workflow.id);

  const emailsPanel = (
    <section className="glass p-5 grid gap-3" aria-label="Emails it sends">
      {workflow.emails.length === 0 ? (
        <p className="text-sm text-(--color-muted)">This workflow sends no email of its own (only the escalation alerts on Email Alerts).</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-(--color-muted)">
              <tr>
                <th className="py-1.5 pr-3 font-medium">Email</th>
                <th className="py-1.5 pr-3 font-medium">When</th>
                <th className="py-1.5 font-medium">To whom</th>
              </tr>
            </thead>
            <tbody>
              {workflow.emails.map((e) => (
                <tr key={e.name} className="border-t border-(--color-border) align-top">
                  <td className="py-2 pr-3">
                    {e.template && canOpen(`/admin/company/email-templates/${e.template}`) ? (
                      <Link href={`/admin/company/email-templates/${e.template}`} className="text-(--color-cyan) hover:underline">
                        {e.name}
                      </Link>
                    ) : (
                      e.name
                    )}
                  </td>
                  <td className="py-2 pr-3">{e.when}</td>
                  <td className="py-2">{e.to}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );

  const codePanel = (
    <section className="glass p-5 grid gap-4 md:grid-cols-2" aria-label="What starts it, where to manage it and its code">
      <div className="grid gap-2 content-start">
        <h2 className="kicker">What starts it</h2>
        <ul className="grid gap-2">
          {workflow.triggers.map((t, i) => (
            <li key={i} className="flex flex-wrap items-baseline gap-2 text-sm">
              <StatusPill tone="off">{TRIGGER_LABEL[t.kind]}</StatusPill>
              <span className="flex-1 min-w-0">{t.text}</span>
            </li>
          ))}
        </ul>
        {status && (
          <>
            <h2 className="kicker mt-2">Live status</h2>
            <p className="text-sm">{status.detail}</p>
            <ul className="text-sm text-(--color-muted) grid gap-0.5">
              {status.facts.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
            {status.lastRunAt && (
              <p className="text-xs text-(--color-muted)">
                Last email sent: {status.lastRunAt.toLocaleString("en-SG", { timeZone: "Asia/Singapore", dateStyle: "medium", timeStyle: "short" })} SGT
              </p>
            )}
          </>
        )}
      </div>
      <div className="grid gap-2 content-start">
        {manage.length > 0 && (
          <>
            <h2 className="kicker">Manage it</h2>
            <ul className="grid gap-1 text-sm">
              {manage.map((m) => (
                <li key={m.href}>
                  <Link href={m.href} className="text-(--color-cyan) hover:underline">
                    {m.label} →
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
        <h2 className="kicker mt-2">Source code</h2>
        <ul className="grid gap-1 text-xs font-mono text-(--color-muted) break-all">
          {workflow.sources.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
        <p className="text-xs text-(--color-muted)">The chart is src/lib/agentic-workflows.ts; change it in the same commit as this code.</p>
      </div>
    </section>
  );

  return (
    <div className="max-w-6xl grid gap-5">
      <Link href={`${SELF}/${cat.id}`} className="text-sm text-(--color-cyan) hover:underline w-fit">
        ← Back to {cat.title}
      </Link>
      <div className="flex flex-wrap items-start gap-4">
        <span aria-hidden className="text-4xl leading-none">
          {workflow.icon}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="page-title">{workflow.title}</h1>
            <span className="wf-updated">Workflow updated {updatedText(workflow.updated)}</span>
          </div>
          <p className="mt-1 text-sm text-(--color-muted) max-w-3xl">{workflow.description}</p>
          {callers.length > 0 && (
            <p className="mt-1 text-xs text-(--color-muted)">
              Started from{" "}
              {callers.map((c, i) => (
                <span key={c.id}>
                  {i > 0 && ", "}
                  <Link href={`${SELF}/${c.id}`} className="text-(--color-cyan) hover:underline">
                    {c.title}
                  </Link>
                </span>
              ))}
            </p>
          )}
        </div>
      </div>
      <FlowChart
        workflowId={workflow.id}
        status={toView(status)}
        alertTo={to}
        alertCc={cc}
        open={open.map(escalationView)}
        resolved={resolvedRows.map(escalationView)}
        initialTab={tab}
        canResolve
        emailsPanel={emailsPanel}
        codePanel={codePanel}
        emailCount={workflow.emails.length}
        // A record links only to pages this user may open.
        executions={runs.map((r) => ({ ...r, link: r.link && canOpen(r.link) ? r.link : null }))}
      />
    </div>
  );
}

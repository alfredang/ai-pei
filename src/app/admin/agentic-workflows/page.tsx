import Link from "next/link";
import { canAccessRoute, requireStaff } from "@/lib/admin-role";
import {
  AGENTIC_WORKFLOWS,
  TRIGGER_LABEL,
  WORKFLOW_CATEGORIES,
  categoryOf,
  workflowOf,
  workflowsIn,
  type AgenticWorkflow,
} from "@/lib/agentic-workflows";
import { workflowStatuses, type WorkflowStatus } from "@/lib/agentic-workflow-status";
import { StatusPill } from "@/components/admin/StaffForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Agentic Workflows" };

/**
 * Agentic Workflows (Admin, Principal), as in ai-lms-tms: the academy's automated
 * processes, step by step. Landing (categories) → ?category= (its workflows) →
 * ?workflow= (one workflow), so any view can be shared as a link. Documentation
 * only: the definitions are in src/lib/agentic-workflows.ts.
 */
const SELF = "/admin/agentic-workflows";
const TONE = { active: "ok", inactive: "off", stopped: "warn" } as const;

function StatusChip({ status }: { status?: WorkflowStatus }) {
  if (!status) return null;
  return <StatusPill tone={TONE[status.state]}>{status.label}</StatusPill>;
}

function plural(n: number, word: string) {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

function WorkflowCard({ w, status }: { w: AgenticWorkflow; status?: WorkflowStatus }) {
  return (
    <Link href={`${SELF}?workflow=${w.id}`} className="glass card-hover p-5 flex flex-col gap-2">
      <div className="flex items-start justify-between gap-3">
        <h3 className="font-semibold">{w.title}</h3>
        <StatusChip status={status} />
      </div>
      <p className="text-sm text-(--color-muted) flex-1">{w.description}</p>
      <p className="text-xs text-(--color-muted)">
        {[...new Set(w.triggers.map((t) => TRIGGER_LABEL[t.kind]))].join(" · ")}
        {w.emails.length > 0 && ` · ${plural(w.emails.length, "email")}`}
      </p>
      <p className="text-sm text-(--color-cyan) font-medium">{plural(w.steps.length, "step")} →</p>
    </Link>
  );
}

export default async function AgenticWorkflowsPage({ searchParams }: { searchParams: Promise<{ category?: string; workflow?: string }> }) {
  const session = await requireStaff(["admin", "principal"]);
  // Link only to pages this user may open (a Principal cannot open Class Emails or Email Templates).
  const canOpen = (href: string) => (href.startsWith("/lms") ? session.roles.includes("admin") : canAccessRoute(session.roles, href));
  const sp = await searchParams;
  const workflow = workflowOf(sp.workflow);
  const category = workflow ? categoryOf(workflow.category) : categoryOf(sp.category);
  const statuses = await workflowStatuses(workflow ? [workflow] : category ? workflowsIn(category.id) : AGENTIC_WORKFLOWS);

  // Landing: the categories.
  if (!category) {
    return (
      <div className="max-w-6xl grid gap-6">
        <div>
          <h1 className="page-title">Agentic Workflows</h1>
          <p className="mt-1 text-sm text-(--color-muted) max-w-3xl">
            How each automated process works in this system, step by step: what starts it, what it does and which emails it sends. Pick a category.
          </p>
        </div>
        <div className="grid gap-5 md:grid-cols-3">
          {WORKFLOW_CATEGORIES.map((c) => {
            const items = workflowsIn(c.id);
            if (!items.length) return null;
            return (
              <Link key={c.id} href={`${SELF}?category=${c.id}`} className="glass card-hover p-6 flex flex-col gap-3">
                <h2 className="text-2xl font-bold">{c.title}</h2>
                <p className="text-sm text-(--color-muted)">{c.description}</p>
                <ul className="grid gap-1.5 text-sm flex-1">
                  {items.map((w) => (
                    <li key={w.id} className="min-w-0 flex items-center justify-between gap-2">
                      <span className="truncate min-w-0">{w.title}</span>
                      <span className="shrink-0">
                        <StatusChip status={statuses[w.id]} />
                      </span>
                    </li>
                  ))}
                </ul>
                <p className="text-sm text-(--color-cyan) font-semibold">{plural(items.length, "workflow")} →</p>
              </Link>
            );
          })}
        </div>
      </div>
    );
  }

  // Category: its workflows.
  if (!workflow) {
    return (
      <div className="max-w-6xl grid gap-6">
        <Link href={SELF} className="text-sm text-(--color-cyan) hover:underline w-fit">
          ← Back to Agentic Workflows
        </Link>
        <div>
          <h1 className="page-title">{category.title} Workflows</h1>
          <p className="mt-1 text-sm text-(--color-muted)">{category.description}</p>
        </div>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {workflowsIn(category.id).map((w) => (
            <WorkflowCard key={w.id} w={w} status={statuses[w.id]} />
          ))}
        </div>
      </div>
    );
  }

  // One workflow.
  const status = statuses[workflow.id];
  const manage = (workflow.manage ?? []).filter((m) => canOpen(m.href));
  return (
    <div className="max-w-5xl grid gap-6">
      <Link href={`${SELF}?category=${category.id}`} className="text-sm text-(--color-cyan) hover:underline w-fit">
        ← Back to {category.title} Workflows
      </Link>
      <div>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="page-title">{workflow.title}</h1>
          <StatusChip status={status} />
        </div>
        <p className="mt-1 text-sm text-(--color-muted) max-w-3xl">{workflow.description}</p>
      </div>

      {status && (
        <section className="glass p-5 grid gap-2" aria-labelledby="wf-status">
          <h2 id="wf-status" className="kicker">Status</h2>
          <p className="text-sm">{status.detail}</p>
          <ul className="text-sm text-(--color-muted) grid gap-0.5">
            {status.jobs.map((j) => (
              <li key={j}>{j}</li>
            ))}
          </ul>
          <p className="text-xs text-(--color-muted)">
            Last email sent:{" "}
            {status.lastSentAt ? status.lastSentAt.toLocaleString("en-SG", { timeZone: "Asia/Singapore", dateStyle: "medium", timeStyle: "short" }) + " SGT" : "none yet"}
          </p>
        </section>
      )}

      <section className="glass p-5 grid gap-3" aria-labelledby="wf-trigger">
        <h2 id="wf-trigger" className="kicker">What starts it</h2>
        <ul className="grid gap-2">
          {workflow.triggers.map((t, i) => (
            <li key={i} className="flex flex-wrap items-baseline gap-2 text-sm">
              <StatusPill tone="off">{TRIGGER_LABEL[t.kind]}</StatusPill>
              <span className="flex-1 min-w-0">{t.text}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="glass p-5 grid gap-4" aria-labelledby="wf-steps">
        <h2 id="wf-steps" className="kicker">Steps</h2>
        <ol className="grid gap-4">
          {workflow.steps.map((s, i) => (
            <li key={s.title} className="flex gap-3">
              <span
                aria-hidden
                className="shrink-0 size-7 rounded-full border border-(--color-border) text-(--color-cyan) text-sm font-semibold flex items-center justify-center"
              >
                {i + 1}
              </span>
              <div className="min-w-0">
                <h3 className="font-semibold text-sm">
                  <span className="sr-only">Step {i + 1}: </span>
                  {s.title}
                </h3>
                <p className="text-sm text-(--color-muted) mt-0.5">{s.detail}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="glass p-5 grid gap-3" aria-labelledby="wf-emails">
        <h2 id="wf-emails" className="kicker">Emails it sends</h2>
        {workflow.emails.length === 0 ? (
          <p className="text-sm text-(--color-muted)">This workflow sends no email.</p>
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

      <section className="glass p-5 grid gap-3 md:grid-cols-2" aria-label="Where to manage it and its code">
        {manage.length > 0 && (
          <div>
            <h2 className="kicker mb-2">Manage it</h2>
            <ul className="grid gap-1 text-sm">
              {manage.map((m) => (
                <li key={m.href}>
                  <Link href={m.href} className="text-(--color-cyan) hover:underline">
                    {m.label} →
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
        <div>
          <h2 className="kicker mb-2">Source code</h2>
          <ul className="grid gap-1 text-xs font-mono text-(--color-muted) break-all">
            {workflow.sources.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}

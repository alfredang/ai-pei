"use client";

import Link from "next/link";
import { Fragment, useEffect, useMemo, useState } from "react";
import { checkpointsOf, workflowOf, type FlowNode, type FlowSystem } from "@/lib/agentic-workflows";
import { ESCALATION_POINTS, type EscalationKind } from "@/lib/escalation-points";
import { markEscalationResolved } from "@/app/admin/agentic-workflows/actions";
import { ShareMenu } from "./ShareMenu";
import type { Execution } from "@/lib/workflow-executions";

/**
 * The animated flow chart of one Agentic Workflow, as ai-lms-tms's
 * DirectApplicationFlowChart.tsx: the automatic flow down the left, each
 * decision's "No" branch to its escalation checkpoint (E1, E2, …) on the right,
 * with the alert's To and CC. The flow itself is src/lib/agentic-workflows.ts.
 */

export type FlowStatusView = { state: "active" | "inactive" | "stopped" | "manual"; label: string; detail: string; facts: string[]; lastRunAt: string | null };
export type EscalationView = { id: number; kind: string; ref: string; detail: string | null; link: string | null; count: number; firstAt: string; lastAt: string; resolvedAt: string | null; resolvedBy: string | null };

const STEP_MS = 1700;
const TABS = ["flow", "execution", "alerts", "emails", "code"] as const;
type Tab = (typeof TABS)[number];

const SYSTEM_TONE: Record<FlowSystem, string> = {
  Website: "var(--ui-btn)",
  LMS: "var(--ui-btn)",
  Staff: "var(--color-purple)",
  Student: "var(--color-purple)",
  Gmail: "var(--ui-ok)",
  "Google Drive": "var(--ui-ok)",
  "Google Calendar": "var(--ui-ok)",
  QuickBooks: "var(--ui-ok)",
  Claude: "var(--color-cyan)",
  YouTube: "var(--ui-bad)",
};

function sgt(iso: string | null) {
  if (!iso) return "";
  return new Date(iso).toLocaleString("en-SG", { timeZone: "Asia/Singapore", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

function Connector({ lit, label }: { lit: boolean; label?: string }) {
  return (
    <div className="wf-connector" aria-hidden="true">
      <span className={lit ? "wf-dash" : "wf-line"} />
      {label && <span className="wf-connector-label">{label}</span>}
      {lit && <span className="wf-packet" />}
    </div>
  );
}

export function StatusChip({ status }: { status: FlowStatusView | null }) {
  if (!status) return null;
  return (
    <span className="wf-status" data-state={status.state} title={status.detail}>
      <span className="wf-status-key">Status</span>
      <span className="wf-status-dot" aria-hidden />
      {status.label}
    </span>
  );
}

function NodeBox({ node, done, active, lit }: { node: FlowNode; done: boolean; active: boolean; lit: boolean }) {
  const prefix = done ? (
    <span className="wf-tick mr-1" aria-label="Done">
      ✓
    </span>
  ) : node.kind === "timer" ? (
    "⏱ "
  ) : node.kind === "email" ? (
    "✉ "
  ) : node.kind === "end" ? (
    "✓ "
  ) : null;
  return (
    <div className="wf-box" data-kind={node.kind} data-lit={lit || undefined} data-active={active || undefined}>
      <div className="flex items-center justify-between gap-2">
        <span className="min-w-0 break-words font-semibold text-(--color-text)">
          {node.kind === "person" && (
            <span className="wf-person-badge" aria-label="A person acts">
              A
            </span>
          )}
          {prefix}
          {node.title}
        </span>
        <span className="wf-system" style={{ ["--wf-c" as string]: SYSTEM_TONE[node.system] }}>
          {node.system}
        </span>
      </div>
      {node.lines && (
        <ul className="mt-1 space-y-0.5 text-xs leading-snug text-(--color-muted)">
          {node.lines.map((l) => (
            <li key={l}>• {l}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function FlowChart({
  workflowId,
  status,
  alertTo,
  alertCc,
  open,
  resolved,
  initialTab,
  canResolve,
  emailsPanel,
  codePanel,
  emailCount,
  executions,
}: {
  workflowId: string;
  status: FlowStatusView | null;
  alertTo: string[];
  alertCc: string[];
  open: EscalationView[];
  resolved: EscalationView[];
  initialTab: string;
  canResolve: boolean;
  emailsPanel: React.ReactNode;
  codePanel: React.ReactNode;
  emailCount: number;
  executions: Execution[];
}) {
  const workflow = workflowOf(workflowId)!;
  const parent = workflow.parent ? workflowOf(workflow.parent) : undefined;
  // A subflow starts with a box naming the workflow that calls it.
  const flow: FlowNode[] = useMemo(
    () =>
      parent
        ? [{ kind: "start", system: "LMS", title: `From ${parent.title}`, lines: workflow.entry ?? [], opens: parent.id }, ...workflow.flow]
        : workflow.flow,
    [parent, workflow],
  );
  const checkpoints = checkpointsOf(workflow);
  const no = (kind: EscalationKind) => `E${checkpoints.indexOf(kind) + 1}`;
  const openByKind = open.reduce<Record<string, number>>((m, r) => ((m[r.kind] = (m[r.kind] ?? 0) + 1), m), {});
  const mailLine = alertTo.length ? `To: ${alertTo.join(", ")}${alertCc.length ? ` · Cc: ${alertCc.join(", ")}` : ""}` : "To / Cc: the Escalation Alert template (Company Settings → Email Templates)";

  const reduceMotion = useMemo(() => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches, []);
  const [active, setActive] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [tab, setTab] = useState<Tab>((TABS as readonly string[]).includes(initialTab) ? (initialTab as Tab) : "flow");

  useEffect(() => setPlaying(!reduceMotion), [reduceMotion]);
  useEffect(() => {
    if (!playing || tab !== "flow") return;
    const timer = setInterval(() => setActive((i) => (i + 1) % (flow.length + 2)), STEP_MS);
    return () => clearInterval(timer);
  }, [playing, tab, flow.length]);

  function pick(t: Tab) {
    setTab(t);
    const url = new URL(window.location.href);
    if (t === "flow") url.searchParams.delete("tab");
    else url.searchParams.set("tab", t);
    window.history.replaceState(null, "", url);
  }

  const tabs: { id: Tab; label: string }[] = [
    { id: "flow", label: "Flows" },
    { id: "execution", label: `Execution (${executions.length})` },
    { id: "alerts", label: `Email Alerts (${checkpoints.length})` },
    { id: "emails", label: `Emails (${emailCount})` },
    { id: "code", label: "Code" },
  ];

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="wf-tabs" role="tablist" aria-label={workflow.title}>
          {tabs.map((t) => (
            <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className="wf-tab" onClick={() => pick(t.id)}>
              {t.label}
            </button>
          ))}
        </div>
        {tab === "flow" && (
          <>
            <button type="button" className="admin-btn" onClick={() => setPlaying((p) => !p)}>
              {playing ? "Pause" : "Play"}
            </button>
            <button
              type="button"
              className="admin-btn-ghost"
              onClick={() => {
                setActive(0);
                setPlaying(true);
              }}
            >
              Restart
            </button>
          </>
        )}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <StatusChip status={status} />
          <ShareMenu title={workflow.title} />
        </div>
      </div>

      {status && status.state !== "active" && status.state !== "manual" && (
        <p className="wf-notice" data-state={status.state} role="status">
          {status.state === "stopped" ? "Stopped due to an issue: " : "Inactive: "}
          {status.detail}
        </p>
      )}

      {tab === "flow" && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-(--color-muted)">
            {status?.state === "active" || status?.state === "manual" ? `${status.detail} ` : ""}Click any box to stop the animation there.
          </span>
          <div className="ml-auto flex flex-wrap gap-2 text-[11px]">
            <span className="wf-legend" style={{ ["--wf-c" as string]: "var(--ui-btn)" }}>▭ Automatic step</span>
            <span className="wf-legend" style={{ ["--wf-c" as string]: "var(--ui-warn)" }}>◆ Decision</span>
            <span className="wf-legend" style={{ ["--wf-c" as string]: "var(--ui-ok)" }}>✉ Email</span>
            <span className="wf-legend" style={{ ["--wf-c" as string]: "var(--ui-bad)" }}>E Escalation checkpoint</span>
            <span className="wf-legend" style={{ ["--wf-c" as string]: "var(--color-purple)" }}>A A person acts</span>
          </div>
        </div>
      )}

      {tab === "flow" && (
        <div className="glass overflow-x-auto p-4 md:p-6">
          <div className="wf-row mb-4">
            <p className="kicker">Automatic flow</p>
            <span />
            <p className="hidden md:block text-xs font-bold uppercase tracking-wider text-(--ui-bad)">
              Email alert to the admin ({checkpoints.length} escalation point{checkpoints.length === 1 ? "" : "s"})
            </p>
          </div>

          {flow.map((node, i) => {
            const done = i < active;
            const isActive = i === active;
            const lit = done || isActive;
            const esc = node.escalate ? ESCALATION_POINTS[node.escalate] : null;
            const sideEsc = node.side?.escalate ? ESCALATION_POINTS[node.side.escalate] : null;
            const prev = flow[i - 1];
            const carryOn = prev?.kind === "decision" ? (prev.side?.label === "Yes" ? "No" : "Yes") : undefined;
            const branchLabel = node.side ? node.side.label : "No";
            const opens = node.opens ? workflowOf(node.opens) : undefined;
            return (
              <Fragment key={`${i}-${node.title}`}>
                {i > 0 && (
                  <div className="wf-row">
                    <Connector lit={lit} label={carryOn} />
                  </div>
                )}
                <div className="wf-row items-center">
                  <button
                    type="button"
                    onClick={() => {
                      setActive(i);
                      setPlaying(false);
                    }}
                    className="wf-node"
                    aria-label={node.title}
                  >
                    {(esc || node.side) && <span aria-hidden className={`wf-stem ${node.kind === "decision" ? "wf-stem-diamond" : ""}`} data-side={node.side ? "" : undefined} data-live={isActive || undefined} />}
                    {node.kind === "decision" && (esc || node.side) && (
                      <span aria-hidden className="wf-branch-label" data-side={node.side ? "" : undefined}>
                        {branchLabel}
                      </span>
                    )}
                    {node.kind === "decision" && <span aria-hidden className={`wf-spine ${lit ? "wf-dash" : "wf-line"}`} />}
                    {node.kind === "decision" ? (
                      <div className="wf-diamond" data-lit={lit || undefined} data-active={isActive || undefined}>
                        <span className="wf-diamond-inner">
                          <span className="wf-diamond-text">
                            {done && (
                              <span className="wf-tick mr-0.5" aria-label="Done">
                                ✓
                              </span>
                            )}
                            {node.title}
                          </span>
                        </span>
                      </div>
                    ) : (
                      <NodeBox node={node} done={done} active={isActive} lit={lit} />
                    )}
                  </button>

                  {esc || node.side ? (
                    <div className="hidden md:flex items-center" data-live={isActive || undefined} aria-hidden>
                      <span className={`h-0.5 flex-1 ${node.side ? "wf-line" : "wf-bad-line"}`} />
                      <span className={`text-xs font-bold ${node.side ? "text-(--color-muted)" : "text-(--ui-bad)"}`}>▶</span>
                    </div>
                  ) : (
                    <span className="hidden md:block" />
                  )}

                  {esc && node.escalate ? (
                    <div className="wf-escalate" data-active={isActive || undefined}>
                      {node.auto && (
                        <div className="wf-auto">
                          <p className="text-xs font-bold text-(--color-text)">No → ⚙ Automatic: {node.auto.title}</p>
                          <ul className="mt-0.5 text-xs text-(--color-muted)">
                            {node.auto.lines.map((l) => (
                              <li key={l}>• {l}</li>
                            ))}
                          </ul>
                          <p className="mt-1 text-[11px] font-semibold text-(--color-muted)">Only if: {node.auto.then} ↓</p>
                        </div>
                      )}
                      <p className="text-xs font-bold text-(--ui-bad)">
                        <span className="wf-e">{no(node.escalate)}</span>
                        {node.auto ? "" : "No → "}✉ {esc.title}
                        {openByKind[node.escalate] ? <span className="wf-open-count"> · {openByKind[node.escalate]} open</span> : null}
                      </p>
                      <p className="mt-0.5 text-xs text-(--color-muted)">{esc.action}</p>
                      <p className="mt-1 text-[11px] font-semibold text-(--ui-bad) break-words">✉ {mailLine}</p>
                    </div>
                  ) : node.side ? (
                    <div className="wf-side" data-active={isActive || undefined}>
                      <p className="text-xs font-bold text-(--color-text)">
                        {node.side.label} → {node.side.title}
                      </p>
                      <ul className="mt-0.5 text-xs text-(--color-muted)">
                        {node.side.lines.map((l) => (
                          <li key={l}>• {l}</li>
                        ))}
                      </ul>
                      {sideEsc && node.side.escalate && (
                        <p className="mt-1 text-xs font-semibold text-(--ui-bad)">
                          <span className="wf-e">{no(node.side.escalate)}</span>✉ {sideEsc.title}
                        </p>
                      )}
                    </div>
                  ) : (
                    <span className="hidden md:block" />
                  )}
                </div>
                {opens && (
                  <div className="wf-row">
                    <Link href={`/admin/agentic-workflows/${opens.id}`} className="wf-open-link">
                      {i === 0 && parent ? `Open ${opens.title} →` : `⧉ Open the ${opens.title} →`}
                    </Link>
                  </div>
                )}
              </Fragment>
            );
          })}
        </div>
      )}

      {tab === "alerts" && (
        <div className="glass wf-alerts p-4 grid gap-4">
          <div className="flex flex-wrap items-start gap-x-8 gap-y-3">
            <div className="min-w-0 flex-1 basis-64 text-sm">
              <p className="font-bold">✉ Email alerts and escalation</p>
              <p className="mt-0.5 text-(--color-muted)">
                When the flow stops at a checkpoint, the item is recorded below and one alert email goes to the list on the right, with what happened and what to
                do. Each open item is emailed at most once a day while it stays open. It closes by itself when a later run succeeds, or when someone marks it
                resolved here. Checkpoints that only need a person never mark the workflow Stopped.
              </p>
            </div>
            <div className="text-sm">
              <p className="kicker">Email list (To)</p>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {alertTo.length ? alertTo.map((a) => <span key={a} className="wf-pill" data-tone="bad">{a}</span>) : <span className="text-xs text-(--color-muted)">Not set yet</span>}
              </div>
            </div>
            <div className="text-sm">
              <p className="kicker">Cc list</p>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {alertCc.length ? alertCc.map((a) => <span key={a} className="wf-pill">{a}</span>) : <span className="text-xs text-(--color-muted)">None</span>}
              </div>
            </div>
          </div>
          <p className="text-xs text-(--color-muted)">
            The wording and the To and Cc lists are the Escalation Alert template:{" "}
            <Link href="/admin/company/email-templates/escalation_alert" className="text-(--color-cyan) hover:underline">
              Company Settings → Email Templates → Escalation alert
            </Link>
            .
          </p>

          {checkpoints.length === 0 ? (
            <p className="text-sm text-(--color-muted)">This workflow has no escalation checkpoint: it never stops for a person.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="text-left text-(--color-muted)">
                  <tr>
                    <th className="py-1.5 pr-3 font-medium">No.</th>
                    <th className="py-1.5 pr-3 font-medium">Escalation point</th>
                    <th className="py-1.5 pr-3 font-medium">Alert sent when</th>
                    <th className="py-1.5 pr-3 font-medium">What the admin does</th>
                    <th className="py-1.5 font-medium">Open</th>
                  </tr>
                </thead>
                <tbody>
                  {checkpoints.map((k) => (
                    <tr key={k} className="border-t border-(--color-border) align-top">
                      <td className="py-2 pr-3">
                        <span className="wf-e">{no(k)}</span>
                      </td>
                      <td className="py-2 pr-3 font-semibold">
                        {ESCALATION_POINTS[k].decision}
                        {ESCALATION_POINTS[k].person && <span className="block font-normal text-(--color-muted)">A person is needed</span>}
                      </td>
                      <td className="py-2 pr-3 text-(--color-muted)">{ESCALATION_POINTS[k].title}</td>
                      <td className="py-2 pr-3 text-(--color-muted)">{ESCALATION_POINTS[k].action}</td>
                      <td className="py-2">{openByKind[k] ?? 0}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <section aria-labelledby="wf-open-items" className="grid gap-2">
            <h3 id="wf-open-items" className="font-semibold">
              Open items ({open.length})
            </h3>
            {open.length === 0 ? (
              <p className="text-sm text-(--color-muted)">Nothing is waiting for a person.</p>
            ) : (
              <ul className="grid gap-2">
                {open.map((r) => {
                  const k = r.kind as EscalationKind;
                  return (
                    <li key={r.id} className="wf-item">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold">
                          {checkpoints.includes(k) && <span className="wf-e">{no(k)}</span>}
                          {ESCALATION_POINTS[k]?.title ?? r.kind}
                        </p>
                        {r.detail && <p className="mt-0.5 text-xs text-(--color-muted) break-words">{r.detail}</p>}
                        <p className="mt-0.5 text-[11px] text-(--color-muted)">
                          First {sgt(r.firstAt)} SGT · last {sgt(r.lastAt)} SGT{r.count > 1 ? ` · ${r.count} times` : ""}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        {r.link && (
                          <a href={r.link} className="admin-btn-ghost">
                            Open →
                          </a>
                        )}
                        {canResolve && (
                          <form action={markEscalationResolved}>
                            <input type="hidden" name="id" value={r.id} />
                            <input type="hidden" name="workflow" value={workflow.id} />
                            <button className="admin-btn">Mark resolved</button>
                          </form>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {resolved.length > 0 && (
            <section aria-labelledby="wf-resolved" className="grid gap-1">
              <h3 id="wf-resolved" className="font-semibold">
                Recently resolved
              </h3>
              <ul className="grid gap-1 text-xs text-(--color-muted)">
                {resolved.map((r) => (
                  <li key={r.id}>
                    {ESCALATION_POINTS[r.kind as EscalationKind]?.title ?? r.kind}: {r.detail?.slice(0, 160)} · resolved {sgt(r.resolvedAt)} SGT
                    {r.resolvedBy ? ` by ${r.resolvedBy}` : ""}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}

      {tab === "execution" && (
        <div className="glass overflow-x-auto p-4">
          {executions.length === 0 ? (
            <p className="text-sm text-(--color-muted)">No run is recorded yet.</p>
          ) : (
            <table className="w-full text-sm">
              <thead className="text-left text-(--color-muted)">
                <tr>
                  <th className="py-1.5 pr-3 font-medium">When (SGT)</th>
                  <th className="py-1.5 pr-3 font-medium">Record</th>
                  <th className="py-1.5 pr-3 font-medium">Detail</th>
                  <th className="py-1.5 font-medium">Result</th>
                </tr>
              </thead>
              <tbody>
                {executions.map((x, i) => (
                  <tr key={i} className="border-t border-(--color-border) align-top">
                    <td className="py-2 pr-3 whitespace-nowrap">{sgt(x.at || null)}</td>
                    <td className="py-2 pr-3">
                      {x.link ? (
                        <a href={x.link} className="text-(--color-cyan) hover:underline">
                          {x.title}
                        </a>
                      ) : (
                        x.title
                      )}
                    </td>
                    <td className="py-2 pr-3 text-(--color-muted) break-words">{x.detail}</td>
                    <td className="py-2">
                      <span className="wf-pill" data-tone={x.state === "failed" ? "bad" : undefined}>
                        {x.state === "success" ? "Done" : x.state === "failed" ? "Failed / void" : "Waiting"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
      {tab === "emails" && emailsPanel}
      {tab === "code" && codePanel}
    </div>
  );
}

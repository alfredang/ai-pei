import type { WorkflowStatus } from "@/lib/agentic-workflow-status";
import type { EscalationRow } from "@/lib/escalations";
import type { EscalationView, FlowStatusView } from "@/components/admin/workflows/FlowChart";

/** Server data as plain values for the client chart (Dates become ISO strings). */
export function toView(s: WorkflowStatus | undefined): FlowStatusView | null {
  if (!s) return null;
  return { state: s.state, label: s.label, detail: s.detail, facts: s.facts, lastRunAt: s.lastRunAt?.toISOString() ?? null };
}

export function escalationView(r: EscalationRow): EscalationView {
  return {
    id: r.id,
    kind: r.kind,
    ref: r.ref,
    detail: r.detail,
    link: r.link,
    count: r.count,
    firstAt: r.firstAt.toISOString(),
    lastAt: r.lastAt.toISOString(),
    resolvedAt: r.resolvedAt?.toISOString() ?? null,
    resolvedBy: r.resolvedBy,
  };
}

const STATUS: Record<string, { mark: string; label: string; cls: string }> = {
  draft: { mark: "○", label: "Draft", cls: "text-(--color-muted)" },
  sent: { mark: "◐", label: "Sent to student", cls: "text-amber-300" },
  signed: { mark: "●", label: "Signed", cls: "text-emerald-300" },
  void: { mark: "✕", label: "Void", cls: "text-red-300" },
};

export function ContractStatusText({ status }: { status: string }) {
  const s = STATUS[status] ?? STATUS.draft;
  return <span className={`font-semibold ${s.cls}`}>{s.mark} {s.label}</span>;
}

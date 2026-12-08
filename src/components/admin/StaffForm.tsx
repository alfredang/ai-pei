/**
 * Small form pieces shared by the Marketing and Company Settings back-office
 * pages. Server components only (no client state); styled like the existing
 * admin settings forms.
 */
const inputCls =
  "w-full px-4 py-3 bg-white/3 border border-white/10 rounded-lg focus:outline-none focus:border-(--color-cyan) focus:ring-2 focus:ring-(--color-cyan)/20 transition";

export function TextField({
  name,
  label,
  defaultValue = "",
  type = "text",
  placeholder,
  hint,
  required,
}: {
  name: string;
  label: string;
  defaultValue?: string;
  type?: string;
  placeholder?: string;
  hint?: string;
  required?: boolean;
}) {
  return (
    <label className="block">
      <span className="kicker block mb-2">{label}</span>
      <input
        name={name}
        type={type}
        defaultValue={defaultValue}
        placeholder={placeholder}
        required={required}
        className={inputCls}
      />
      {hint && <span className="block text-xs text-(--color-muted) mt-1.5">{hint}</span>}
    </label>
  );
}

export function TextArea({
  name,
  label,
  defaultValue = "",
  rows = 4,
  placeholder,
  hint,
  mono,
}: {
  name: string;
  label: string;
  defaultValue?: string;
  rows?: number;
  placeholder?: string;
  hint?: string;
  mono?: boolean;
}) {
  return (
    <label className="block">
      <span className="kicker block mb-2">{label}</span>
      <textarea
        name={name}
        defaultValue={defaultValue}
        rows={rows}
        placeholder={placeholder}
        className={`${inputCls} ${mono ? "font-mono text-xs leading-relaxed" : ""}`}
      />
      {hint && <span className="block text-xs text-(--color-muted) mt-1.5">{hint}</span>}
    </label>
  );
}

export function PageHeading({ title, description }: { title: string; description?: string }) {
  return (
    <div className="mb-6">
      <h2 className="font-display text-xl font-bold">{title}</h2>
      {description && <p className="text-sm text-(--color-muted) mt-1">{description}</p>}
    </div>
  );
}

/** A one-line status message read from ?msg= / ?err= after a redirect. */
export function Notice({ msg, err }: { msg?: string; err?: string }) {
  if (!msg && !err) return null;
  return (
    <div
      className={`mb-6 rounded-lg border px-4 py-3 text-sm ${
        err ? "border-red-400/40 bg-red-500/10 text-red-200" : "border-emerald-400/40 bg-emerald-500/10 text-emerald-200"
      }`}
    >
      {err ?? msg}
    </div>
  );
}

export function StatusPill({ tone, children }: { tone: "ok" | "warn" | "off"; children: React.ReactNode }) {
  const cls =
    tone === "ok"
      ? "bg-emerald-500/15 text-emerald-300 border-emerald-400/30"
      : tone === "warn"
        ? "bg-amber-500/15 text-amber-300 border-amber-400/30"
        : "bg-white/5 text-(--color-muted) border-white/10";
  return <span className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-medium ${cls}`}>{children}</span>;
}

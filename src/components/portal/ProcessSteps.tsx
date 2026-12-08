import Link from "next/link";

export type ProcessStep = {
  title: string;
  text: string;
  /** Omit for a plain guide; set it to show progress. */
  state?: "done" | "current" | "todo";
  href?: string;
  action?: string;
  /** A count or short status shown beside the title (admin pipeline). */
  badge?: string;
};

/**
 * A numbered row of steps: a guide when no step has a state, a progress
 * tracker when they do. Uses theme tokens, so it reads on light and dark pages.
 */
export function ProcessSteps({ steps, label }: { steps: ProcessStep[]; label: string }) {
  return (
    <ol aria-label={label} className="grid gap-x-3 gap-y-4 sm:grid-cols-2 lg:[grid-template-columns:repeat(var(--steps),minmax(0,1fr))]" style={{ ["--steps" as string]: steps.length }}>
      {steps.map((s, i) => {
        const done = s.state === "done";
        const current = s.state === "current";
        return (
          <li key={s.title} className="relative min-w-0" aria-current={current ? "step" : undefined}>
            {/* connector to the next step (wide screens) */}
            {i < steps.length - 1 && (
              <span aria-hidden className={`hidden lg:block absolute top-[1.05rem] left-[2.6rem] right-[-0.4rem] h-px ${done ? "bg-(--color-cyan)" : "bg-(--color-border)"}`} />
            )}
            <div className="flex items-center gap-2">
              <span
                className={`relative grid place-items-center size-[2.1rem] shrink-0 rounded-full border font-mono text-sm font-bold ${
                  done
                    ? "bg-(--color-cyan) border-(--color-cyan) text-(--color-bg-elevated)"
                    : current
                      ? "border-(--color-cyan) text-(--color-cyan) ring-4 ring-(--color-cyan)/15"
                      : "border-(--color-border) text-(--color-muted)"
                }`}
              >
                {done ? (
                  <svg viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.6" aria-hidden>
                    <path d="M4.5 10.5l3.5 3.5 7.5-8" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                ) : (
                  i + 1
                )}
              </span>
              {s.badge && <span className="text-xs font-mono text-(--color-muted) bg-(--color-bg-elevated) relative px-1">{s.badge}</span>}
            </div>
            <div className={`mt-2 font-display font-semibold leading-snug ${s.state === "todo" ? "text-(--color-muted)" : ""}`}>
              {s.title}
              {done && <span className="sr-only"> (done)</span>}
            </div>
            <p className="mt-1 text-sm text-(--color-muted) leading-snug">{s.text}</p>
            {s.href && s.action && (
              <Link href={s.href} className="mt-2 inline-block text-sm font-semibold text-(--color-cyan) underline underline-offset-2">
                {s.action}
              </Link>
            )}
          </li>
        );
      })}
    </ol>
  );
}

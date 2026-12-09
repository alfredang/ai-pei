import type { ReactNode } from "react";
import { HiChevronDown } from "react-icons/hi2";

/**
 * A collapsible section of the class and module pages, as on ai-mms: the title
 * row opens and closes it. `meta` and `action` sit at the right of the title row
 * (keep form fields out of `action`: a key press in a summary toggles it).
 */
export function Fold({
  id,
  title,
  meta,
  action,
  open,
  children,
}: {
  id: string;
  title: string;
  meta?: ReactNode;
  action?: ReactNode;
  open?: boolean;
  children: ReactNode;
}) {
  return (
    <details id={id} open={open} className="group portal-panel overflow-hidden scroll-mt-20">
      <summary className="cursor-pointer list-none px-5 py-4 flex items-center justify-between gap-3 hover:bg-(--ui-row-hover) [&::-webkit-details-marker]:hidden">
        <h2 className="font-display text-lg font-semibold">{title}</h2>
        <span className="flex items-center gap-3">
          {meta && <span className="text-sm text-(--color-muted)">{meta}</span>}
          {action}
          <HiChevronDown aria-hidden className="h-5 w-5 shrink-0 text-(--color-muted) transition-transform group-open:rotate-180" />
        </span>
      </summary>
      <div className="border-t border-(--color-border) p-5 grid grid-cols-[minmax(0,1fr)] gap-3">{children}</div>
    </details>
  );
}

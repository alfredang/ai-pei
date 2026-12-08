import Link from "next/link";
import type { ReactNode } from "react";
import { HiOutlinePencilSquare } from "react-icons/hi2";

/**
 * Pieces of the course and module cards, laid out as the ai-mms course cards:
 * cover, title, label/value rows with full-width dividers, then a footer with
 * an outlined "View" button and an "Edit" link.
 */
export function CardRows({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="text-sm">
      {rows.map(([k, v]) => (
        <div key={k} className="flex items-center justify-between gap-4 py-2 border-b border-(--ui-row-line) last:border-b-0">
          <dt className="shrink-0 text-(--color-muted)">{k}:</dt>
          <dd className="text-right font-semibold">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function CardCover({ href, src }: { href: string; src: string }) {
  return (
    <Link href={href} tabIndex={-1} aria-hidden>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" width={1200} height={630} loading="lazy" className="w-full h-auto block" />
    </Link>
  );
}

export function CardFooter({ view, viewLabel, edit, editLabel, children }: { view: string; viewLabel: string; edit: string; editLabel: string; children?: ReactNode }) {
  return (
    <div className="px-5 py-4 border-t border-(--color-border) flex items-center gap-3">
      <Link
        href={view}
        className="flex-1 min-w-0 inline-flex items-center justify-center min-h-10 rounded-lg border border-(--ui-btn) text-(--ui-btn) text-sm font-semibold hover:bg-(--ui-btn) hover:text-(--ui-btn-fg) transition-colors"
      >
        {viewLabel}
      </Link>
      <Link href={edit} className="inline-flex items-center gap-1.5 text-sm font-semibold text-(--color-text) hover:text-(--color-cyan)">
        <HiOutlinePencilSquare aria-hidden className="h-4 w-4" />
        {editLabel}
      </Link>
      {children}
    </div>
  );
}

/** Bumped when the cover design changes, so cached covers are not shown. */
export const COVER_VERSION = "2";

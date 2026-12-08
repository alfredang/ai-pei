import { Fragment, type ReactNode } from "react";
import Link from "next/link";
import type { ModuleSummary } from "@/lib/course-module-summaries";
import { plural } from "@/lib/lms";

/** What a module holds, as one line: "10 lessons · 2 materials · 1 exam". */
export function moduleContents(m: Pick<ModuleSummary, "lessons" | "materials" | "exams">): string {
  return [plural(m.lessons, "lesson"), plural(m.materials, "material"), plural(m.exams, "exam")].join(" · ");
}

/**
 * The modules of a course as cards, like the course cards on /admin/courses.
 * A module runs as its own class, so each card opens that module's own page
 * (`?module=N`): its lessons, courseware and exams.
 */
export function ModuleCards({ slug, modules }: { slug: string; modules: ModuleSummary[] }) {
  const base = `/admin/courses/${slug}/lms`;
  return (
    <ul aria-label="Modules" className="grid gap-5 grid-cols-[repeat(auto-fill,minmax(16rem,1fr))]">
      {modules.map((m) => {
        const open = `${base}?module=${m.n}`;
        const rows: [string, ReactNode][] = [
          ["Lessons", m.lessons],
          ["Courseware", m.materials],
          ["Exams", m.exams],
          ["Duration", [m.sessions ? plural(m.sessions, "session") : "", m.hours ? plural(m.hours, "hour") : ""].filter(Boolean).join(" · ") || "—"],
        ];
        return (
          <li
            key={m.id}
            className="rounded-xl border border-(--color-border) bg-(--color-bg-elevated) overflow-hidden flex flex-col hover:border-(--color-cyan) transition-colors"
          >
            <Link href={open} tabIndex={-1} aria-hidden>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/api/course-cover/${encodeURIComponent(slug)}?style=midnight&module=${m.n}`}
                alt=""
                width={1200}
                height={630}
                loading="lazy"
                className="w-full h-auto block"
              />
            </Link>
            <div className="p-5 flex-1 grid content-start gap-3">
              <div className="flex items-center justify-between gap-2 text-xs font-bold uppercase tracking-wider">
                <span className="text-(--color-cyan)">Module {m.n} of {modules.length}</span>
                {m.kind && <span className="text-(--color-muted)">{m.kind}</span>}
              </div>
              <Link href={open} className="font-display text-lg font-semibold leading-snug hover:text-(--color-cyan)">
                {m.title}
              </Link>
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 text-sm items-center">
                {rows.map(([k, v]) => (
                  <Fragment key={k}>
                    <dt className="py-1.5 border-b border-(--ui-row-line) text-(--color-muted)">{k}:</dt>
                    <dd className="py-1.5 border-b border-(--ui-row-line) text-right font-semibold">{v}</dd>
                  </Fragment>
                ))}
              </dl>
            </div>
            <div className="px-5 py-3 border-t border-(--color-border) flex justify-end">
              <Link href={open} className="admin-btn">Open module</Link>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

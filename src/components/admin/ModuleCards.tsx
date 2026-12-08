import type { ReactNode } from "react";
import Link from "next/link";
import type { ModuleSummary } from "@/lib/course-module-summaries";
import { plural } from "@/lib/lms";
import { CardCover, CardFooter, CardRows, COVER_VERSION } from "@/components/admin/CardParts";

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
    <ul aria-label="Modules" className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
      {modules.map((m) => {
        const open = `${base}?module=${m.n}`;
        const rows: [string, ReactNode][] = [
          ["Module", `${m.n} of ${modules.length}`],
          ...(m.kind ? [["Level", m.kind.charAt(0).toUpperCase() + m.kind.slice(1)] as [string, ReactNode]] : []),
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
            <CardCover href={open} src={`/api/course-cover/${encodeURIComponent(slug)}?style=midnight&module=${m.n}&v=${COVER_VERSION}`} />
            <div className="px-5 pt-5 pb-3 flex-1 grid content-start gap-3">
              <Link href={open} className="font-display text-lg font-bold leading-snug hover:text-(--color-cyan)">
                {m.title}
              </Link>
              <CardRows rows={rows} />
            </div>
            <CardFooter view={open} viewLabel="View Module" edit={`/admin/courses/${slug}/edit`} editLabel="Edit Module" />
          </li>
        );
      })}
    </ul>
  );
}

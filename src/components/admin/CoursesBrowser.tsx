"use client";

import Link from "next/link";
import { Fragment, useMemo, useState, type ReactNode } from "react";
import { HiOutlineMagnifyingGlass, HiOutlineSquares2X2, HiOutlineBars3 } from "react-icons/hi2";
import { DeleteCourseButton } from "@/components/admin/DeleteCourseButton";
import type { ModuleSummary } from "@/lib/course-module-summaries";

export type CourseCardRow = {
  id: number;
  slug: string;
  title: string;
  courseCode: string | null;
  status: "draft" | "published" | "archived";
  modules: ModuleSummary[];
  lessons: number;
  sessions: number;
  hours: number;
  price: string | null;
  updated: string; // already formatted on the server
};

const STATUS_CLASS: Record<CourseCardRow["status"], string> = {
  published: "status-ok",
  draft: "status-warn",
  archived: "status-muted",
};

const count = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

/** Every module of a course, each a link to that module's lessons, materials and exams. */
function ModuleList({ c }: { c: CourseCardRow }) {
  if (c.modules.length === 0) return <p className="text-sm text-(--color-muted)">No modules yet.</p>;
  return (
    <ol className="grid gap-1.5">
      {c.modules.map((m) => (
        <li key={m.id}>
          <Link
            href={`/admin/courses/${c.slug}/lms?module=${m.n}`}
            className="group flex items-start gap-3 rounded-lg border border-(--color-border) px-3 py-2 hover:border-(--color-cyan)"
          >
            <span aria-hidden className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-md bg-(--ui-btn) text-xs font-bold text-(--ui-btn-fg)">
              {m.n}
            </span>
            <span className="min-w-0 whitespace-normal">
              <span className="block text-sm font-semibold leading-snug group-hover:text-(--color-cyan)">{m.title}</span>
              <span className="block text-xs text-(--color-muted)">
                {[count(m.lessons, "lesson"), m.sessions ? count(m.sessions, "session") : "", m.hours ? count(m.hours, "hour") : "", m.kind ?? ""]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ol>
  );
}

function StatusPill({ status }: { status: CourseCardRow["status"] }) {
  return <span className={`status-text ${STATUS_CLASS[status]}`} style={{ minWidth: 0 }}>{status}</span>;
}

/**
 * Developer course catalogue as cards, as on the ai-mms Developer dashboard:
 * a General Search bar with the course total, a status filter and a grid/list
 * view switch. Filtering is in the browser; the list is small.
 */
export function CoursesBrowser({
  rows,
  onDelete,
}: {
  rows: CourseCardRow[];
  onDelete: (id: number) => Promise<void>;
}) {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<"" | CourseCardRow["status"]>("");
  const [view, setView] = useState<"grid" | "list">("grid");

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows.filter(
      (r) =>
        (!status || r.status === status) &&
        (!needle || `${r.title} ${r.courseCode ?? ""} ${r.slug} ${r.modules.map((m) => m.title).join(" ")}`.toLowerCase().includes(needle)),
    );
  }, [rows, q, status]);

  const reset = () => {
    setQ("");
    setStatus("");
  };

  return (
    <div className="grid gap-6">
      <div className="portal-panel p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <span className="font-semibold text-(--color-muted)">General Search</span>
          <span className="font-semibold">
            Total Courses <span className="ml-1.5 font-extrabold text-(--color-cyan)">{rows.length}</span>
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label className="relative flex-1 min-w-[16rem]">
            <span className="sr-only">Search courses</span>
            <HiOutlineMagnifyingGlass aria-hidden className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-(--color-muted)" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search course, module, code…"
              className="admin-input pl-10!"
              autoComplete="off"
            />
          </label>
          <label className="flex items-center gap-2 text-sm text-(--color-muted)">
            Status:
            <select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className="admin-input w-auto!">
              <option value="">All</option>
              <option value="published">Published</option>
              <option value="draft">Draft</option>
              <option value="archived">Archived</option>
            </select>
          </label>
          <div className="flex items-center gap-2 text-sm text-(--color-muted)">
            View:
            <div className="theme-switch" role="radiogroup" aria-label="View">
              <button type="button" role="radio" aria-checked={view === "grid"} aria-label="Grid view" title="Grid view" onClick={() => setView("grid")}>
                <HiOutlineSquares2X2 aria-hidden className="h-4 w-4" />
              </button>
              <button type="button" role="radio" aria-checked={view === "list"} aria-label="List view" title="List view" onClick={() => setView("list")}>
                <HiOutlineBars3 aria-hidden className="h-4 w-4" />
              </button>
            </div>
          </div>
          <button type="button" onClick={reset} className="text-sm font-medium text-(--color-muted) hover:text-(--color-text)">
            Reset
          </button>
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="portal-panel p-10 text-center text-(--color-muted)">
          No courses yet. Click <strong>+ New Course</strong> to add one.
        </div>
      ) : shown.length === 0 ? (
        <div className="portal-panel p-10 text-center text-(--color-muted) grid gap-3 justify-items-center">
          <span className="font-semibold text-(--color-text)">No courses match your filters</span>
          <button type="button" onClick={reset} className="admin-btn-ghost">Clear all filters</button>
        </div>
      ) : view === "grid" ? (
        <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((c) => (
            <CourseCard key={c.id} c={c} onDelete={onDelete} />
          ))}
        </ul>
      ) : (
        <div className="portal-panel overflow-x-auto">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Course</th>
                <th>Modules</th>
                <th>Code</th>
                <th>Status</th>
                <th>Updated</th>
                <th className="text-right!">Actions</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((c) => (
                <tr key={c.id}>
                  <td className="max-w-[22rem] whitespace-normal!">
                    <Link href={`/admin/courses/${c.slug}/lms`} className="font-semibold hover:text-(--color-cyan)">{c.title}</Link>
                    <div className="text-xs text-(--color-muted) font-mono truncate">/{c.slug}</div>
                  </td>
                  <td className="min-w-[22rem] max-w-[30rem] align-top!"><ModuleList c={c} /></td>
                  <td className="font-mono text-sm">{c.courseCode || "—"}</td>
                  <td><StatusPill status={c.status} /></td>
                  <td className="text-(--color-muted)">{c.updated}</td>
                  <td>
                    <div className="flex justify-end gap-2">
                      <Actions c={c} onDelete={onDelete} />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function Actions({ c, onDelete }: { c: CourseCardRow; onDelete: (id: number) => Promise<void> }) {
  return (
    <>
      <Link href={`/admin/courses/${c.slug}/edit`} className="admin-btn-ghost">Edit</Link>
      <Link href={`/admin/courses/${c.slug}/lms`} className="admin-btn-ghost">Modules</Link>
      <DeleteCourseButton title={c.title} onConfirm={onDelete.bind(null, c.id)} />
    </>
  );
}

function CourseCard({ c, onDelete }: { c: CourseCardRow; onDelete: (id: number) => Promise<void> }) {
  // A course opens on its modules; the course details are under "Edit".
  const open = `/admin/courses/${c.slug}/lms`;
  const rows: [string, ReactNode][] = [
    ["Course Code", c.courseCode ? <span className="font-mono">{c.courseCode}</span> : "—"],
    ["Duration", [c.sessions ? count(c.sessions, "session") : "", c.hours ? count(c.hours, "hour") : ""].filter(Boolean).join(" · ") || "—"],
    ["Price (incl. GST)", c.price || "—"],
    ["Updated", c.updated],
    ["Status", <StatusPill key="s" status={c.status} />],
  ];
  return (
    <li className="rounded-xl border border-(--color-border) bg-(--color-bg-elevated) overflow-hidden flex flex-col hover:border-(--color-cyan) transition-colors">
      <Link href={open} tabIndex={-1} aria-hidden>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/api/course-cover/${encodeURIComponent(c.slug)}?style=midnight`} alt="" width={1200} height={630} loading="lazy" className="w-full h-auto block" />
      </Link>
      <div className="p-5 flex-1 grid content-start gap-3">
        <Link href={open} className="font-display text-lg font-semibold leading-snug hover:text-(--color-cyan)">
          {c.title}
        </Link>
        <div className="grid gap-2">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-(--color-cyan)">{count(c.modules.length, "module")}</h3>
            <span className="text-xs text-(--color-muted)">{count(c.lessons, "lesson")}</span>
          </div>
          <ModuleList c={c} />
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 text-sm items-center">
          {rows.map(([k, v]) => (
            <Fragment key={k}>
              <dt className="py-1.5 border-b border-(--ui-row-line) text-(--color-muted)">{k}:</dt>
              <dd className="py-1.5 border-b border-(--ui-row-line) text-right font-semibold">{v}</dd>
            </Fragment>
          ))}
        </dl>
      </div>
      <div className="px-5 py-3 border-t border-(--color-border) flex flex-wrap items-center justify-end gap-2">
        <Actions c={c} onDelete={onDelete} />
      </div>
    </li>
  );
}

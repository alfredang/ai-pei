"use client";

import { useEffect, useRef, useState, type DragEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  HiBars3,
  HiChevronDown,
  HiOutlineArrowTopRightOnSquare,
  HiOutlineClipboardDocumentCheck,
  HiOutlineDocumentText,
  HiOutlinePlayCircle,
  HiOutlineTrash,
  HiPlus,
} from "react-icons/hi2";
import type { LessonItemType, LessonSub } from "@/lib/lesson-content";

export type BuilderTopic = { id: number | null; title: string; subs: LessonSub[]; quizCount: number };
export type SaveResult = { ok: true; topics: BuilderTopic[] } | { ok: false; error: string };

type Topic = BuilderTopic & { key: string; open: boolean };
type Drag = { level: "topic" | "sub" | "item"; t: number; s: number; l: number } | null;

const TAG: Record<LessonItemType, string> = { web: "Link", yt: "Video", qz: "Quiz" };
let seq = 0;
const withKeys = (list: BuilderTopic[], open = false): Topic[] => list.map((t) => ({ ...t, key: `t${++seq}`, open }));

function move<T>(list: T[], from: number, to: number): T[] {
  const next = [...list];
  const [x] = next.splice(from, 1);
  next.splice(to, 0, x);
  return next;
}

/**
 * The Lesson builder of a module, as the ai-mms course Lesson builder: topics
 * (collapsible cards), sub topics, and per sub topic URL links, embedded videos
 * and the topic's quiz. Drag the grip to reorder. Nothing is stored until Save.
 */
export function LessonBuilder({
  initial,
  save,
  quizHref,
  doneHref,
}: {
  initial: BuilderTopic[];
  save: (topics: { id: number | null; title: string; subs: LessonSub[] }[]) => Promise<SaveResult>;
  /** The topic's quiz editor, `${quizHref}${topicId}`. */
  quizHref: string;
  /** Where "Save Changes" goes afterwards. */
  doneHref: string;
}) {
  const router = useRouter();
  const [topics, setTopics] = useState<Topic[]>(() => withKeys(initial));
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [armed, setArmed] = useState<string | null>(null);
  const drag = useRef<Drag>(null);
  const [over, setOver] = useState<string | null>(null);

  // Leaving with unsaved changes asks first.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function update(fn: (list: Topic[]) => Topic[], touch = true) {
    setTopics((list) => fn(list));
    if (touch) {
      setDirty(true);
      setMsg(null);
    }
  }
  const setTopic = (ti: number, patch: Partial<Topic>, touch = true) =>
    update((list) => list.map((t, i) => (i === ti ? { ...t, ...patch } : t)), touch);
  const setSubs = (ti: number, fn: (subs: LessonSub[]) => LessonSub[]) => update((list) => list.map((t, i) => (i === ti ? { ...t, subs: fn(t.subs) } : t)));

  const anyOpen = topics.some((t) => t.open);

  async function onSave(thenLeave: boolean) {
    const missing = topics.findIndex((t) => !t.title.trim());
    if (missing >= 0) return setMsg({ ok: false, text: `Topic ${missing + 1} needs a title.` });
    const bad = topics.flatMap((t) => t.subs.flatMap((s) => s.links)).some((l) => l.type !== "qz" && !/^https:\/\/\S+$/.test(l.url.trim()));
    if (bad) return setMsg({ ok: false, text: "Every URL link and video needs a full https:// address. Fill it in or delete the item." });
    setBusy(true);
    setMsg(null);
    const res = await save(topics.map((t) => ({ id: t.id, title: t.title.trim(), subs: t.subs })));
    setBusy(false);
    if (!res.ok) return setMsg({ ok: false, text: res.error });
    const open = new Map(topics.map((t, i) => [i, t.open]));
    setTopics(withKeys(res.topics).map((t, i) => ({ ...t, open: open.get(i) ?? false })));
    setDirty(false);
    if (thenLeave) {
      router.push(doneHref);
      return;
    }
    setMsg({ ok: true, text: "Lesson saved." });
    router.refresh();
  }

  /* Drag to reorder: only the grip arms a row, so the text fields stay selectable. */
  const dragProps = (key: string, at: Exclude<Drag, null>) => ({
    draggable: armed === key,
    onDragStart: (e: DragEvent) => {
      e.stopPropagation();
      drag.current = at;
      e.dataTransfer.effectAllowed = "move";
    },
    onDragEnd: () => {
      drag.current = null;
      setArmed(null);
      setOver(null);
    },
    onDragOver: (e: DragEvent) => {
      const d = drag.current;
      if (!d || d.level !== at.level || (at.level !== "topic" && d.t !== at.t) || (at.level === "item" && d.s !== at.s)) return;
      e.preventDefault();
      e.stopPropagation();
      setOver(key);
    },
    onDrop: (e: DragEvent) => {
      const d = drag.current;
      if (!d || d.level !== at.level) return;
      e.preventDefault();
      e.stopPropagation();
      if (at.level === "topic") update((list) => move(list, d.t, at.t));
      else if (at.level === "sub") setSubs(at.t, (subs) => move(subs, d.s, at.s));
      else setSubs(at.t, (subs) => subs.map((s, i) => (i === at.s ? { ...s, links: move(s.links, d.l, at.l) } : s)));
      drag.current = null;
      setArmed(null);
      setOver(null);
    },
  });
  const grip = (key: string, label: string) => (
    <span
      className="shrink-0 p-1 cursor-grab text-(--color-muted) hover:text-(--color-text)"
      title="Drag to reorder"
      aria-label={label}
      onMouseDown={() => setArmed(key)}
      onMouseUp={() => setArmed(null)}
    >
      <HiBars3 aria-hidden className="h-4 w-4" />
    </span>
  );
  const del = (label: string, onClick: () => void) => (
    <button type="button" onClick={onClick} aria-label={label} title={label} className="shrink-0 inline-flex h-8 w-8 items-center justify-center rounded-md border border-(--ui-bad) text-(--ui-bad) hover:bg-(--ui-row-hover)">
      <HiOutlineTrash aria-hidden className="h-4 w-4" />
    </button>
  );
  const addBtn = (icon: ReactNode, label: string, onClick: () => void, disabled?: string) => (
    <button type="button" onClick={onClick} disabled={!!disabled} title={disabled} className="admin-btn-ghost disabled:opacity-50 disabled:cursor-not-allowed">
      {icon}
      {label}
    </button>
  );
  const dropRing = (key: string) => (over === key ? "outline-2 outline-dashed outline-(--ui-btn) outline-offset-2" : "");

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center justify-end gap-2">
        {topics.length > 0 && (
          <button type="button" className="admin-btn-ghost" aria-expanded={anyOpen} onClick={() => update((list) => list.map((t) => ({ ...t, open: !anyOpen })), false)}>
            {anyOpen ? "Collapse All Topics" : "Expand All Topics"}
          </button>
        )}
        <button type="button" className="admin-btn-ghost" disabled={busy} onClick={() => onSave(false)}>
          {busy ? "Saving…" : "Save & Continue Editing"}
        </button>
        <button type="button" className="admin-btn" disabled={busy} onClick={() => onSave(true)}>
          Save Changes
        </button>
      </div>
      {msg && (
        <p role={msg.ok ? "status" : "alert"} className={`status-text ${msg.ok ? "status-ok" : "status-bad"}`}>
          {msg.text}
        </p>
      )}
      {dirty && !msg && <p className="text-sm text-(--color-muted)">Unsaved changes.</p>}

      {topics.map((t, ti) => {
        const hasQuiz = t.subs.some((s) => s.links.some((l) => l.type === "qz"));
        return (
          <div key={t.key} {...dragProps(t.key, { level: "topic", t: ti, s: -1, l: -1 })} className={`rounded-xl border border-(--color-border) bg-(--color-bg-elevated) overflow-hidden ${dropRing(t.key)}`}>
            <div className="flex items-center gap-2 px-3 py-3">
              {grip(t.key, "Reorder topic")}
              <input
                className="admin-input font-bold"
                aria-label="Topic title"
                placeholder="Topic title"
                value={t.title}
                onChange={(e) => setTopic(ti, { title: e.target.value })}
                onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
              />
              <button
                type="button"
                className="shrink-0 inline-flex h-8 w-8 items-center justify-center rounded-md border border-(--color-border) text-(--color-muted) hover:text-(--color-text)"
                aria-label={t.open ? "Collapse topic" : "Expand topic"}
                aria-expanded={t.open}
                onClick={() => setTopic(ti, { open: !t.open }, false)}
              >
                <HiChevronDown aria-hidden className={`h-4 w-4 transition-transform ${t.open ? "rotate-180" : ""}`} />
              </button>
              {del("Delete topic", () => {
                if (window.confirm("Delete this topic and everything in it?")) update((list) => list.filter((_, i) => i !== ti));
              })}
            </div>
            {t.open && (
              <div className="border-t border-(--color-border) bg-(--color-bg) px-4 py-4 grid gap-4">
                {t.subs.map((s, si) => {
                  const sk = `${t.key}-s${si}`;
                  return (
                    <div key={sk} {...dragProps(sk, { level: "sub", t: ti, s: si, l: -1 })} className={`grid gap-2 ${dropRing(sk)}`}>
                      <div className="flex items-center gap-2">
                        {grip(sk, "Reorder sub topic")}
                        <HiOutlineDocumentText aria-hidden className="h-5 w-5 shrink-0 text-(--ui-ok)" />
                        <input
                          className="admin-input font-semibold"
                          aria-label="Sub topic title"
                          placeholder="Sub topic title"
                          value={s.title}
                          onChange={(e) => setSubs(ti, (subs) => subs.map((x, i) => (i === si ? { ...x, title: e.target.value } : x)))}
                          onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
                        />
                        {del("Delete sub topic", () => {
                          if ((s.title || s.links.length) && !window.confirm("Delete this sub topic and its links, videos and quiz?")) return;
                          setSubs(ti, (subs) => subs.filter((_, i) => i !== si));
                        })}
                      </div>
                      {s.links.map((l, li) => {
                        const lk = `${sk}-l${li}`;
                        const setItem = (patch: Partial<typeof l>) =>
                          setSubs(ti, (subs) => subs.map((x, i) => (i === si ? { ...x, links: x.links.map((y, j) => (j === li ? { ...y, ...patch } : y)) } : x)));
                        return (
                          <div
                            key={lk}
                            {...dragProps(lk, { level: "item", t: ti, s: si, l: li })}
                            className={`ml-9 flex flex-wrap items-center gap-2 rounded-lg border border-(--color-border) px-2 py-1.5 ${l.type === "qz" ? "bg-(--ui-row-hover)" : "bg-(--color-bg-elevated)"} ${dropRing(lk)}`}
                          >
                            {grip(lk, "Reorder item")}
                            <span className={`shrink-0 rounded border px-2 py-0.5 text-xs font-bold uppercase tracking-wide ${l.type === "qz" ? "border-(--ui-ok) text-(--ui-ok)" : l.type === "yt" ? "border-(--ui-bad) text-(--ui-bad)" : "border-(--ui-btn) text-(--ui-btn)"}`}>
                              {TAG[l.type]}
                            </span>
                            <input
                              className="admin-input font-semibold flex-[1_1_30%] min-w-[10rem]"
                              aria-label={`${TAG[l.type]} title`}
                              placeholder="Title"
                              value={l.title}
                              onChange={(e) => setItem({ title: e.target.value })}
                              onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
                            />
                            {l.type === "qz" ? (
                              t.id ? (
                                <a
                                  href={`${quizHref}${t.id}`}
                                  onClick={(e) => {
                                    if (dirty && !window.confirm("You have unsaved changes to the Lesson. Leave without saving?")) e.preventDefault();
                                  }}
                                  className="flex-[1_1_40%] min-w-[12rem] flex items-center justify-between gap-3 rounded-md border border-(--ui-ok) px-3 py-1.5 text-sm hover:bg-(--color-bg-elevated)"
                                >
                                  <span>{t.quizCount ? `${t.quizCount} question${t.quizCount === 1 ? "" : "s"}` : "Click to add questions"}</span>
                                  <span className="font-semibold text-(--ui-ok)">Edit Quiz →</span>
                                </a>
                              ) : (
                                <span className="flex-[1_1_40%] text-sm text-(--color-muted)">Save the Lesson first, then add the questions.</span>
                              )
                            ) : (
                              <input
                                type="url"
                                className="admin-input flex-[1_1_40%] min-w-[12rem]"
                                aria-label={l.type === "yt" ? "YouTube link" : "URL"}
                                placeholder={l.type === "yt" ? "YouTube link (https://www.youtube.com/watch?v=...)" : "https://..."}
                                value={l.url}
                                onChange={(e) => setItem({ url: e.target.value })}
                                onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
                              />
                            )}
                            {del(`Delete ${TAG[l.type].toLowerCase()}`, () => {
                              if (l.type === "qz" && t.quizCount && !window.confirm(`Delete this quiz and its ${t.quizCount} questions when you save?`)) return;
                              setSubs(ti, (subs) => subs.map((x, i) => (i === si ? { ...x, links: x.links.filter((_, j) => j !== li) } : x)));
                            })}
                          </div>
                        );
                      })}
                      <div className="ml-9 flex flex-wrap gap-2">
                        {addBtn(<HiOutlineArrowTopRightOnSquare aria-hidden className="h-4 w-4 text-(--ui-btn)" />, "URL Link", () =>
                          setSubs(ti, (subs) => subs.map((x, i) => (i === si ? { ...x, links: [...x.links, { type: "web", title: "", url: "" }] } : x))),
                        )}
                        {addBtn(<HiOutlinePlayCircle aria-hidden className="h-4 w-4 text-(--ui-bad)" />, "Embed Video", () =>
                          setSubs(ti, (subs) => subs.map((x, i) => (i === si ? { ...x, links: [...x.links, { type: "yt", title: "", url: "" }] } : x))),
                        )}
                        {addBtn(
                          <HiOutlineClipboardDocumentCheck aria-hidden className="h-4 w-4 text-(--ui-ok)" />,
                          "Quiz",
                          () =>
                            setSubs(ti, (subs) =>
                              subs.map((x, i) => (i === si ? { ...x, links: [...x.links, { type: "qz", title: `Topic ${ti + 1} quiz`, url: "" }] } : x)),
                            ),
                          hasQuiz ? "A topic has one quiz; it is already in this topic." : undefined,
                        )}
                      </div>
                    </div>
                  );
                })}
                <div>
                  {addBtn(<HiPlus aria-hidden className="h-4 w-4" />, "Add Sub Topic", () => setSubs(ti, (subs) => [...subs, { title: "", links: [] }]))}
                </div>
              </div>
            )}
          </div>
        );
      })}

      <button
        type="button"
        onClick={() => update((list) => [...list, ...withKeys([{ id: null, title: `Topic ${list.length + 1}: New Topic`, subs: [{ title: "", links: [] }], quizCount: 0 }], true)])}
        className="w-full rounded-xl border-2 border-dashed border-(--color-border) p-3.5 text-sm font-semibold text-(--color-muted) hover:border-(--ui-btn) hover:text-(--ui-btn)"
      >
        + Add Topic
      </button>
    </div>
  );
}

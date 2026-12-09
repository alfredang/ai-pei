/**
 * A topic's lesson content, as the ai-mms Lesson builder: sub topics, each with
 * URL links, embedded videos and the topic's quiz, stored in
 * `course_lessons.content`. The topic itself stays a `course_lessons` row,
 * because sessions, quiz attempts and the timetable point at it.
 *
 * The quiz questions stay in `course_lessons.quiz` (one quiz per topic); a `qz`
 * item marks where it sits and carries its title.
 */
export type LessonItemType = "web" | "yt" | "qz";
export type LessonItem = { type: LessonItemType; title: string; url: string };
export type LessonSub = { title: string; links: LessonItem[] };

const TYPES: readonly LessonItemType[] = ["web", "yt", "qz"];

/** A topic's sub topics; a topic saved before the builder gets one built from its video and quiz. */
export function lessonSubs(l: { content: unknown; videoUrl: string | null; quiz: unknown[]; title: string }): LessonSub[] {
  const stored = cleanSubs(l.content);
  if (stored.length) return stored;
  const links: LessonItem[] = [];
  if (l.videoUrl) links.push({ type: /youtu\.?be/i.test(l.videoUrl) ? "yt" : "web", title: "Lesson video", url: l.videoUrl });
  if (l.quiz.length) links.push({ type: "qz", title: "Quiz", url: "" });
  return links.length ? [{ title: "", links }] : [];
}

/** Validate sub topics from the builder: known item types, https links only, bounded sizes, at most one quiz. */
export function cleanSubs(raw: unknown): LessonSub[] {
  if (!Array.isArray(raw)) return [];
  let quiz = false;
  const subs: LessonSub[] = [];
  for (const s of raw.slice(0, 30)) {
    if (!s || typeof s !== "object") continue;
    const title = String((s as { title?: unknown }).title ?? "").trim().slice(0, 300);
    const links: LessonItem[] = [];
    const rawLinks = (s as { links?: unknown }).links;
    for (const x of Array.isArray(rawLinks) ? rawLinks.slice(0, 30) : []) {
      if (!x || typeof x !== "object") continue;
      const type = (x as { type?: unknown }).type as LessonItemType;
      if (!TYPES.includes(type)) continue;
      const itemTitle = String((x as { title?: unknown }).title ?? "").trim().slice(0, 300);
      if (type === "qz") {
        if (quiz) continue;
        quiz = true;
        links.push({ type, title: itemTitle, url: "" });
        continue;
      }
      const url = String((x as { url?: unknown }).url ?? "").trim().slice(0, 2000);
      if (!/^https:\/\/\S+$/.test(url)) continue;
      links.push({ type, title: itemTitle, url });
    }
    if (title || links.length) subs.push({ title, links });
  }
  return subs;
}

/** True when the sub topics place the topic's quiz. */
export function hasQuizItem(subs: LessonSub[]): boolean {
  return subs.some((s) => s.links.some((l) => l.type === "qz"));
}

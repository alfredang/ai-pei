/**
 * Exam types and the Exam Briefing, as in ai-lms-tms. The developer
 * sets each exam's type (and an optional exam link) in /admin/exams; the
 * trainer publishes an exam for the class from the class page.
 */
import { readSettings, writeSettings } from "@/lib/staff-settings";

export const EXAM_KINDS = [
  { key: "mcq", label: "MCQ" },
  { key: "written", label: "Written Exam" },
  { key: "practical", label: "Practical Exam" },
  { key: "case_study", label: "Case Study" },
  { key: "assignment", label: "Assignment" },
] as const;

export type ExamKind = (typeof EXAM_KINDS)[number]["key"];

export function readExamKind(v: unknown): ExamKind {
  return EXAM_KINDS.find((k) => k.key === v)?.key ?? "mcq";
}

export function examKindLabel(v: string): string {
  return EXAM_KINDS.find((k) => k.key === v)?.label ?? "Exam";
}

/** MCQ, Written Exam, Practical Exam, Case Study, Assignment, then by id. */
export function byExamKind<T extends { kind: string; id: number }>(a: T, b: T): number {
  const i = (k: string) => {
    const n = EXAM_KINDS.findIndex((x) => x.key === k);
    return n < 0 ? EXAM_KINDS.length : n;
  };
  return i(a.kind) - i(b.kind) || a.id - b.id;
}

/** An exam link must be a full https:// address (a Google Doc or Form, a OneDrive file). */
export function readExamLink(v: unknown): string | null {
  const s = String(v ?? "").trim().slice(0, 2000);
  return /^https:\/\/\S+$/.test(s) ? s : null;
}

const BRIEFING_KEY = "exam_briefing";

/** The standard briefing, for live online classes; shown when the setting is blank. */
export const DEFAULT_EXAM_BRIEFING = [
  "Keep your camera on for the whole exam",
  "Put away your phone and close every application the exam does not need",
  "No photos, screenshots or recordings of the exam questions",
  "No discussion with anyone during the exam",
  "Ask the teacher in the live class if a question is unclear",
  "Submit your answers before the time is up",
];

/** The briefing points (one per line in the setting), or the standard briefing. */
export async function getExamBriefing(): Promise<{ points: string[]; custom: string }> {
  const { [BRIEFING_KEY]: custom } = await readSettings([BRIEFING_KEY]);
  const points = custom.split("\n").map((l) => l.trim()).filter(Boolean);
  return { points: points.length ? points : DEFAULT_EXAM_BRIEFING, custom };
}

export async function saveExamBriefing(text: string): Promise<void> {
  const clean = text.split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 30).map((l) => l.slice(0, 300)).join("\n");
  await writeSettings({ [BRIEFING_KEY]: clean });
}

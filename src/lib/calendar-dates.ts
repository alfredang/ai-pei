/**
 * Date maths for the Student, Teacher and Admin Calendars (Day / Week / Month,
 * as ai-lms-tms MyCalendarView). Dates are YYYY-MM-DD text in Singapore time;
 * all arithmetic is in UTC so the server's time zone never shifts a day.
 * Pure module: used by the pages and by the client calendar.
 */
export type CalView = "day" | "week" | "month";
export const CAL_VIEWS: CalView[] = ["day", "week", "month"];

const DAY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const pad = (n: number) => String(n).padStart(2, "0");
const toDate = (d: string) => new Date(`${d}T00:00:00Z`);
const toText = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;

export const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export function parseView(v: string | undefined): CalView {
  return CAL_VIEWS.includes(v as CalView) ? (v as CalView) : "month";
}

export function parseDay(d: string | undefined, today: string): string {
  return d && DAY.test(d) && toText(toDate(d)) === d ? d : today;
}

export function addDays(d: string, n: number): string {
  const x = toDate(d);
  x.setUTCDate(x.getUTCDate() + n);
  return toText(x);
}

/** Monday-first weekday index (Mon = 0 … Sun = 6). */
const mondayIndex = (d: string) => (toDate(d).getUTCDay() + 6) % 7;

/** The 42 days (six weeks, Monday first) shown for the month of `d`. */
export function monthGrid(d: string): string[] {
  const first = `${d.slice(0, 7)}-01`;
  const start = addDays(first, -mondayIndex(first));
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
}

/** The seven days (Monday first) of the week of `d`. */
export function weekDays(d: string): string[] {
  const start = addDays(d, -mondayIndex(d));
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

/** The dates a view shows. */
export function rangeFor(view: CalView, d: string): { from: string; to: string } {
  if (view === "day") return { from: d, to: d };
  if (view === "week") return { from: weekDays(d)[0], to: weekDays(d)[6] };
  const grid = monthGrid(d);
  return { from: grid[0], to: grid[grid.length - 1] };
}

/** One step back or forward: a day, a week or a month (to its 1st). */
export function shift(view: CalView, d: string, dir: 1 | -1): string {
  if (view === "day") return addDays(d, dir);
  if (view === "week") return addDays(d, 7 * dir);
  const x = toDate(d);
  return toText(new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + dir, 1)));
}

export function longDate(d: string): string {
  return toDate(d).toLocaleDateString("en-GB", { weekday: "short", day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });
}

export function titleFor(view: CalView, d: string): string {
  if (view === "day") return longDate(d);
  if (view === "week") {
    const [a, b] = [weekDays(d)[0], weekDays(d)[6]];
    const fmt = (x: string, withMonth: boolean, withYear: boolean) =>
      toDate(x).toLocaleDateString("en-GB", { day: "numeric", ...(withMonth ? { month: "short" } : {}), ...(withYear ? { year: "numeric" } : {}), timeZone: "UTC" });
    return `${fmt(a, a.slice(0, 7) !== b.slice(0, 7), a.slice(0, 4) !== b.slice(0, 4))} – ${fmt(b, true, true)}`;
  }
  return `${MONTH_NAMES[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`;
}

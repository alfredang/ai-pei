/** Class days and their sessions, named as on ai-mms: "Day 1 Evening · Mon 4 Jan". */
export type SessionLabel = {
  day: number; // 1 = the class's first date
  part: "AM" | "PM" | "Evening" | "Session";
  short: string; // "Day 1 Evening"
  label: string; // "Day 1 Evening · Mon 4 Jan"
};

type SessionDate = { id: number; sessionDate: string; startTime: string | null };

function partOf(startTime: string | null): SessionLabel["part"] {
  if (!startTime) return "Session";
  const hour = Number(startTime.slice(0, 2));
  return hour < 12 ? "AM" : hour < 18 ? "PM" : "Evening";
}

/** "Mon 4 Jan" */
export function shortDay(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).replace(",", "");
}

/** Labels for every session of one class; pass all of them, in date and time order. */
export function sessionLabels(sessions: SessionDate[]): Map<number, SessionLabel> {
  const dates = [...new Set(sessions.map((s) => s.sessionDate))].sort();
  const parts = sessions.map((s) => `${s.sessionDate} ${partOf(s.startTime)}`);
  return new Map(
    sessions.map((s, i) => {
      const day = dates.indexOf(s.sessionDate) + 1;
      const part = partOf(s.startTime);
      // Two sessions of the same part on one day are told apart by their start time.
      const twice = parts.filter((p) => p === parts[i]).length > 1 && s.startTime;
      const short = `Day ${day} ${part}${twice ? ` (${s.startTime})` : ""}`;
      return [s.id, { day, part, short, label: `${short} · ${shortDay(s.sessionDate)}` }];
    }),
  );
}

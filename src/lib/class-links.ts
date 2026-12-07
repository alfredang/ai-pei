/**
 * Links a class shares with its members: the WhatsApp group invite, "Add to
 * Google Calendar" for a session, and each member's signed calendar feed.
 */
import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * A WhatsApp group invite, as `https://chat.whatsapp.com/<code>`. Anything
 * else (a phone link, another site) is refused: null.
 */
export function normaliseWhatsappUrl(raw: unknown): string | null {
  const m = /^(?:https?:\/\/)?chat\.whatsapp\.com\/(?:invite\/)?([A-Za-z0-9_-]{10,64})(?:[/?#].*)?$/.exec(String(raw ?? "").trim());
  return m ? `https://chat.whatsapp.com/${m[1]}` : null;
}

type SessionLike = { sessionDate: string; startTime: string | null; endTime: string | null; title: string | null };

const compact = (date: string, time?: string | null) => date.replace(/-/g, "") + (time ? `T${time.replace(":", "")}00` : "");

function nextDay(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/** Start and end in Google/iCalendar local form; all day when the session has no time. */
function span(s: SessionLike): { start: string; end: string; allDay: boolean } {
  if (!s.startTime) return { start: compact(s.sessionDate), end: compact(nextDay(s.sessionDate)), allDay: true };
  // A session with no end time is taken as three hours.
  const [h, m] = s.startTime.split(":").map(Number);
  const fallback = `${String(Math.min(23, h + 3)).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  return { start: compact(s.sessionDate, s.startTime), end: compact(s.sessionDate, s.endTime ?? fallback), allDay: false };
}

/** Opens Google Calendar with the session filled in (Singapore time, the live class link as the location). */
export function googleCalendarUrl(s: SessionLike, opts: { classTitle: string; runCode: string; meetingUrl: string | null; classUrl: string }): string {
  const { start, end, allDay } = span(s);
  const q = new URLSearchParams({
    action: "TEMPLATE",
    text: `${opts.classTitle}${s.title ? `: ${s.title}` : ""}`,
    dates: `${start}/${end}`,
    details: [`Course Run ID ${opts.runCode}`, opts.meetingUrl ? `Join the live class: ${opts.meetingUrl}` : "", `Class page: ${opts.classUrl}`].filter(Boolean).join("\n"),
    ...(opts.meetingUrl ? { location: opts.meetingUrl } : {}),
    ...(allDay ? {} : { ctz: "Asia/Singapore" }),
  });
  return `https://calendar.google.com/calendar/render?${q}`;
}

/** Signs a member's calendar feed, so calendar apps can read it without signing in. */
export function calendarFeedSig(userId: number): string {
  return createHmac("sha256", process.env.AUTH_SECRET ?? "").update(`lms-calendar-feed:${userId}`).digest("hex").slice(0, 32);
}

export function calendarFeedPath(userId: number): string {
  return `/api/lms/calendar/${userId}/${calendarFeedSig(userId)}`;
}

export function calendarFeedSigValid(userId: number, sig: string): boolean {
  const a = Buffer.from(sig);
  const b = Buffer.from(calendarFeedSig(userId));
  return a.length === b.length && timingSafeEqual(a, b);
}

const esc = (v: string) => v.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/([,;])/g, "\\$1");

/** Fold a content line at 75 octets, as RFC 5545 asks. */
function fold(line: string): string {
  const out: string[] = [];
  let rest = line;
  while (Buffer.byteLength(rest) > 74) {
    let cut = 74;
    while (Buffer.byteLength(rest.slice(0, cut)) > 74) cut--;
    out.push(rest.slice(0, cut));
    rest = ` ${rest.slice(cut)}`;
  }
  out.push(rest);
  return out.join("\r\n");
}

export type FeedEvent = SessionLike & { id: number; classId: number; classTitle: string; runCode: string; meetingUrl: string | null };

/** An iCalendar feed of class sessions, in Singapore time. */
export function calendarFeed(events: FeedEvent[], origin: string, name: string): string {
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
  const host = new URL(origin).host;
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Tertiary Infotech Academy//LMS//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${esc(name)}`,
    "X-WR-TIMEZONE:Asia/Singapore",
    "BEGIN:VTIMEZONE",
    "TZID:Asia/Singapore",
    "BEGIN:STANDARD",
    "DTSTART:19700101T000000",
    "TZOFFSETFROM:+0800",
    "TZOFFSETTO:+0800",
    "TZNAME:+08",
    "END:STANDARD",
    "END:VTIMEZONE",
  ];
  for (const e of events) {
    const { start, end, allDay } = span(e);
    const classUrl = `${origin}/lms/classes/${e.classId}`;
    lines.push(
      "BEGIN:VEVENT",
      `UID:lms-session-${e.id}@${host}`,
      `DTSTAMP:${stamp}`,
      allDay ? `DTSTART;VALUE=DATE:${start}` : `DTSTART;TZID=Asia/Singapore:${start}`,
      allDay ? `DTEND;VALUE=DATE:${end}` : `DTEND;TZID=Asia/Singapore:${end}`,
      `SUMMARY:${esc(`${e.classTitle}${e.title ? `: ${e.title}` : ""}`)}`,
      `DESCRIPTION:${esc([`Course Run ID ${e.runCode}`, e.meetingUrl ? `Join the live class: ${e.meetingUrl}` : "", `Class page: ${classUrl}`].filter(Boolean).join("\n"))}`,
      ...(e.meetingUrl ? [`LOCATION:${esc(e.meetingUrl)}`] : []),
      `URL:${classUrl}`,
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}

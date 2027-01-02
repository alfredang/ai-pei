/**
 * Google Calendar sync: every class session is an event on the academy's
 * calendar, with the live class link and the class's teachers and enrolled
 * students as guests. It uses the Gmail OAuth account (Settings → Credentials),
 * whose token must carry the calendar scope, and is off until a calendar is
 * chosen there (`google_calendar_id`).
 *
 * A class taught alongside another course (the setting `calendar_classes`,
 * `{ "<classId>": { calendarId?, skipDates? } }`) writes to that course's
 * calendar and makes no event on the dates that course already has one: its
 * students are guests on those (owner, 2 Jan 2027).
 *
 * Event ids are derived from the class and session ids, so a sync can be
 * repeated safely and needs no column of its own.
 *
 * Google Meet: a live online class with no live class link gets one Meet,
 * created on its first session's event and saved as the class's link
 * (`classes.meeting_url`); every session's event then carries that same Meet.
 */
import { google, type calendar_v3 } from "googleapis";
import { and, asc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { classes, classMembers, classSessions, courses, settings, users } from "@/db/schema";
import { getCredential } from "./secrets";
import { escalate, resolveEscalation } from "./escalations";

const SGT = "Asia/Singapore";

/** A calendar id from what an admin pastes: a "?cid=" link, an id (it contains "@"), or "primary". */
export function parseCalendarId(raw: string): string | null {
  const v = raw.trim();
  if (!v) return null;
  const cid = /[?&]cid=([^&#]+)/.exec(v);
  if (cid) {
    const decoded = Buffer.from(decodeURIComponent(cid[1]), "base64").toString("utf8");
    return /^[\x21-\x7e]+@[\x21-\x7e]+$/.test(decoded) ? decoded : decodeURIComponent(cid[1]);
  }
  if (v === "primary" || /^[^\s@]+@[^\s@]+$/.test(v)) return v;
  return null;
}

async function calendarClient(): Promise<{ calendar: calendar_v3.Calendar; calendarId: string } | null> {
  const [target, clientId, clientSecret, refreshToken] = await Promise.all([
    getCredential("google_calendar_id"),
    getCredential("gmail_client_id"),
    getCredential("gmail_client_secret"),
    getCredential("gmail_refresh_token"),
  ]);
  const calendarId = parseCalendarId(target ?? "");
  if (!calendarId || !clientId || !clientSecret || !refreshToken) return null;
  const auth = new google.auth.OAuth2(clientId, clientSecret);
  auth.setCredentials({ refresh_token: refreshToken });
  return { calendar: google.calendar({ version: "v3", auth }), calendarId };
}

/** True when a calendar is chosen and the Google account is set. */
export async function calendarSyncOn(): Promise<boolean> {
  return (await calendarClient()) !== null;
}

/** Google event ids allow only a–v and 0–9. */
const eventId = (classId: number, sessionId: number) => `tiapei${classId}s${sessionId}`;

const status = (err: unknown) => Number((err as { code?: number; status?: number }).code ?? (err as { status?: number }).status);

function nextDay(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

function times(s: { sessionDate: string; startTime: string | null; endTime: string | null }) {
  if (!s.startTime) return { start: { date: s.sessionDate }, end: { date: nextDay(s.sessionDate) } };
  // A session with no end time is taken as three hours.
  const [h, m] = s.startTime.split(":").map(Number);
  const end = s.endTime ?? `${String(Math.min(23, h + 3)).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  return {
    start: { dateTime: `${s.sessionDate}T${s.startTime}:00+08:00`, timeZone: SGT },
    end: { dateTime: `${s.sessionDate}T${end}:00+08:00`, timeZone: SGT },
  };
}

/** A Google Meet link's code ("abc-defg-hij"), or null for any other link. */
function meetCode(url: string | null | undefined): string | null {
  return /^https:\/\/meet\.google\.com\/([a-z]{3}-[a-z]{4}-[a-z]{3})\/?$/.exec((url ?? "").trim())?.[1] ?? null;
}

/** The conference data that attaches an existing Meet to an event. */
function meetConference(code: string): calendar_v3.Schema$ConferenceData {
  return {
    conferenceId: code,
    conferenceSolution: { key: { type: "hangoutsMeet" } },
    entryPoints: [{ entryPointType: "video", uri: `https://meet.google.com/${code}`, label: `meet.google.com/${code}` }],
  };
}

/** Write one event: update it, or create it with its fixed id if it is not there yet. */
async function saveEvent(calendar: calendar_v3.Calendar, calendarId: string, id: string, body: calendar_v3.Schema$Event) {
  try {
    return (await calendar.events.update({ calendarId, eventId: id, requestBody: body, sendUpdates: "none", conferenceDataVersion: 1 })).data;
  } catch (err) {
    if (status(err) !== 404) throw err;
    return (await calendar.events.insert({ calendarId, requestBody: { id, ...body }, sendUpdates: "none", conferenceDataVersion: 1 })).data;
  }
}

export type CalendarSyncResult =
  | { status: "off" }
  | { status: "ok"; saved: number; removed: number }
  | { status: "error"; message: string };

/**
 * Make the calendar match a class: one event per session, none for sessions
 * that no longer exist or for a cancelled class. Guests are never emailed.
 */
export async function syncClassCalendar(classId: number, origin: string): Promise<CalendarSyncResult> {
  try {
    const client = await calendarClient();
    if (!client) return { status: "off" };
    const { calendar } = client;
    const [shared] = await db.select({ value: settings.value }).from(settings).where(eq(settings.key, "calendar_classes")).limit(1);
    const own = (shared?.value as Record<string, { calendarId?: string; skipDates?: string[] }> | undefined)?.[String(classId)];
    const calendarId = parseCalendarId(own?.calendarId ?? "") ?? client.calendarId;

    const [row] = await db
      .select({ c: classes, courseTitle: courses.title })
      .from(classes)
      .innerJoin(courses, eq(courses.id, classes.courseId))
      .where(eq(classes.id, classId))
      .limit(1);
    const sessions = row && row.c.status !== "cancelled"
      ? (await db.select().from(classSessions).where(eq(classSessions.classId, classId)).orderBy(asc(classSessions.sessionDate)))
          .filter((s) => !own?.skipDates?.includes(s.sessionDate))
      : [];
    const guests = row
      ? await db
          .select({ email: users.email, name: users.name })
          .from(classMembers)
          .innerJoin(users, eq(users.id, classMembers.userId))
          .where(and(eq(classMembers.classId, classId), eq(classMembers.status, "enrolled")))
      : [];
    const attendees = [...new Map(guests.map((g) => [g.email.toLowerCase(), { email: g.email, displayName: g.name }])).values()];

    const title = row ? row.c.title ?? row.courseTitle : "";
    const eventBody = (s: (typeof sessions)[number], meetingUrl: string | null): calendar_v3.Schema$Event => {
      const code = meetCode(meetingUrl);
      return {
        summary: `${title}${s.title ? `: ${s.title}` : ""}`,
        description: [
          `Course Run ID ${row.c.runCode}`,
          meetingUrl ? `Join the live class: ${meetingUrl}` : "",
          `Class page: ${origin}/lms/classes/${classId}`,
        ].filter(Boolean).join("\n"),
        location: meetingUrl ?? row.c.venue ?? undefined,
        ...times(s),
        attendees,
        guestsCanInviteOthers: false,
        guestsCanSeeOtherGuests: false,
        status: "confirmed",
        extendedProperties: { private: { tiaClass: String(classId) } },
        // Without a Meet link this clears any conference left on the event.
        conferenceData: code ? meetConference(code) : undefined,
      };
    };

    // A live online class with no link gets one Meet, made on its first session's event.
    let meetingUrl = row?.c.meetingUrl?.trim() || null;
    if (row && sessions.length > 0 && !meetingUrl && row.c.mode === "online") {
      const first = sessions[0];
      const made = await saveEvent(calendar, calendarId, eventId(classId, first.id), {
        ...eventBody(first, null),
        conferenceData: { createRequest: { requestId: `tiapei${classId}-${Date.now()}`, conferenceSolutionKey: { type: "hangoutsMeet" } } },
      });
      const link = made.hangoutLink && meetCode(made.hangoutLink) ? `https://meet.google.com/${meetCode(made.hangoutLink)}` : null;
      if (link) {
        // Two syncs at once: the first link saved wins and both use it.
        const saved = await db.update(classes).set({ meetingUrl: link }).where(and(eq(classes.id, classId), sql`coalesce(trim(${classes.meetingUrl}), '') = ''`)).returning({ id: classes.id });
        const [now] = saved.length ? [{ meetingUrl: link }] : await db.select({ meetingUrl: classes.meetingUrl }).from(classes).where(eq(classes.id, classId));
        meetingUrl = now?.meetingUrl?.trim() || link;
      }
    }

    const wanted = new Set<string>();
    for (const s of sessions) {
      const id = eventId(classId, s.id);
      wanted.add(id);
      await saveEvent(calendar, calendarId, id, eventBody(s, meetingUrl));
    }

    // Events of this class whose session is gone.
    let removed = 0;
    let pageToken: string | undefined;
    do {
      const page = await calendar.events.list({
        calendarId,
        privateExtendedProperty: [`tiaClass=${classId}`],
        maxResults: 250,
        pageToken,
      });
      for (const ev of page.data.items ?? []) {
        if (!ev.id || wanted.has(ev.id)) continue;
        await calendar.events.delete({ calendarId, eventId: ev.id, sendUpdates: "none" });
        removed++;
      }
      pageToken = page.data.nextPageToken ?? undefined;
    } while (pageToken);

    await resolveEscalation("calendar_sync_failed", `class:${classId}`);
    return { status: "ok", saved: wanted.size, removed };
  } catch (err) {
    const message = (err as Error).message || "Google Calendar refused the request";
    console.error(`[google-calendar] class ${classId} not synced: ${message}`);
    await escalate("calendar_sync_failed", `class:${classId}`, `Class ${classId}: ${message}`, `/admin/classes/${classId}`);
    return { status: "error", message };
  }
}

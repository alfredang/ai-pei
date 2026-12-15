import { calendarFeedPath } from "@/lib/class-links";
import { requestOrigin } from "@/lib/request-origin";
import { CopyLinkButton } from "@/components/portal/CopyLinkButton";

const HINT = "Subscribe once and every session, with its live class link, stays up to date in your own calendar. Keep the link private: it shows class times.";

/**
 * The calendar toolbar's subscribe buttons. Calendar apps fetch the feed
 * without a sign-in, so it is a signed link of the user's own.
 */
export async function CalendarSyncLinks({ userId }: { userId: number }) {
  const feedUrl = `${await requestOrigin()}${calendarFeedPath(userId)}.ics`;
  const webcal = feedUrl.replace(/^https?:/, "webcal:");
  return (
    <>
      <a href={`https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}`} target="_blank" rel="noopener noreferrer" className="portal-btn-sm" title={HINT}>Add to Google Calendar</a>
      <a href={webcal} className="portal-btn-ghost" title={HINT}>Apple or Outlook</a>
      <CopyLinkButton value={feedUrl} label="Copy ICS link" />
    </>
  );
}

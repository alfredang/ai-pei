import { calendarFeedPath } from "@/lib/class-links";
import { requestOrigin } from "@/lib/request-origin";
import { CopyLinkButton } from "@/components/portal/CopyLinkButton";

const HINT = "Subscribe once and every session, with its live class link, stays up to date in your own calendar. Keep the link private: it shows class times.";

const ITEM = "block rounded px-3 py-2 hover:bg-(--ui-row-hover)";

/**
 * The calendar toolbar's subscribe buttons. Calendar apps fetch the feed
 * without a sign-in, so it is a signed link of the user's own.
 */
export async function CalendarSyncLinks({ userId }: { userId: number }) {
  const feedUrl = `${await requestOrigin()}${calendarFeedPath(userId)}.ics`;
  const webcal = feedUrl.replace(/^https?:/, "webcal:");
  const outlook = `url=${encodeURIComponent(feedUrl)}&name=${encodeURIComponent("Tertiary Infotech Academy classes")}`;
  return (
    <>
      <a href={`https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}`} target="_blank" rel="noopener noreferrer" className="portal-btn-sm" title={HINT}>Add to Google Calendar</a>
      {/* A webcal: link opens only where a desktop calendar app handles it, so Outlook gets its own web links. */}
      <details className="relative">
        <summary className="portal-btn-ghost cursor-pointer list-none [&::-webkit-details-marker]:hidden" title={HINT}>Apple or Outlook ▾</summary>
        <div className="absolute right-0 z-20 mt-1 grid w-56 gap-0.5 rounded-lg border border-(--color-border) bg-(--color-bg-elevated) p-1 text-sm shadow-lg">
          <a href={`https://outlook.live.com/calendar/0/addfromweb?${outlook}`} target="_blank" rel="noopener noreferrer" className={ITEM}>Outlook.com</a>
          <a href={`https://outlook.office.com/calendar/0/addfromweb?${outlook}`} target="_blank" rel="noopener noreferrer" className={ITEM}>Outlook (work or school)</a>
          <a href={webcal} className={ITEM}>Apple Calendar (Mac, iPhone)</a>
        </div>
      </details>
      <CopyLinkButton value={feedUrl} label="Copy ICS link" />
    </>
  );
}

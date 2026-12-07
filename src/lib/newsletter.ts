import crypto from "crypto";
import { and, asc, count, eq, notExists, sql } from "drizzle-orm";
import { db } from "@/db";
import { newsletterCampaigns, newsletterSends, newsletterSubscribers } from "@/db/staff-schema";
import { sendSystemEmail } from "@/lib/email";
import { fillTemplate, getEmailTemplate } from "@/lib/email-templates";

/** Gmail caps a Workspace sender at ~2,000 messages a day; send in small batches. */
export const SEND_BATCH = 40;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function newToken(): string {
  return crypto.randomBytes(24).toString("hex");
}

function siteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL || "https://www.tertiaryinfotech.edu.sg").replace(/\/$/, "");
}

export function unsubscribeUrl(token: string): string {
  return `${siteUrl()}/api/newsletter/unsubscribe?t=${encodeURIComponent(token)}`;
}

/**
 * Parse pasted lines like "email", "email, name" or "name <email>".
 * Returns valid unique entries and the lines that could not be read.
 */
export function parseSubscriberLines(text: string): { entries: { email: string; name: string | null }[]; bad: string[] } {
  const seen = new Set<string>();
  const entries: { email: string; name: string | null }[] = [];
  const bad: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    let email = "";
    let name: string | null = null;
    const angle = line.match(/^(.*)<([^>]+)>\s*$/);
    if (angle) {
      name = angle[1].trim().replace(/^"|"$/g, "") || null;
      email = angle[2].trim();
    } else {
      const [a, ...rest] = line.split(/[,;\t]/);
      email = a.trim();
      name = rest.join(" ").trim() || null;
    }
    email = email.toLowerCase();
    if (!EMAIL_RE.test(email)) {
      bad.push(line);
      continue;
    }
    if (seen.has(email)) continue;
    seen.add(email);
    entries.push({ email, name });
  }
  return { entries, bad };
}

/** Add subscribers; an existing email keeps its row (and its unsubscribe choice). Returns how many were new. */
export async function addSubscribers(entries: { email: string; name: string | null }[], source: string): Promise<number> {
  let added = 0;
  for (const e of entries) {
    const rows = await db
      .insert(newsletterSubscribers)
      .values({ email: e.email, name: e.name, source, token: newToken() })
      .onConflictDoNothing({ target: newsletterSubscribers.email })
      .returning({ id: newsletterSubscribers.id });
    added += rows.length;
  }
  return added;
}

/** Subscribers who should get this campaign and have not been sent it yet. */
function pendingWhere(campaignId: number) {
  return and(
    eq(newsletterSubscribers.status, "subscribed"),
    notExists(
      db
        .select({ one: sql`1` })
        .from(newsletterSends)
        .where(and(eq(newsletterSends.campaignId, campaignId), eq(newsletterSends.subscriberId, newsletterSubscribers.id))),
    ),
  );
}

export async function countPending(campaignId: number): Promise<number> {
  const [row] = await db.select({ n: count() }).from(newsletterSubscribers).where(pendingWhere(campaignId));
  return row?.n ?? 0;
}

/** The campaign body with the newsletter footer for one subscriber. */
export async function composeFor(
  campaign: { subject: string; html: string },
  token: string,
): Promise<{ subject: string; html: string }> {
  const footer = fillTemplate(await getEmailTemplate("newsletter_footer"), { UNSUBSCRIBE_URL: unsubscribeUrl(token) });
  return { subject: campaign.subject, html: `${campaign.html}\n${footer.html}` };
}

/**
 * Send the next batch of a campaign. Each recipient is recorded in
 * newsletter_sends before moving on, so re-running never mails anyone twice.
 * Returns the batch result and how many are still waiting.
 */
export async function sendCampaignBatch(
  campaignId: number,
): Promise<{ sent: number; failed: number; remaining: number; firstError: string | null }> {
  const [campaign] = await db.select().from(newsletterCampaigns).where(eq(newsletterCampaigns.id, campaignId)).limit(1);
  if (!campaign) throw new Error("Campaign not found.");
  if (campaign.status === "sent") return { sent: 0, failed: 0, remaining: 0, firstError: null };

  await db
    .update(newsletterCampaigns)
    .set({ status: "sending", updatedAt: new Date() })
    .where(eq(newsletterCampaigns.id, campaignId));

  const batch = await db
    .select()
    .from(newsletterSubscribers)
    .where(pendingWhere(campaignId))
    .orderBy(asc(newsletterSubscribers.id))
    .limit(SEND_BATCH);
  let sent = 0;
  let failed = 0;
  let firstError: string | null = null;

  // A credentials problem fails every message: stop at once and record nothing,
  // so everyone is still waiting once Gmail is fixed.
  const fatal = /credentials|invalid_grant|unauthorized|invalid_client/i;

  for (const sub of batch) {
    let error: string | null = null;
    try {
      const mail = await composeFor(campaign, sub.token);
      await sendSystemEmail({ to: sub.email, subject: mail.subject, html: mail.html });
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    }
    if (error && fatal.test(error)) {
      firstError ??= error;
      break;
    }
    await db
      .insert(newsletterSends)
      .values({ campaignId, subscriberId: sub.id, status: error ? "failed" : "sent", error })
      .onConflictDoNothing();
    if (error) {
      failed++;
      firstError ??= error;
    } else {
      sent++;
    }
  }

  const remaining = await countPending(campaignId);
  await db
    .update(newsletterCampaigns)
    .set({
      sentCount: sql`${newsletterCampaigns.sentCount} + ${sent}`,
      failedCount: sql`${newsletterCampaigns.failedCount} + ${failed}`,
      // Nothing went out (e.g. Gmail not set up): a draft stays an editable draft.
      status: remaining === 0 ? "sent" : sent + failed === 0 && campaign.status === "draft" ? "draft" : "sending",
      sentAt: remaining === 0 ? new Date() : null,
      updatedAt: new Date(),
    })
    .where(eq(newsletterCampaigns.id, campaignId));

  return { sent, failed, remaining, firstError };
}

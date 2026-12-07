import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { newsletterSubscribers } from "@/db/staff-schema";

/**
 * One-click unsubscribe from the link in every newsletter footer.
 * GET shows a plain confirmation; POST supports mail clients' one-click
 * "List-Unsubscribe-Post". The token is random per subscriber.
 */
async function unsubscribe(token: string | null): Promise<boolean> {
  if (!token || !/^[a-f0-9]{16,64}$/i.test(token)) return false;
  const rows = await db
    .update(newsletterSubscribers)
    .set({ status: "unsubscribed", unsubscribedAt: new Date() })
    .where(and(eq(newsletterSubscribers.token, token)))
    .returning({ id: newsletterSubscribers.id });
  return rows.length > 0;
}

function page(ok: boolean): Response {
  const title = ok ? "You're unsubscribed" : "Link not recognised";
  const body = ok
    ? "You will no longer receive newsletters from Tertiary Infotech Academy."
    : "This unsubscribe link is not valid. If you keep receiving newsletters, reply to one and we will remove you.";
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title></head>
<body style="font-family:Inter,Arial,sans-serif;color:#0B1F17;background:#F3F7F5;margin:0;padding:48px 16px">
<div style="max-width:480px;margin:auto;background:#fff;border-radius:12px;padding:32px;box-shadow:0 1px 3px rgba(0,0,0,.08)">
<h1 style="font-size:22px;margin:0 0 12px">${title}</h1><p style="color:#4F6358;line-height:1.6">${body}</p>
<p style="margin-top:24px"><a href="/" style="color:#047857">Tertiary Infotech Academy</a></p></div></body></html>`;
  return new Response(html, { status: ok ? 200 : 400, headers: { "content-type": "text/html; charset=utf-8" } });
}

export async function GET(req: Request) {
  return page(await unsubscribe(new URL(req.url).searchParams.get("t")));
}

export async function POST(req: Request) {
  const ok = await unsubscribe(new URL(req.url).searchParams.get("t"));
  return new Response(null, { status: ok ? 204 : 400 });
}

import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getAdminSession } from "@/lib/admin-role";
import { hasAnyRole } from "@/lib/roles";
import { requestOrigin } from "@/lib/request-origin";
import { qboConnect } from "@/lib/quickbooks";

export const dynamic = "force-dynamic";

const PAGE = "/admin/company/quickbooks";

function sameState(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

/** Intuit returns here with ?code&realmId&state after the admin chose the company. */
export async function GET(req: Request) {
  const origin = await requestOrigin();
  const back = (q: string) => NextResponse.redirect(`${origin}${PAGE}?${q}`);
  const session = await getAdminSession();
  if (!session || !hasAnyRole(session.roles, ["admin"])) return NextResponse.redirect(`${origin}/adminlogin?from=${encodeURIComponent(PAGE)}`);

  const url = new URL(req.url);
  const jar = await cookies();
  const expected = jar.get("qbo_oauth_state")?.value ?? "";
  jar.delete({ name: "qbo_oauth_state", path: "/api/admin/quickbooks" });
  const error = url.searchParams.get("error");
  if (error) return back(`err=${encodeURIComponent(`QuickBooks did not connect: ${error}`)}`);
  const state = url.searchParams.get("state") ?? "";
  const code = url.searchParams.get("code") ?? "";
  const realmId = url.searchParams.get("realmId") ?? "";
  if (!expected || !sameState(state, expected)) return back(`err=${encodeURIComponent("The QuickBooks sign-in expired or did not start here. Press Connect to QuickBooks again.")}`);
  if (!code || !/^\d+$/.test(realmId)) return back(`err=${encodeURIComponent("QuickBooks returned no company.")}`);
  try {
    await qboConnect(code, realmId, origin, session.email);
  } catch (err) {
    return back(`err=${encodeURIComponent(err instanceof Error ? err.message : "QuickBooks did not connect.")}`);
  }
  return back(`msg=${encodeURIComponent("QuickBooks is connected. Choose the course fee item, then switch Auto invoice on.")}`);
}

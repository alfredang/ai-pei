import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { hasStaffRole } from "@/lib/admin-guard";
import { requestOrigin } from "@/lib/request-origin";
import { newOAuthState, qboAuthorizeUrl } from "@/lib/quickbooks";

export const dynamic = "force-dynamic";

const PAGE = "/admin/company/quickbooks";

/** Start Intuit's consent ("Connect to QuickBooks", Admin only). The callback checks the state cookie. */
export async function GET(req: Request) {
  const origin = await requestOrigin();
  if (!(await hasStaffRole(["admin"]))) return NextResponse.redirect(`${origin}/adminlogin?from=${encodeURIComponent(PAGE)}`);
  // The admin confirms this is ai-pei's own Intuit app: reusing ai-lms-tms's or HRMS's app would share their connection.
  if (new URL(req.url).searchParams.get("own") !== "1") {
    return NextResponse.redirect(`${origin}${PAGE}?err=${encodeURIComponent("Tick that the Client ID is ai-pei's own Intuit app, not the ai-lms-tms or HRMS app.")}`);
  }
  const state = newOAuthState();
  const url = await qboAuthorizeUrl(origin, state);
  if (!url) return NextResponse.redirect(`${origin}${PAGE}?err=${encodeURIComponent("Save the QuickBooks Client ID and Secret on Settings → Credentials first.")}`);
  (await cookies()).set("qbo_oauth_state", state, { httpOnly: true, secure: origin.startsWith("https"), sameSite: "lax", path: "/api/admin/quickbooks", maxAge: 600 });
  return NextResponse.redirect(url);
}

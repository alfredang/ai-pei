import { NextResponse } from "next/server";
import { syncAuthorized } from "@/lib/sync-auth";
import { publishDue } from "@/lib/blog-pipeline";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Publish blog posts whose Tue/Fri slot has arrived. The app runs no timers,
 * so an external scheduler calls this (e.g. every 10 minutes) with
 * `Authorization: Bearer <SYNC_API_TOKEN>`. Safe to call any number of times.
 */
export async function POST(req: Request) {
  if (!(await syncAuthorized(req))) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }
  const result = await publishDue();
  return NextResponse.json({ ok: true, ...result });
}

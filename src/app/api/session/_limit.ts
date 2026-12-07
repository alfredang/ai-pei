import { NextResponse } from "next/server";
import { checkRateLimit, clientIp } from "@/lib/rate-limit";

/** Returns a 429 response when over the limit, else null. */
export function limited(req: Request, bucket: string, limit: number, key = ""): NextResponse | null {
  const r = checkRateLimit(`session:${bucket}:${clientIp(req)}:${key}`, { limit, windowMs: 10 * 60 * 1000 });
  if (r.ok) return null;
  return NextResponse.json(
    { error: `Too many attempts. Please wait ${Math.ceil(r.retryAfterSec / 60)} minute(s) and try again.` },
    { status: 429 },
  );
}

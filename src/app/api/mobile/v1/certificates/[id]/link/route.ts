import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { certificates } from "@/db/schema";
import { certificateViewPath, mobileUser, unauthorised } from "@/lib/mobile-auth";
import { requestOrigin } from "@/lib/request-origin";

/** A short-lived link that shows one of the user's own certificates in the app's browser. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await mobileUser(req);
  if (!user) return unauthorised();
  const certId = Number((await params).id);
  const [row] = Number.isInteger(certId)
    ? await db.select({ id: certificates.id }).from(certificates).where(and(eq(certificates.id, certId), eq(certificates.userId, user.id))).limit(1)
    : [];
  if (!row) return NextResponse.json({ error: "Certificate not found." }, { status: 404 });
  return NextResponse.json({ url: `${await requestOrigin()}${certificateViewPath(row.id)}` });
}

import { NextResponse } from "next/server";
import { mobileUser, publicUser, unauthorised } from "@/lib/mobile-auth";

export async function GET(req: Request) {
  const user = await mobileUser(req);
  if (!user) return unauthorised();
  return NextResponse.json({ user: publicUser(user) });
}

import { NextResponse } from "next/server";
import { issueCode, deliverCode } from "@/lib/login-codes";
import { normaliseEmail } from "@/lib/portal-auth";
import { findOpenClass, normaliseRunCode, type RegistrationPayload } from "@/lib/class-registration";
import { limited } from "../_limit";

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const email = normaliseEmail(body.email);
  const name = String(body.name ?? "").trim().slice(0, 255);
  const phone = String(body.phone ?? "").trim().slice(0, 50) || null;
  const runCode = normaliseRunCode(body.runCode);
  const role = body.role === "teacher" ? "teacher" : "student";

  if (name.length < 2) return NextResponse.json({ error: "Enter your name as shown on your passport." }, { status: 400 });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  }
  const tooMany = limited(req, "register", 10);
  if (tooMany) return tooMany;

  const found = await findOpenClass(runCode);
  if (!found.ok) return NextResponse.json({ error: found.reason }, { status: 404 });

  const payload: RegistrationPayload = { name, phone, runCode, role };
  const code = await issueCode(email, "register", payload);
  try {
    await deliverCode(email, code, "register");
  } catch {
    return NextResponse.json({ error: "We could not send the email just now. Please try again shortly." }, { status: 502 });
  }
  return NextResponse.json({ ok: true, className: found.cls.title ?? found.cls.runCode });
}

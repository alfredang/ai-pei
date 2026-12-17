import { NextResponse } from "next/server";
import { redeemCode } from "@/lib/login-codes";
import { normaliseEmail } from "@/lib/portal-auth";
import { applyRegistration, type RegistrationPayload } from "@/lib/class-registration";
import { startSession } from "@/lib/session";
import { normaliseRoles } from "@/lib/roles";
import { limited } from "../_limit";
import { escalate } from "@/lib/escalations";

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const email = normaliseEmail(body.email);
  const code = String(body.code ?? "").replace(/\D/g, "");
  if (code.length !== 6) return NextResponse.json({ error: "Enter the 6-digit code from the email." }, { status: 400 });
  const tooMany = limited(req, "register-verify", 30);
  if (tooMany) return tooMany;

  const redeemed = await redeemCode(email, "register", code);
  if (!redeemed.ok) return NextResponse.json({ error: redeemed.reason }, { status: 400 });

  const result = await applyRegistration(email, redeemed.payload as RegistrationPayload);
  if (!result.ok) return NextResponse.json({ error: result.reason }, { status: 400 });
  if (!result.user.active) {
    return NextResponse.json({ error: "This account is switched off. Please contact the academy." }, { status: 403 });
  }

  const p = redeemed.payload as RegistrationPayload;
  const roles = normaliseRoles(result.user.roles);
  if (p.role === "student") {
    await startSession(result.user, "student");
    return NextResponse.json({ ok: true, redirect: `/lms/classes/${result.cls.id}` });
  }
  // Teacher: pending until an admin approves. Sign them in only if they
  // already use the portal (e.g. an approved teacher joining another class).
  const pending = result.memberStatus === "pending";
  const message = pending
    ? `Thank you. Your request to teach ${result.cls.runCode} is waiting for approval by the academy.`
    : result.memberStatus === "withdrawn"
      ? `Your place as a teacher of ${result.cls.runCode} was closed. Please contact the academy.`
      : `You are already a teacher of ${result.cls.runCode}.`;
  if (pending) {
    await escalate(
      "teacher_pending",
      `class:${result.cls.id}:user:${result.user.id}`,
      `${result.user.name} (${result.user.email}) asked to teach ${result.cls.runCode}.`,
      `/admin/classes/${result.cls.id}`,
    );
  }
  if (roles.includes("teacher") || roles.includes("student")) {
    await startSession(result.user, roles.includes("teacher") ? "teacher" : "student");
    return NextResponse.json({ ok: true, redirect: "/lms", message });
  }
  return NextResponse.json({ ok: true, message });
}

"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { HiArrowRight, HiCheckCircle } from "react-icons/hi2";
import { TurnstileWidget } from "@/components/forms/TurnstileWidget";

const fieldClass = "min-h-12 w-full rounded-lg border border-(--color-border) bg-(--color-bg) px-3.5 py-2.5 text-base text-(--color-text) placeholder:text-(--color-muted) focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-(--color-cyan)";
const labelClass = "mb-1.5 block text-sm font-semibold";

/**
 * Registration for one programme. POSTs to /api/apply with the programme
 * fixed and the affiliate's ?ref= code, so it is saved in affiliate_referrals
 * against the affiliate and shows on /admin/affiliates/referrals.
 */
export function ProgrammeRegistrationForm({
  programme,
  intake,
  refCode,
}: {
  programme: string;
  /** The one intake open for registration; students cannot pick another. */
  intake: string;
  refCode: string | null;
}) {
  const [sending, setSending] = useState(false);
  const [submittedEmail, setSubmittedEmail] = useState("");
  const [error, setError] = useState("");
  const [turnstileToken, setTurnstileToken] = useState("");
  const [verificationAttempt, setVerificationAttempt] = useState(0);
  const inFlight = useRef(false);
  const confirmation = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (submittedEmail) confirmation.current?.focus();
  }, [submittedEmail]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    const data = new FormData(event.currentTarget);
    const value = (key: string) => String(data.get(key) ?? "").trim();

    inFlight.current = true;
    setSending(true);
    setError("");
    try {
      const response = await fetch("/api/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: value("name"),
          email: value("email"),
          phone: value("phone"),
          nationality: value("nationality"),
          program: programme,
          preferredStart: intake,
          mode: "Online",
          message: value("message") || null,
          acknowledged: data.get("acknowledged") === "on",
          ref: refCode,
          turnstileToken,
        }),
      });
      if (response.ok) {
        setSubmittedEmail(value("email"));
        return;
      }
      const body: { error?: unknown } | null = await response.json().catch(() => null);
      if (response.status === 429) {
        setError("Too many attempts. Please wait a few minutes before trying again.");
      } else if (body?.error === "Captcha verification failed") {
        setError("The security check expired or could not finish. Please try again.");
      } else {
        setError("We couldn’t send your registration. Check your details and try again.");
      }
    } catch {
      setError("We couldn’t connect. Check your internet connection and try again.");
    } finally {
      inFlight.current = false;
      setSending(false);
      setTurnstileToken("");
      setVerificationAttempt((n) => n + 1);
    }
  }

  if (submittedEmail) {
    return (
      <div ref={confirmation} tabIndex={-1} role="status" className="rounded-xl border border-(--color-border) bg-(--color-bg-elevated) p-6 outline-(--color-cyan)">
        <HiCheckCircle aria-hidden className="mb-2 size-8 text-(--color-cyan)" />
        <h2 className="font-display text-2xl font-bold">Registration received</h2>
        <p className="mt-2 text-sm leading-relaxed text-(--color-muted)">
          Thank you. Admissions will email <strong className="break-all text-(--color-text)">{submittedEmail}</strong> within
          3–5 business days to confirm your place in {intake}, then send your student contract and fee schedule.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} aria-labelledby="registration-form-title" aria-busy={sending} className="space-y-4 rounded-xl border border-(--color-border) bg-(--color-bg-elevated) p-5 sm:p-7">
      <div>
        <h2 id="registration-form-title" className="font-display text-2xl font-bold">Student registration</h2>
        <p className="mt-1 text-sm text-(--color-muted)">No payment is needed now. We invoice you after you sign your contract.</p>
      </div>

      <dl className="grid gap-3 sm:grid-cols-[1fr_auto]">
        <div className="rounded-lg border border-(--color-border) bg-(--color-bg) px-3.5 py-2.5">
          <dt className="text-xs font-semibold text-(--color-muted)">Programme</dt>
          <dd className="font-semibold">{programme}</dd>
        </div>
        <div className="rounded-lg border border-(--color-border) bg-(--color-bg) px-3.5 py-2.5">
          <dt className="text-xs font-semibold text-(--color-muted)">Intake</dt>
          <dd className="font-semibold whitespace-nowrap">{intake}</dd>
        </div>
      </dl>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className={labelClass} htmlFor="reg-name">Full name (as in passport)</label>
          <input id="reg-name" name="name" autoComplete="name" maxLength={255} required className={fieldClass} />
        </div>
        <div>
          <label className={labelClass} htmlFor="reg-email">Email address</label>
          <input id="reg-email" name="email" type="email" autoComplete="email" maxLength={255} required className={fieldClass} />
        </div>
        <div>
          <label className={labelClass} htmlFor="reg-phone">Phone (with country code)</label>
          <input id="reg-phone" name="phone" type="tel" autoComplete="tel" minLength={5} maxLength={50} placeholder="+65 9123 4567" required className={fieldClass} />
        </div>
        <div>
          <label className={labelClass} htmlFor="reg-nationality">Nationality</label>
          <input id="reg-nationality" name="nationality" autoComplete="country-name" maxLength={100} required className={fieldClass} />
        </div>
      </div>

      <div>
        <label className={labelClass} htmlFor="reg-message">Message (optional)</label>
        <textarea id="reg-message" name="message" rows={3} maxLength={5000} placeholder="Your current role, education background or questions about the programme" className={fieldClass} />
      </div>

      <div className="rounded-lg border border-(--color-border) bg-(--color-bg) p-4 text-sm">
        <p className="font-semibold">Please note</p>
        <ul className="mt-1.5 list-disc space-y-1 ps-5 text-(--color-muted)">
          <li>Classes are live online, led by an instructor. You can join from anywhere.</li>
          <li>Admissions confirms your place in {intake} by email. Your student contract then sets out the class dates and the official fee schedule.</li>
          <li>This is a part-time programme. It does not lead to a Student&apos;s Pass or any other pass to live in Singapore.</li>
        </ul>
        <label className="mt-3 flex cursor-pointer items-start gap-3">
          <input type="checkbox" name="acknowledged" required className="mt-1 size-4 accent-(--color-cyan)" />
          <span>I understand and agree to the above.</span>
        </label>
      </div>

      {error && <p role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm font-medium text-red-800">{error}</p>}

      <button type="submit" disabled={sending} className="btn-primary min-h-12 w-full justify-center gap-2 disabled:opacity-60">
        {sending ? "Submitting…" : "Submit my registration"}
        {!sending && <HiArrowRight aria-hidden className="size-4" />}
      </button>
      <p className="text-xs leading-relaxed text-(--color-muted)">
        We use your details only to process your registration. <Link href="/privacy.html" className="font-semibold text-(--color-cyan) underline underline-offset-2">Privacy policy</Link>
      </p>
      <TurnstileWidget key={verificationAttempt} onToken={setTurnstileToken} />
    </form>
  );
}

"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { HiArrowRight, HiCheckCircle, HiChevronDown, HiClock } from "react-icons/hi2";
import { Container } from "@/components/layout/Container";
import { TurnstileWidget } from "@/components/forms/TurnstileWidget";

const FULL_CERTIFICATE = "Full Certificate (all modules)";
const fieldClass = "min-h-12 w-full rounded-lg border border-(--color-border) bg-(--color-bg) px-3.5 py-2.5 text-base text-(--color-text) placeholder:text-(--color-muted) focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-(--color-cyan)";
const labelClass = "mb-1.5 block text-sm font-semibold";
const money = new Intl.NumberFormat("en-SG", { maximumFractionDigits: 2 });
const formatFee = (amount: number) => `S$${money.format(amount)}`;

type Promotion = {
  beforeGst: number;
  includingGst: number;
  instalment: number;
  dates: string;
  /** The standard fee, shown struck through beside the promotional fee. */
  original?: { incl: number; excl: number };
};

export function CourseRegisterForm({
  courseTitle,
  courseSlug,
  preferredIntake,
  promotion,
}: {
  courseTitle: string;
  courseSlug: string;
  preferredIntake?: string;
  promotion?: Promotion;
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
    const name = String(data.get("name") ?? "").trim();
    const email = String(data.get("email") ?? "").trim();
    if (!name) {
      setError("Enter your name so Admissions knows who to contact.");
      event.currentTarget.querySelector<HTMLInputElement>('[name="name"]')?.focus();
      return;
    }

    inFlight.current = true;
    setSending(true);
    setError("");
    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          phone: String(data.get("phone") ?? "").trim() || null,
          module: FULL_CERTIFICATE,
          message: String(data.get("message") ?? "").trim() || null,
          course: courseTitle,
          source: `course-${courseSlug}`,
          turnstileToken,
        }),
      });

      if (response.ok) {
        setSubmittedEmail(email);
        return;
      }

      const body: { error?: unknown } | null = await response.json().catch(() => null);
      if (response.status === 429) {
        setError("Too many attempts. Please wait a few minutes before trying again.");
      } else if (body?.error === "Captcha verification failed") {
        setError("The security check expired or could not finish. Please try again.");
      } else {
        setError("We couldn’t send your enquiry. Check your details and try again.");
      }
    } catch {
      setError("We couldn’t connect. Check your internet connection and try again.");
    } finally {
      inFlight.current = false;
      setSending(false);
      setTurnstileToken("");
      setVerificationAttempt((value) => value + 1);
    }
  }

  return (
    <section id="register" aria-labelledby="course-register-title" className="border-y border-(--color-border) bg-(--color-bg-deeper) py-4">
      <Container width="default">
        <div className="overflow-hidden rounded-2xl border border-(--color-border) bg-(--color-bg-elevated) shadow-card lg:grid lg:grid-cols-[0.9fr_1.1fr]">
          <div data-theme="dark" className="bg-(--color-bg-elevated) p-5 text-(--color-text) sm:p-7 lg:p-8">
            {preferredIntake && (
              <p className="mb-2 text-sm font-semibold text-(--color-cyan)">{preferredIntake}</p>
            )}
            <h2 id="course-register-title" className="font-display text-[clamp(1.85rem,4vw,3.15rem)] leading-[1.05] font-extrabold">
              Register your interest
            </h2>
            <p className="mt-2.5 max-w-md text-sm leading-relaxed text-(--color-muted) sm:text-base">
              {courseTitle}
            </p>
            {promotion && (
              <div aria-label="Full certificate promotion" className="mt-4 border-s-2 border-(--color-cyan) bg-(--color-bg)/60 px-3.5 py-2.5">
                <p className="text-sm font-semibold">Full certificate promotion</p>
                <p className="mt-1 flex flex-wrap items-baseline gap-x-2.5">
                  {promotion.original && (
                    <del className="font-display text-xl leading-none font-bold text-(--color-muted) decoration-2">
                      <span className="sr-only">Original fee </span>{formatFee(promotion.original.incl)}
                    </del>
                  )}
                  <strong className="font-display text-3xl leading-none text-(--color-cyan)">
                    {promotion.original && <span className="sr-only">Promotional fee </span>}
                    {formatFee(promotion.includingGst)}
                  </strong>
                  <span className="text-xs">including GST</span>
                </p>
                <p className="mt-1 text-xs leading-relaxed text-(--color-muted)">
                  {promotion.original && <><del>{formatFee(promotion.original.excl)}</del>{" "}</>}
                  {formatFee(promotion.beforeGst)} before GST · {promotion.dates}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-(--color-muted)">
                  Two instalments of {formatFee(promotion.instalment)} including GST
                </p>
              </div>
            )}
            <p className="mt-4 flex items-start gap-2 text-sm leading-relaxed text-(--color-muted)">
              <HiClock aria-hidden className="mt-0.5 size-5 shrink-0 text-(--color-cyan)" />
              Admissions usually replies within 3–5 business days with intake and enrolment details.
            </p>
          </div>

          <div className="p-5 sm:p-7 lg:p-8">
            {submittedEmail ? (
              <div ref={confirmation} tabIndex={-1} role="status" className="rounded-lg border border-(--color-border) bg-(--color-bg) p-5 outline-(--color-cyan)">
                <HiCheckCircle aria-hidden className="mb-2 size-8 text-(--color-cyan)" />
                <h3 className="font-display text-2xl font-bold">Enquiry received</h3>
                <p className="mt-2 text-sm leading-relaxed text-(--color-muted)">
                  Admissions will reply to <strong className="break-all text-(--color-text)">{submittedEmail}</strong> within 3–5 business days.
                </p>
              </div>
            ) : (
              <form onSubmit={onSubmit} aria-labelledby="course-enquiry-title" aria-busy={sending} className="space-y-3.5">
                <div>
                  <h3 id="course-enquiry-title" className="font-display text-2xl font-bold">Send an enquiry</h3>
                  <p className="mt-1 text-sm text-(--color-muted)">Start with your name and email. No payment is required.</p>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className={labelClass} htmlFor="course-enquiry-name">Full name</label>
                    <input id="course-enquiry-name" name="name" autoComplete="name" maxLength={255} required className={fieldClass} />
                  </div>
                  <div>
                    <label className={labelClass} htmlFor="course-enquiry-email">Email address</label>
                    <input id="course-enquiry-email" name="email" type="email" autoComplete="email" maxLength={255} required className={fieldClass} />
                  </div>
                </div>

                <details className="group rounded-lg border border-(--color-border) bg-(--color-bg) [&_summary::-webkit-details-marker]:hidden">
                  <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-3.5 py-2 text-sm font-semibold text-(--color-cyan)">
                    Add optional details
                    <HiChevronDown aria-hidden className="size-4 shrink-0 transition-transform group-open:rotate-180" />
                  </summary>
                  <div className="grid gap-3 border-t border-(--color-border) p-3.5">
                    <div>
                      <label className={labelClass} htmlFor="course-enquiry-phone">Phone number</label>
                      <input id="course-enquiry-phone" name="phone" type="tel" autoComplete="tel" maxLength={50} className={fieldClass} />
                    </div>
                    <div>
                      <label className={labelClass} htmlFor="course-enquiry-message">Message for Admissions</label>
                      <textarea id="course-enquiry-message" name="message" defaultValue={preferredIntake ?? ""} rows={2} maxLength={10000} className={fieldClass} />
                    </div>
                  </div>
                </details>

                {error && <p role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm font-medium text-red-800">{error}</p>}

                <button type="submit" disabled={sending} className="btn-primary min-h-12 w-full justify-center gap-2 disabled:opacity-60">
                  {sending ? "Sending…" : "Send my enquiry"}
                  {!sending && <HiArrowRight aria-hidden className="size-4" />}
                </button>
                <p className="text-xs leading-relaxed text-(--color-muted)">
                  We use your details to respond to your enquiry. <Link href="/privacy.html" className="font-semibold text-(--color-cyan) underline underline-offset-2">Privacy policy</Link>
                </p>
                <TurnstileWidget key={verificationAttempt} onToken={setTurnstileToken} />
              </form>
            )}
          </div>
        </div>
      </Container>
    </section>
  );
}

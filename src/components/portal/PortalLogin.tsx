"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";
import {
  HiAcademicCap,
  HiCalendarDays,
  HiClipboardDocumentCheck,
  HiCodeBracket,
  HiMegaphone,
  HiUserGroup,
} from "react-icons/hi2";

type Portal = "learner" | "admin";
type Step = "email" | "code" | "password";

const OAUTH_ERRORS: Record<string, string> = {
  "not-authorized": "This Google account has no staff access here. Ask an admin to add your email.",
  oauth: "Google sign-in did not finish. Please try again.",
  AccessDenied: "This Google account has no staff access here. Ask an admin to add your email.",
};

async function post(url: string, body: unknown) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "Something went wrong. Please try again.");
  return data as { ok: true; redirect?: string; message?: string; className?: string };
}

/* ────────────────────────────────────────────────────────────────────────── */

type Brand = { shortName: string; logoUrl: string | null };

export function PortalLogin({ portal, brand }: { portal: Portal; brand: Brand }) {
  const params = useSearchParams();
  const next = params.get("next") ?? params.get("from") ?? "";
  const urlError = params.get("error");
  const isAdmin = portal === "admin";
  // A student who opened a contract link lands here first: say why, and leave out the registration form.
  const forContract = !isAdmin && next.startsWith("/lms/contracts/");

  return (
    <main className="portal-login">
      <section data-theme="dark" className="portal-login-welcome">
        <div className="portal-login-glow" aria-hidden />
        <Link href="/" className="portal-login-brand">
          <BrandMark brand={brand} />
        </Link>
        {isAdmin ? <StaffWelcome /> : forContract ? <ContractWelcome /> : <LearnerWelcome initialRunCode={params.get("class") ?? ""} initialEmail={params.get("email") ?? ""} />}
      </section>
      <section className="portal-login-form">
        {/* Stacked (mobile) layout: the sign-in card comes first, so it carries the brand. */}
        <Link href="/" className="lg:hidden flex items-center gap-3 w-full max-w-md mb-6">
          <BrandMark brand={brand} />
        </Link>
        <SignInCard portal={portal} next={next} forContract={forContract} urlError={urlError ? (OAUTH_ERRORS[urlError] ?? OAUTH_ERRORS.oauth) : null} />
      </section>
    </main>
  );
}

function BrandMark({ brand }: { brand: Brand }) {
  return (
    <>
      {brand.logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={brand.logoUrl} alt="" className="w-11 h-11 rounded-lg object-contain bg-white/95 p-0.5" />
      ) : (
        <span className="w-11 h-11 rounded-lg bg-gradient-to-br from-(--color-purple) to-(--color-cyan) grid place-items-center font-mono font-bold">TI</span>
      )}
      <span className="font-display text-xl font-bold">{brand.shortName}</span>
    </>
  );
}

/* ─── Left panels ────────────────────────────────────────────────────────── */

const STAFF_FEATURES = [
  { icon: HiCodeBracket, title: "Courses and lessons", body: "Developers build each course: lessons, slides, student guides and teacher-only materials." },
  { icon: HiClipboardDocumentCheck, title: "Exams", body: "Write exam papers once per course; teachers open them per class and grade C or NYC." },
  { icon: HiCalendarDays, title: "Classes and rosters", body: "Every intake is a class with a Course Run ID, sessions, teachers and enrolled students." },
  { icon: HiMegaphone, title: "Website and leads", body: "Marketing edits pages and the journal, and follows up enquiries and affiliate referrals." },
  { icon: HiUserGroup, title: "Users and roles", body: "Admins give each person one or more roles: Student, Teacher, Developer, Marketing, Admin." },
];

function StaffWelcome() {
  return (
    <div className="relative">
      <p className="portal-kicker mb-3">Staff portal</p>
      <h1 className="font-display text-[clamp(1.6rem,2.6vw,2.3rem)] font-bold leading-tight">
        Welcome to the <span className="gradient-text">staff portal</span>
      </h1>
      <p className="mt-3 text-(--color-muted) max-w-xl">
        One place to run the academy: courses, exams, classes, the website and the people behind them.
      </p>
      <ul className="portal-login-features mt-6">
        {STAFF_FEATURES.map(({ icon: Icon, title, body }) => (
          <li key={title}>
            <Icon className="w-5 h-5 text-(--color-cyan) shrink-0 mt-0.5" aria-hidden />
            <div>
              <div className="font-semibold">{title}</div>
              <div className="text-sm text-(--color-muted)">{body}</div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ContractWelcome() {
  return (
    <div className="relative">
      <p className="portal-kicker mb-3">Student contract</p>
      <h1 className="font-display text-[clamp(1.6rem,2.6vw,2.3rem)] font-bold leading-tight">
        Read and sign your <span className="gradient-text">student contract</span>
      </h1>
      <p className="mt-3 text-(--color-muted) max-w-xl">
        Your contract carries your identity number, so it opens only after you sign in. Read it, sign on the screen, and we email you the signed PDF.
      </p>
    </div>
  );
}

function LearnerWelcome({ initialRunCode, initialEmail }: { initialRunCode: string; initialEmail: string }) {
  return (
    <div className="relative grid gap-6 xl:grid-cols-[1fr_15rem] items-start">
      <div>
        <p className="portal-kicker mb-3">Learning management system</p>
        <h1 className="font-display text-[clamp(1.6rem,2.6vw,2.3rem)] font-bold leading-tight">
          Your <span className="gradient-text">live online classes</span>, in one place
        </h1>
        <p className="mt-3 text-(--color-muted)">
          Class links, materials, announcements, attendance and exams for your Advanced Certificate. New here?
          Register with the Course Run ID from your course administrator.
        </p>
        <RegisterCard initialRunCode={initialRunCode} initialEmail={initialEmail} />
      </div>
      <Image
        src="/images/admissions/admissions-vietnam.webp"
        alt="Illustration of an adult student studying online from home"
        width={480}
        height={600}
        className="hidden xl:block rounded-xl object-cover h-full max-h-[26rem] w-full border border-(--color-border)"
        priority
      />
    </div>
  );
}

/* ─── Registration (learner panel) ───────────────────────────────────────── */

function RegisterCard({ initialRunCode, initialEmail }: { initialRunCode: string; initialEmail: string }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState(initialEmail);
  const [runCode, setRunCode] = useState(initialRunCode);
  const [role, setRole] = useState<"student" | "teacher">("student");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"form" | "code" | "done">("form");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await post("/api/session/register", { name, email, runCode, role });
      setNotice(`We emailed a 6-digit code to ${email} to confirm your registration for ${r.className}.`);
      setStep("code");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function confirm(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await post("/api/session/register-verify", { email, code });
      if (r.redirect) {
        window.location.href = r.redirect;
        return;
      }
      setNotice(r.message ?? "Thank you. Your registration is waiting for approval.");
      setStep("done");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="portal-register mt-5">
      <h2 className="font-display text-lg font-semibold">New student or teacher registration</h2>
      {step === "form" && (
        <form onSubmit={submit} className="mt-3 grid gap-3">
          <Field label="Name" id="reg-name">
            <input id="reg-name" required value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" placeholder="As shown on your passport" className="portal-input" />
          </Field>
          <Field label="Email" id="reg-email">
            <input id="reg-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" placeholder="you@example.com" className="portal-input" />
          </Field>
          <div className="grid sm:grid-cols-[1fr_auto] gap-3 items-end">
            <Field label="Course Run ID" id="reg-run">
              <input id="reg-run" required value={runCode} onChange={(e) => setRunCode(e.target.value.toUpperCase())} placeholder="TGS-2026065022-01-2027" className="portal-input font-mono tracking-wider" />
            </Field>
            <fieldset>
              <legend className="portal-label">I am a</legend>
              <div className="portal-segment" role="radiogroup">
                {(["student", "teacher"] as const).map((r) => (
                  <label key={r} className={role === r ? "is-active" : ""}>
                    <input type="radio" name="reg-role" value={r} checked={role === r} onChange={() => setRole(r)} className="sr-only" />
                    {r === "student" ? "Student" : "Teacher"}
                  </label>
                ))}
              </div>
            </fieldset>
          </div>
          {role === "teacher" && (
            <p className="text-sm text-(--color-muted)">Teacher registrations are checked by the academy before the class opens to you.</p>
          )}
          {error && <p role="alert" className="portal-error">{error}</p>}
          <button type="submit" disabled={busy} className="portal-btn">{busy ? "Sending code…" : "Register"}</button>
        </form>
      )}
      {step === "code" && (
        <form onSubmit={confirm} className="mt-3 grid gap-3">
          {notice && <p className="text-sm">{notice}</p>}
          <Field label="6-digit code" id="reg-code">
            <CodeInput id="reg-code" value={code} onChange={setCode} />
          </Field>
          {error && <p role="alert" className="portal-error">{error}</p>}
          <button type="submit" disabled={busy || code.length !== 6} className="portal-btn">{busy ? "Confirming…" : "Confirm and continue"}</button>
          <button type="button" onClick={() => { setStep("form"); setCode(""); setError(null); }} className="portal-link text-left">Change my details</button>
        </form>
      )}
      {step === "done" && <p className="mt-3 text-sm" role="status">✓ {notice}</p>}
    </div>
  );
}

/* ─── Sign-in card (right panel) ─────────────────────────────────────────── */

function SignInCard({ portal, next, forContract, urlError }: { portal: Portal; next: string; forContract: boolean; urlError: string | null }) {
  const isAdmin = portal === "admin";
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(urlError);
  const [notice, setNotice] = useState<string | null>(null);
  const [googleEnabled, setGoogleEnabled] = useState(false);

  useEffect(() => {
    if (!isAdmin) return;
    fetch("/api/auth/providers")
      .then((r) => (r.ok ? r.json() : {}))
      .then((p: Record<string, unknown>) => setGoogleEnabled(Boolean(p?.google)))
      .catch(() => setGoogleEnabled(false));
  }, [isAdmin]);

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const sendCode = (e?: React.FormEvent) => {
    e?.preventDefault();
    return run(async () => {
      await post("/api/session/send-code", { email, portal });
      setNotice(`We sent a 6-digit code to ${email}. It expires in 10 minutes.`);
      setCode("");
      setStep("code");
    });
  };

  const verify = (e: React.FormEvent) => {
    e.preventDefault();
    return run(async () => {
      const r = await post("/api/session/verify-code", { email, code, portal, next });
      window.location.href = r.redirect ?? "/";
    });
  };

  const withPassword = (e: React.FormEvent) => {
    e.preventDefault();
    return run(async () => {
      const r = await post("/api/session/password", { email, password, portal, next });
      window.location.href = r.redirect ?? "/";
    });
  };

  function google() {
    // The button is always shown to staff; it works once an admin has saved the Google OAuth client.
    if (!googleEnabled) {
      setNotice(null);
      setError("Google sign-in is not switched on yet. Use the email code below; an Admin can switch it on in Settings → Credentials → Google sign-in.");
      return;
    }
    setBusy(true);
    const callbackUrl = `/api/admin/oauth-complete?portal=admin&from=${encodeURIComponent(next || "/admin")}`;
    signIn("google", { callbackUrl });
  }

  return (
    <div className="w-full max-w-md">
      <p className="portal-kicker mb-2">Welcome back</p>
      <h2 className="font-display text-[clamp(1.5rem,2.2vw,2rem)] font-bold">
        {isAdmin ? "Sign in to the staff portal" : forContract ? "Sign in to open your contract" : "Sign in to the LMS"}
      </h2>
      <p className="mt-2 text-(--color-muted)">
        {step === "password"
          ? "Enter your email and password."
          : isAdmin
            ? "Enter your staff email and we’ll send you a one-time code. No password needed."
            : forContract
              ? "Enter the email address we sent your contract to. We’ll email you a one-time code, and your contract opens once you enter it."
              : "Enter the email you registered with and we’ll send you a one-time code. No password needed."}
      </p>

      {isAdmin && (
        <>
          <button type="button" onClick={google} disabled={busy} className="portal-google mt-5">
            <GoogleMark />
            Sign in with Google
          </button>
          <div className="portal-divider"><span>or</span></div>
        </>
      )}

      {step === "email" && (
        <form onSubmit={sendCode} className={`grid gap-3 ${isAdmin ? "" : "mt-5"}`}>
          <Field label="Email" id="login-email">
            <input id="login-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" placeholder="Enter your email address" className="portal-input" />
          </Field>
          {error && <p role="alert" className="portal-error">{error}</p>}
          <button type="submit" disabled={busy} className="portal-btn">{busy ? "Sending…" : "Send OTP"}</button>
        </form>
      )}

      {step === "code" && (
        <form onSubmit={verify} className={`grid gap-3 ${isAdmin ? "" : "mt-5"}`}>
          {notice && <p className="text-sm" role="status">{notice}</p>}
          <Field label="6-digit code" id="login-code">
            <CodeInput id="login-code" value={code} onChange={setCode} autoFocus />
          </Field>
          {error && <p role="alert" className="portal-error">{error}</p>}
          <button type="submit" disabled={busy || code.length !== 6} className="portal-btn">{busy ? "Checking…" : "Verify and sign in"}</button>
          <div className="flex flex-wrap justify-between gap-2 text-sm">
            <button type="button" onClick={() => { setStep("email"); setError(null); }} className="portal-link">Use a different email</button>
            <button type="button" onClick={() => sendCode()} disabled={busy} className="portal-link">Send a new code</button>
          </div>
        </form>
      )}

      {step === "password" && (
        <form onSubmit={withPassword} className={`grid gap-3 ${isAdmin ? "" : "mt-5"}`}>
          <Field label="Email" id="pw-email">
            <input id="pw-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" className="portal-input" />
          </Field>
          <Field label="Password" id="pw-password">
            <div className="relative">
              <input id="pw-password" type={showPassword ? "text" : "password"} required value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" className="portal-input pr-20" />
              <button type="button" onClick={() => setShowPassword((v) => !v)} className="portal-link absolute right-3 top-1/2 -translate-y-1/2 text-sm" aria-label={showPassword ? "Hide password" : "Show password"}>
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
          </Field>
          {error && <p role="alert" className="portal-error">{error}</p>}
          <button type="submit" disabled={busy} className="portal-btn">{busy ? "Signing in…" : "Sign in"}</button>
        </form>
      )}

      <div className="mt-4 text-center">
        {step === "password" ? (
          <button type="button" onClick={() => { setStep("email"); setError(null); }} className="portal-link">
            Sign in with an email code instead
          </button>
        ) : (
          <button type="button" onClick={() => { setStep("password"); setError(null); }} className="portal-link">
            Login with password instead
          </button>
        )}
      </div>

      <div className="portal-login-foot">
        {isAdmin ? (
          <span>
            Students and teachers sign in at the <Link href="/studentlogin" className="portal-link">LMS login</Link>.
          </span>
        ) : (
          <>
            <span className="flex items-center justify-center gap-2"><HiAcademicCap className="w-4 h-4" aria-hidden /> Classes are live online: study from anywhere.</span>
          </>
        )}
        <span className="flex flex-wrap justify-center gap-x-4 gap-y-1 mt-1">
          <Link href="/privacy.html" className="hover:text-(--color-cyan)">Privacy Policy</Link>
          <Link href="/terms.html" className="hover:text-(--color-cyan)">Terms of Use</Link>
          <Link href="/contact.html" className="hover:text-(--color-cyan)">Contact us</Link>
        </span>
        <span>
          Browse our Advanced Certificates at <Link href="/" className="portal-link">www.tertiaryinfotech.edu.sg</Link>
        </span>
      </div>
    </div>
  );
}

/* ─── Small parts ───────────────────────────────────────────────────────── */

function Field({ label, id, children }: { label: string; id: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="portal-label">{label}</label>
      {children}
    </div>
  );
}

function CodeInput({ id, value, onChange, autoFocus }: { id: string; value: string; onChange: (v: string) => void; autoFocus?: boolean }) {
  return (
    <input
      id={id}
      inputMode="numeric"
      autoComplete="one-time-code"
      pattern="\d{6}"
      maxLength={6}
      required
      autoFocus={autoFocus}
      value={value}
      onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 6))}
      placeholder="••••••"
      className="portal-input font-mono text-xl tracking-[0.5em] text-center"
    />
  );
}

function GoogleMark() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden>
      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09Z" fill="#4285F4" />
      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.99.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A10.997 10.997 0 0 0 12 23Z" fill="#34A853" />
      <path d="M5.84 14.1A6.62 6.62 0 0 1 5.5 12c0-.73.13-1.44.34-2.1V7.07H2.18A11.002 11.002 0 0 0 1 12c0 1.77.42 3.44 1.18 4.93l3.66-2.83Z" fill="#FBBC05" />
      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.83C6.71 7.31 9.14 5.38 12 5.38Z" fill="#EA4335" />
    </svg>
  );
}

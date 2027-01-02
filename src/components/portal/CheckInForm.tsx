"use client";

import { startTransition, useActionState, useEffect, useState } from "react";
import { submitCheckIn, type CheckInState } from "@/lib/checkin-actions";
import { SignaturePad } from "@/components/portal/SignaturePad";

export type CheckInProfile = { name: string; email: string; phone: string; role: "student" | "teacher" };

const STORE = "tiaCheckinProfiles"; // up to 5 people who checked in on this phone
type Known = { name: string; email: string; phone: string };

function loadKnown(): Known[] {
  try {
    const list = JSON.parse(localStorage.getItem(STORE) || "[]");
    return Array.isArray(list) ? list.filter((p) => p && typeof p.name === "string" && typeof p.email === "string") : [];
  } catch {
    return [];
  }
}

const clock = (ms: number) => new Date(ms).toLocaleTimeString("en-SG", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Singapore" });

export function CheckInForm({
  classId,
  sig,
  session,
  serverNow,
  saved,
}: {
  classId: number;
  sig: string;
  session: { label: string; date: string } | null;
  serverNow: number;
  saved: CheckInProfile | null;
}) {
  const [state, send, pending] = useActionState<CheckInState, FormData>(submitCheckIn, null);
  const [role, setRole] = useState(saved?.role ?? "student");
  const [name, setName] = useState(saved?.name ?? "");
  const [email, setEmail] = useState(saved?.email ?? "");
  const [phone, setPhone] = useState(saved?.phone ?? "");
  const [known, setKnown] = useState<Known[]>([]);
  const [now, setNow] = useState(serverNow);

  useEffect(() => setKnown(loadKnown()), []);

  // The server's time, advanced by the time this page has been open.
  useEffect(() => {
    const opened = Date.now();
    const t = setInterval(() => setNow(serverNow + (Date.now() - opened)), 15_000);
    return () => clearInterval(t);
  }, [serverNow]);

  useEffect(() => {
    if (!state?.ok) return;
    const me = { name: state.name, email: state.email, phone: state.phone };
    try {
      localStorage.setItem(STORE, JSON.stringify([me, ...loadKnown().filter((p) => p.email !== me.email)].slice(0, 5)));
    } catch {
      /* private browsing */
    }
  }, [state]);

  function typeName(value: string) {
    setName(value);
    const match = known.find((p) => p.name.toLowerCase() === value.trim().toLowerCase());
    if (match) {
      setEmail(match.email);
      setPhone(match.phone);
    }
  }

  if (state?.ok) {
    return (
      <section className="portal-panel p-5 grid gap-4">
        <p className="status-ok text-lg font-bold" role="status">{state.message}</p>
        <dl className="grid grid-cols-[5rem_1fr] gap-y-1.5 text-sm">
          <dt className="text-(--color-muted)">Name</dt><dd className="font-semibold">{state.name}</dd>
          <dt className="text-(--color-muted)">Class</dt><dd className="font-mono break-all">{state.runCode}</dd>
          <dt className="text-(--color-muted)">Session</dt><dd>{state.session}</dd>
          <dt className="text-(--color-muted)">Time</dt><dd>{state.time}</dd>
        </dl>
        {state.meetingUrl && (
          <a href={state.meetingUrl} target="_blank" rel="noopener noreferrer" className="portal-btn inline-flex items-center justify-center">Join live class</a>
        )}
        {state.whatsapp && (
          <div className="grid gap-2 justify-items-center text-center border-t border-(--color-border) pt-4">
            <h2 className="font-display text-lg font-semibold">Join the class WhatsApp group</h2>
            <p className="text-sm text-(--color-muted)">Your teacher shares class updates and materials in this group.</p>
            <a href={state.whatsapp.url} target="_blank" rel="noopener noreferrer" className="portal-btn inline-flex items-center px-5">Join WhatsApp Group</a>
            <div className="w-[180px] h-[180px] bg-[#fff] [&_svg]:w-full [&_svg]:h-full" role="img" aria-label="QR code of the class WhatsApp group" dangerouslySetInnerHTML={{ __html: state.whatsapp.svg }} />
            <p className="text-xs text-(--color-muted)">Or scan the QR code with another phone</p>
          </div>
        )}
        <a href={`/lms/checkin/${classId}/${sig}?new=1`} className="portal-link text-sm">Check in someone else on this phone</a>
      </section>
    );
  }

  if (!session) {
    return <p className="portal-panel p-5">Check-in is not open for this class right now.</p>;
  }

  return (
    <form
      className="portal-panel p-5 grid gap-4"
      onSubmit={(e) => {
        // Sent by hand, so React does not clear the form when the server refuses it.
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => send(data));
      }}
    >
      <input type="hidden" name="classId" value={classId} />
      <input type="hidden" name="sig" value={sig} />
      <fieldset className="grid grid-cols-2 rounded-lg border border-(--color-border) p-1">
        <legend className="sr-only">I am the</legend>
        {(["student", "teacher"] as const).map((r) => (
          <label key={r} className="flex min-h-[40px] cursor-pointer items-center justify-center rounded-md font-semibold capitalize has-[:checked]:bg-(--ui-btn) has-[:checked]:text-(--ui-btn-fg) has-[:focus-visible]:outline-2">
            <input type="radio" name="role" value={r} checked={role === r} onChange={() => setRole(r)} className="sr-only" />
            {r}
          </label>
        ))}
      </fieldset>
      <div>
        <label htmlFor="ci-name" className="portal-label">Name</label>
        <input id="ci-name" name="name" className="portal-input" required minLength={2} maxLength={200} autoComplete="name" list="ci-saved" value={name} onChange={(e) => typeName(e.target.value)} />
        <datalist id="ci-saved">
          {known.map((p) => <option key={p.email} value={p.name} />)}
        </datalist>
      </div>
      <div>
        <label htmlFor="ci-email" className="portal-label">Email</label>
        <input id="ci-email" name="email" type="email" className="portal-input" required maxLength={255} autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      </div>
      {role === "student" && (
        <div>
          <label htmlFor="ci-phone" className="portal-label">Phone (optional)</label>
          <input id="ci-phone" name="phone" type="tel" className="portal-input" maxLength={40} autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </div>
      )}
      <dl className="grid grid-cols-[5rem_1fr] gap-y-1.5 text-sm">
        <dt className="text-(--color-muted)">Session</dt><dd>{session.label}</dd>
        <dt className="text-(--color-muted)">Date</dt><dd>{session.date}</dd>
        <dt className="text-(--color-muted)">Time</dt><dd suppressHydrationWarning>{clock(now)} (SGT)</dd>
      </dl>
      {/* Honeypot: people never see it, form-filling bots do. */}
      <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label htmlFor="ci-website">Website</label>
        <input id="ci-website" name="website" tabIndex={-1} autoComplete="off" />
      </div>
      {state && !state.ok && <p className="status-bad font-semibold" role="alert">{state.error}</p>}
      <SignaturePad submitLabel={pending ? "Checking in…" : "Check In"} pending={pending} />
    </form>
  );
}

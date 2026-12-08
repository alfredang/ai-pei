import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { attendance, attendanceSignatures } from "@/db/schema";
import { formatDate, getClassForUser, requirePortalUser } from "@/lib/lms";
import { CHECKIN_OPENS_BEFORE, LATE_AFTER, checkInWindow, checkinSigValid, openSession, validateSignature } from "@/lib/attendance";
import { SignaturePad } from "@/components/portal/SignaturePad";

export const metadata = { title: "Check in" };

/**
 * Where the class QR code points. A student signs to check in (and is marked
 * present, or late after the grace period); the class's teacher signs as the
 * trainer. Admins and the principal can open it but not sign.
 */
export default async function CheckInPage({
  params,
  searchParams,
}: {
  params: Promise<{ classId: string; sig: string }>;
  searchParams: Promise<{ done?: string; err?: string }>;
}) {
  const { classId: rawId, sig } = await params;
  const sp = await searchParams;
  const classId = Number(rawId);
  if (!Number.isInteger(classId) || !checkinSigValid(classId, sig)) notFound();
  const path = `/lms/checkin/${classId}/${sig}`;
  const user = await requirePortalUser(path);
  const ctx = await getClassForUser(classId, user);
  if (!ctx) notFound();
  const { cls, course, view } = ctx;
  const signerRole = view === "student" ? "student" : view === "teacher" ? "teacher" : null;
  const session = await openSession(classId);
  const [existing] =
    session && signerRole
      ? await db
          .select({ signedAt: attendanceSignatures.signedAt })
          .from(attendanceSignatures)
          .where(and(eq(attendanceSignatures.sessionId, session.id), eq(attendanceSignatures.userId, user.id), eq(attendanceSignatures.signerRole, signerRole)))
          .limit(1)
      : [];

  async function checkIn(formData: FormData) {
    "use server";
    const me = await requirePortalUser(path);
    const c = await getClassForUser(classId, me);
    const role = c?.view === "student" ? "student" : c?.view === "teacher" ? "teacher" : null;
    if (!c || !role) redirect(`${path}?err=role`);
    const s = await openSession(classId);
    if (!s || Number(formData.get("sessionId")) !== s.id) redirect(`${path}?err=closed`);
    const image = validateSignature(formData.get("signature"));
    if (!image) redirect(`${path}?err=signature`);
    await db
      .insert(attendanceSignatures)
      .values({ sessionId: s.id, userId: me.id, signerRole: role, image, signerName: me.name, capturedById: me.id })
      .onConflictDoUpdate({
        target: [attendanceSignatures.sessionId, attendanceSignatures.userId, attendanceSignatures.signerRole],
        set: { image, signedAt: new Date(), signerName: me.name, capturedById: me.id },
      });
    if (role === "student") {
      const win = checkInWindow(s)!;
      // A present or late mark stands. A student who was marked absent or
      // excused and then signs in is here, so the mark follows the check-in.
      await db
        .insert(attendance)
        .values({ sessionId: s.id, userId: me.id, status: win.status, method: "qr", markedById: me.id })
        .onConflictDoUpdate({
          target: [attendance.sessionId, attendance.userId],
          set: { status: win.status, method: "qr", reason: null, markedById: me.id, markedAt: new Date() },
          setWhere: inArray(attendance.status, ["absent", "excused"]),
        });
    }
    redirect(`${path}?done=1`);
  }

  const ERRORS: Record<string, string> = {
    closed: "Check-in for that session has closed. Please ask your teacher to mark you.",
    signature: "We could not read your signature. Please sign again inside the box.",
    role: "Only the students and teachers of this class can check in.",
  };

  return (
    <div className="mx-auto w-full max-w-lg grid gap-4">
      <header className="portal-panel p-5 grid gap-1">
        <p className="portal-kicker">E-Attendance</p>
        <h1 className="font-display text-xl font-bold leading-tight">{cls.title ?? course.title}</h1>
        <p className="text-sm text-(--color-muted)">
          {course.courseCode ? `Course Code: ${course.courseCode} · ` : ""}Course Run ID <span className="font-mono">{cls.runCode}</span>
        </p>
      </header>

      {sp.done ? (
        <section className="portal-panel p-5 grid gap-3">
          <p className="status-text status-ok text-lg">You are checked in and your signature is saved. Thank you!</p>
          <div className="flex flex-wrap gap-2">
            {cls.meetingUrl && <a href={cls.meetingUrl} target="_blank" rel="noopener noreferrer" className="portal-btn inline-flex items-center px-5">Join live class</a>}
            {cls.whatsappUrl && <a href={cls.whatsappUrl} target="_blank" rel="noopener noreferrer" className="portal-btn-ghost">Join WhatsApp Group</a>}
            <Link href={`/lms/classes/${classId}`} className="portal-btn-ghost">Open the class</Link>
          </div>
        </section>
      ) : !signerRole ? (
        <p className="portal-panel p-5 text-(--color-muted)">
          You are viewing this class as staff. Only its students and teachers sign in here; open the class to see attendance.
        </p>
      ) : !session ? (
        <section className="portal-panel p-5 grid gap-2">
          <h2 className="font-display text-lg font-semibold">Check-in is not open right now</h2>
          <p className="text-(--color-muted)">
            Check-in opens {CHECKIN_OPENS_BEFORE} minutes before a session starts and closes when it ends (Singapore time).
          </p>
          <Link href={`/lms/classes/${classId}`} className="portal-link">See the class schedule</Link>
        </section>
      ) : (
        <form action={checkIn} className="portal-panel p-5 grid gap-4">
          <input type="hidden" name="sessionId" value={session.id} />
          {sp.err && ERRORS[sp.err] && <p className="status-text status-bad">{ERRORS[sp.err]}</p>}
          <dl className="grid grid-cols-[7rem_1fr] gap-y-1.5 text-sm">
            <dt className="text-(--color-muted)">Signing as</dt>
            <dd className="font-semibold">{user.name} <span className="font-normal text-(--color-muted)">({signerRole === "teacher" ? "Teacher" : "Student"})</span></dd>
            <dt className="text-(--color-muted)">Session</dt>
            <dd>{session.title ?? "Class session"}</dd>
            <dt className="text-(--color-muted)">Date</dt>
            <dd>{formatDate(session.sessionDate)}</dd>
            <dt className="text-(--color-muted)">Time (SGT)</dt>
            <dd>{session.startTime ? `${session.startTime}–${session.endTime ?? ""}` : "All day"}</dd>
          </dl>
          <p className="text-sm text-(--color-muted)">
            {signerRole === "teacher"
              ? "By signing, I confirm that I am conducting this session."
              : "By signing, I confirm that I am attending this session myself."}
          </p>
          {existing && (
            <p className="text-sm status-text status-ok">
              Already signed at {existing.signedAt.toLocaleTimeString("en-SG", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Singapore" })}. Signing again replaces it.
            </p>
          )}
          {signerRole === "student" && (
            <p className="text-xs text-(--color-muted)">Checking in more than {LATE_AFTER} minutes after the start is recorded as late.</p>
          )}
          <SignaturePad submitLabel={signerRole === "teacher" ? "Sign as teacher" : "Check in"} />
        </form>
      )}
    </div>
  );
}

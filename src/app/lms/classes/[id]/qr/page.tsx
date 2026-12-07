import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { canTeach, formatDate, getClassForUser, requirePortalUser } from "@/lib/lms";
import { checkinPath, openSession } from "@/lib/attendance";
import { CopyLinkButton } from "@/components/portal/CopyLinkButton";

export const metadata = { title: "Check-in QR" };

/** This deployment's origin, from the request (NEXT_PUBLIC_* is fixed at build time). */
async function siteUrl(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (!host) return "https://www.tertiaryinfotech.edu.sg";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto.split(",")[0]}://${host.split(",")[0]}`;
}

/** The class's check-in QR, for the teacher to show on screen (share it in the live class). */
export default async function CheckInQrPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const classId = Number(id);
  const user = await requirePortalUser(`/lms/classes/${id}/qr`);
  const ctx = await getClassForUser(classId, user);
  if (!ctx || !canTeach(ctx.view)) notFound();
  const { cls, course } = ctx;
  const url = `${await siteUrl()}${checkinPath(classId)}`;
  const svg = await QRCode.toString(url, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#0b1f17", light: "#ffffff" } });
  const session = await openSession(classId);

  return (
    <div className="grid gap-4 justify-items-center text-center">
      <nav className="justify-self-start text-sm text-(--color-muted) print:hidden" aria-label="Breadcrumb">
        <Link href={`/lms/classes/${classId}?tab=attendance`} className="hover:text-(--color-cyan)">‹ Back to attendance</Link>
      </nav>
      <div className="grid gap-1">
        <p className="portal-kicker">Take attendance</p>
        <h1 className="font-display text-[clamp(1.4rem,2.6vw,2.2rem)] font-bold leading-tight">{cls.title ?? course.title}</h1>
        {course.courseCode && <p className="text-(--color-muted)">Course Code: {course.courseCode}</p>}
        <p className="font-mono text-[clamp(1.6rem,3.5vw,2.6rem)] font-bold tracking-wider">{cls.runCode}</p>
        <p className="text-(--color-muted)">
          {session
            ? `Session: ${session.title ?? "Class session"} · ${formatDate(session.sessionDate)}${session.startTime ? `, ${session.startTime}–${session.endTime ?? ""} SGT` : ""}`
            : "No session is open for check-in right now. The same QR works for every session of this class."}
        </p>
      </div>
      <div
        className="w-[min(80vw,28rem)] aspect-square bg-[#fff] p-3 rounded-xl border border-(--color-border) [&_svg]:w-full [&_svg]:h-full"
        role="img"
        aria-label={`QR code for checking in to ${cls.runCode}`}
        dangerouslySetInnerHTML={{ __html: svg }}
      />
      <p className="max-w-xl text-sm text-(--color-muted)">
        Students scan with their phone camera, sign in to the LMS and sign with a finger. Teachers scan the same code to sign as the trainer.
        For a live online class, share the link in the chat.
      </p>
      <div className="flex flex-wrap justify-center gap-2 print:hidden">
        <CopyLinkButton value={url} />
        <Link href={`/lms/classes/${classId}?tab=attendance`} className="portal-btn-ghost">Done</Link>
      </div>
    </div>
  );
}

import Link from "next/link";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { courseLessons } from "@/db/schema";
import { canTeach, formatDate, getClassForUser, requirePortalUser } from "@/lib/lms";
import { checkinPath, openSession } from "@/lib/attendance";
import { requestOrigin } from "@/lib/request-origin";
import { CopyLinkButton } from "@/components/portal/CopyLinkButton";

export const metadata = { title: "Class QR" };

const KINDS = ["checkin", "feedback", "whatsapp", "quiz"] as const;
type Kind = (typeof KINDS)[number];

/** A class QR for the teacher to show on screen: attendance check-in, course feedback, the WhatsApp group or a topic quiz. */
export default async function ClassQrPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ show?: string; module?: string; lesson?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const classId = Number(id);
  const user = await requirePortalUser(`/lms/classes/${id}/qr`);
  const ctx = await getClassForUser(classId, user);
  if (!ctx || !canTeach(ctx.view)) notFound();
  const { cls, course } = ctx;
  const kind: Kind = (KINDS as readonly string[]).includes(sp.show ?? "") ? (sp.show as Kind) : "checkin";
  if (kind === "whatsapp" && !cls.whatsappUrl) notFound();
  // A topic quiz of this class's course that has questions.
  const [lesson] =
    kind === "quiz" && Number.isInteger(Number(sp.lesson))
      ? await db.select({ id: courseLessons.id, title: courseLessons.title, quiz: courseLessons.quiz }).from(courseLessons).where(and(eq(courseLessons.id, Number(sp.lesson)), eq(courseLessons.courseId, cls.courseId)))
      : [];
  if (kind === "quiz" && (!lesson || lesson.quiz.length === 0)) notFound();

  // Feedback for one module of the course: the QR opens that module's form.
  const moduleNo = Number(sp.module);
  const modQ = Number.isInteger(moduleNo) && moduleNo > 0 ? `&module=${moduleNo}` : "";
  const origin = await requestOrigin();
  const session = kind === "checkin" ? await openSession(classId) : null;
  const view = {
    checkin: {
      kicker: "Take attendance",
      url: `${origin}${checkinPath(classId)}`,
      back: "attendance",
      line: session
        ? `Session: ${session.title ?? "Class session"} · ${formatDate(session.sessionDate)}${session.startTime ? `, ${session.startTime}–${session.endTime ?? ""} SGT` : ""}`
        : "No session is open for check-in right now. The same QR works for every session of this class.",
      help: "Students scan with their phone camera, sign in to the LMS and sign with a finger. Teachers scan the same code to sign as the trainer. For a live online class, share the link in the chat.",
    },
    feedback: {
      kicker: modQ ? `Module ${moduleNo} feedback` : "Course feedback",
      url: `${origin}/lms/classes/${classId}?tab=feedback${modQ}`,
      back: "feedback",
      line: "Three short questions and a comment box. It takes about a minute.",
      help: "Students scan with their phone camera, sign in to the LMS and rate the course, the trainer and the training environment. For a live online class, share the link in the chat.",
    },
    whatsapp: {
      kicker: "Class WhatsApp group",
      url: cls.whatsappUrl ?? "",
      back: "overview",
      line: "Scan to join the class group chat.",
      help: "Students scan with their phone camera and WhatsApp opens the group. The same link is on every student's class page.",
    },
    quiz: {
      kicker: "Topic quiz",
      url: lesson ? `${origin}/lms/classes/${classId}/quiz/${lesson.id}` : "",
      back: "overview",
      line: lesson ? `${lesson.title} · ${lesson.quiz.length} ${lesson.quiz.length === 1 ? "question" : "questions"}` : "",
      help: "Students scan with their phone camera, sign in to the LMS and take the quiz. They can retake it; the results show the best score.",
    },
  }[kind];
  const svg = await QRCode.toString(view.url, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#0b1f17", light: "#ffffff" } });
  const backHref = `/lms/classes/${classId}?tab=${view.back}${kind === "feedback" ? modQ : ""}`;

  return (
    <div className="grid gap-4 justify-items-center text-center">
      <nav className="justify-self-start text-sm text-(--color-muted) print:hidden" aria-label="Breadcrumb">
        <Link href={backHref} className="hover:text-(--color-cyan)">‹ Back to the class</Link>
      </nav>
      <div className="grid gap-1">
        <p className="portal-kicker">{view.kicker}</p>
        <h1 className="page-title leading-tight">{cls.title ?? course.title}</h1>
        {course.courseCode && <p className="text-(--color-muted)">Course Code: {course.courseCode}</p>}
        <p className="font-mono text-[clamp(1.6rem,3.5vw,2.6rem)] font-bold tracking-wider">{cls.runCode}</p>
        <p className="text-(--color-muted)">{view.line}</p>
      </div>
      <div
        className="w-[min(80vw,28rem)] aspect-square bg-[#fff] p-3 rounded-xl border border-(--color-border) [&_svg]:w-full [&_svg]:h-full"
        role="img"
        aria-label={`QR code: ${view.kicker} for ${cls.runCode}`}
        dangerouslySetInnerHTML={{ __html: svg }}
      />
      <p className="max-w-xl text-sm text-(--color-muted)">{view.help}</p>
      <div className="flex flex-wrap justify-center gap-2 print:hidden">
        <CopyLinkButton value={view.url} />
        {kind === "quiz" && <Link href={`/lms/classes/${classId}/leaderboard`} className="portal-btn-ghost">Results</Link>}
        {kind !== "checkin" && <Link href={`/lms/classes/${classId}/qr`} className="portal-btn-ghost">Attendance QR</Link>}
        {kind !== "feedback" && <Link href={`/lms/classes/${classId}/qr?show=feedback`} className="portal-btn-ghost">Feedback QR</Link>}
        {kind !== "whatsapp" && cls.whatsappUrl && <Link href={`/lms/classes/${classId}/qr?show=whatsapp`} className="portal-btn-ghost">WhatsApp QR</Link>}
        <Link href={backHref} className="portal-btn-ghost">Done</Link>
      </div>
    </div>
  );
}

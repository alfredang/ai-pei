import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { classSessions, classes, courses } from "@/db/schema";
import { checkinSigValid, openSession } from "@/lib/attendance";
import { formatDate, todaySgt } from "@/lib/lms";
import { sessionLabels } from "@/lib/session-labels";
import { getSiteBrand } from "@/lib/site-settings";
import { CheckInForm, type CheckInProfile } from "@/components/portal/CheckInForm";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Class Check-in", robots: { index: false, follow: false }, referrer: "same-origin" };

/** The last check-in on this phone, from the cookie the check-in left. */
function savedProfile(raw: string | undefined): CheckInProfile | null {
  if (!raw) return null;
  try {
    const p = JSON.parse(Buffer.from(raw, "base64url").toString("utf8"));
    return {
      name: String(p.name ?? "").slice(0, 200),
      email: String(p.email ?? "").slice(0, 255),
      phone: String(p.phone ?? "").slice(0, 40),
      role: p.role === "teacher" ? "teacher" : "student",
    };
  } catch {
    return null;
  }
}

/**
 * Where the class QR code points (served at /lms/checkin/…, see the middleware).
 * No sign-in: the student or teacher enters name and email and signs.
 */
export default async function CheckInPage({
  params,
  searchParams,
}: {
  params: Promise<{ classId: string; sig: string }>;
  searchParams: Promise<{ new?: string }>;
}) {
  const { classId: rawId, sig } = await params;
  const sp = await searchParams;
  const classId = Number(rawId);
  if (!Number.isInteger(classId) || !checkinSigValid(classId, sig)) notFound();
  const [row] = await db
    .select({ cls: classes, course: courses })
    .from(classes)
    .innerJoin(courses, eq(courses.id, classes.courseId))
    .where(eq(classes.id, classId))
    .limit(1);
  if (!row) notFound();
  const { cls, course } = row;
  const [brand, open, all, jar] = await Promise.all([
    getSiteBrand(),
    cls.status === "cancelled" ? null : openSession(classId),
    db.select().from(classSessions).where(eq(classSessions.classId, classId)).orderBy(asc(classSessions.sessionDate), asc(classSessions.startTime)),
    cookies(),
  ]);

  return (
    <main data-ui="backend" data-theme="light" className="min-h-screen bg-(--color-bg) text-(--color-text) p-4">
      <div className="mx-auto grid w-full max-w-lg gap-4">
        <header className="portal-panel p-5 grid gap-2 text-center">
          <p className="text-sm font-semibold">{brand.shortName}</p>
          <h1 className="page-title leading-tight">{cls.title ?? course.title}</h1>
          {course.courseCode && <p className="text-sm text-(--color-muted)">Course Code: {course.courseCode}</p>}
          <div className="rounded-lg border border-(--color-border) bg-(--color-bg) px-3 py-2">
            <div className="text-xs text-(--color-muted)">Course Run ID</div>
            <div className="font-mono text-xl font-bold break-all">{cls.runCode}</div>
          </div>
        </header>
        <CheckInForm
          classId={classId}
          sig={sig}
          session={open ? { label: sessionLabels(all).get(open.id)!.label, date: formatDate(todaySgt()) } : null}
          serverNow={Date.now()}
          saved={sp.new ? null : savedProfile(jar.get("tia_checkin")?.value)}
        />
      </div>
    </main>
  );
}

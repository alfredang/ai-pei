import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { HiArrowLeft, HiClock, HiVideoCamera, HiWrenchScrewdriver } from "react-icons/hi2";
import { db } from "@/db";
import { courses } from "@/db/schema";
import { Container } from "@/components/layout/Container";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { ProcessSteps } from "@/components/portal/ProcessSteps";
import { ProgrammeRegistrationForm } from "@/components/sections/ProgrammeRegistrationForm";
import { AI_GOVERNANCE_CLASSES, AI_GOVERNANCE_OFFER, AI_GOVERNANCE_SLUG, aiGovernanceOfferStatus } from "@/lib/ai-governance-intake";
import { courseFee } from "@/lib/course-fee";
import { absoluteHtmlUrl, SITE_ORIGIN } from "@/lib/html-url";

export const dynamic = "force-dynamic";

/**
 * Student registration page for a single programme, the target of affiliate
 * links (/courses/<slug>/register.html?ref=<code>). Only the AI Security and
 * Governance Management programme has one so far (owner's request, 11 Dec 2026).
 */
const REGISTRATION_SLUGS = new Set([AI_GOVERNANCE_SLUG]);

const money = new Intl.NumberFormat("en-SG", { maximumFractionDigits: 2 });
const formatFee = (amount: number) => `S$${money.format(amount)}`;

async function getCourse(slug: string) {
  if (!REGISTRATION_SLUGS.has(slug)) return null;
  const [course] = await db
    .select({ title: courses.title, slug: courses.slug, courseCode: courses.courseCode })
    .from(courses)
    .where(and(eq(courses.slug, slug), eq(courses.status, "published")))
    .limit(1);
  return course ?? null;
}

/**
 * The only class open for registration (owner, 11 Dec 2026); no dropdown.
 * Its Course Run ID is <Course Code>-<MM>-<YYYY> of the start month, the same
 * code as the class in the LMS (/admin/classes).
 */
const RUN_START = { month: "01", year: "2027" };
const courseRunId = (courseCode: string | null) =>
  courseCode ? `${courseCode}-${RUN_START.month}-${RUN_START.year}` : `${RUN_START.month}-${RUN_START.year}`;

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const course = await getCourse(slug);
  if (!course) return { title: "Page not found" };
  const canonical = absoluteHtmlUrl(SITE_ORIGIN, `/courses/${course.slug}/register`);
  const title = `Register: ${course.title}`;
  const description = `Register as a student for the ${course.title} at Tertiary Infotech Academy, Singapore. Live online classes, three evenings a week. Classes start in January 2027; register and Admissions will confirm your place.`;
  return {
    title,
    description,
    alternates: { canonical, languages: { "en-SG": canonical, "x-default": canonical } },
    openGraph: {
      type: "website",
      url: canonical,
      title: `${title} | Tertiary Infotech Academy`,
      description,
      locale: "en_SG",
      siteName: "Tertiary Infotech Academy",
    },
  };
}

export default async function ProgrammeRegistrationPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { slug } = await params;
  const course = await getCourse(slug);
  if (!course) notFound();

  const query = await searchParams;
  const rawRef = Array.isArray(query.ref) ? query.ref[0] : query.ref;
  const refCode = rawRef?.trim().toLowerCase().slice(0, 64) || null;

  const status = aiGovernanceOfferStatus();
  const standard = courseFee(3);
  const offer = AI_GOVERNANCE_OFFER;
  const coursePage = `/courses/${course.slug}.html`;

  return (
    <>
      <Navbar />
      <main>
        <section data-theme="dark" className="bg-(--color-bg) py-8 text-(--color-text) sm:py-10">
          <Container width="default">
            <Link href={coursePage} className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-(--color-cyan) hover:underline">
              <HiArrowLeft aria-hidden className="size-4" /> Programme details
            </Link>
            <p className="mt-2 text-sm font-semibold text-(--color-cyan)">Student registration · Course Run ID {courseRunId(course.courseCode)}</p>
            <h1 className="mt-1 max-w-3xl font-display text-[clamp(1.85rem,4vw,3.2rem)] leading-[1.05] font-extrabold text-balance">
              {course.title}
            </h1>
            {course.courseCode && (
              <p className="mt-2 text-sm text-(--color-muted)">Course Code: {course.courseCode}</p>
            )}
            <ul aria-label="How the classes run" className="mt-5 grid max-w-3xl gap-2 text-sm sm:grid-cols-3">
              {[
                { icon: HiVideoCamera, text: AI_GOVERNANCE_CLASSES.delivery },
                { icon: HiClock, text: `${AI_GOVERNANCE_CLASSES.schedule} (SGT)` },
                { icon: HiWrenchScrewdriver, text: "3 modules · 117 learning hours · 3.5 months part-time" },
              ].map(({ icon: Icon, text }) => (
                <li key={text} className="flex items-start gap-2 rounded-lg border border-(--color-border) bg-(--color-bg-elevated) px-3 py-2 leading-snug">
                  <Icon aria-hidden className="mt-0.5 size-4 shrink-0 text-(--color-cyan)" />
                  <span>{text}</span>
                </li>
              ))}
            </ul>
            <div className="mt-5 max-w-3xl border-s-2 border-(--color-cyan) bg-(--color-bg-elevated) px-4 py-3">
              <h2 className="text-sm font-semibold text-(--color-muted)">
                {status === "upcoming" ? "2027 promotional course fee" : status === "active" ? "Promotional course fee" : "Course fee"}
              </h2>
              <p className="mt-0.5 flex flex-wrap items-baseline gap-x-3">
                {status !== "ended" && (
                  <del className="font-display text-xl leading-none font-bold text-(--color-muted) decoration-2 sm:text-2xl">
                    <span className="sr-only">Original fee </span>{formatFee(standard.incl)}
                  </del>
                )}
                <strong className="font-display text-4xl leading-none text-(--color-cyan) sm:text-5xl">
                  {status !== "ended" && <span className="sr-only">Promotional fee </span>}
                  {formatFee(status === "ended" ? standard.incl : offer.includingGst)}
                </strong>
                <span className="text-sm font-semibold">including GST</span>
              </p>
              <p className="mt-1 text-sm text-(--color-muted)">
                {formatFee(status === "ended" ? standard.excl : offer.beforeGst)} before GST
                {status !== "ended" && (
                  <> · {offer.dates} · two instalments of {formatFee(offer.instalment)}, before the first class and two months after it</>
                )}
              </p>
            </div>
            {refCode && (
              <p className="mt-4 text-xs text-(--color-muted)">Referral code: {refCode}</p>
            )}
          </Container>
        </section>

        <section className="py-8 sm:py-10">
          <Container width="default" className="grid gap-6">
            <div className="mx-auto w-full max-w-3xl">
              <ProgrammeRegistrationForm programme={course.title} courseRunId={courseRunId(course.courseCode)} refCode={refCode} />
            </div>
            <div className="rounded-xl border border-(--color-border) bg-(--color-bg-elevated) p-5 sm:p-6">
              <h2 className="mb-4 font-display text-xl font-bold">How enrolment works</h2>
              <ProcessSteps
                label="Enrolment steps"
                steps={[
                  { title: "Register", text: "Fill in the form with your details." },
                  { title: "Admissions check", text: "We check the entry requirements and confirm your class and start date by email." },
                  { title: "Read and sign", text: "You receive the Advisory Note (Form 12) and the PEI-Student Contract, and sign them online." },
                  { title: "Pay your course fees", text: "We invoice you. Fees are paid in the instalments set out in your contract." },
                  { title: "Start learning", text: "Sign in to the LMS for your timetable, live class link and class group." },
                ]}
              />
              <p className="mt-4 text-xs leading-relaxed text-(--color-muted)">
                Tertiary Infotech Academy is a registered Private Education Institution (PEI registration 201200696W,
                19 Nov 2025 to 18 Nov 2027).
              </p>
            </div>
          </Container>
        </section>
      </main>
      <Footer />
    </>
  );
}

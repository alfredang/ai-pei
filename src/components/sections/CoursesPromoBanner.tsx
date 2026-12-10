import Image from "next/image";
import Link from "next/link";
import { HiCalendarDays, HiCheckBadge, HiClock, HiVideoCamera } from "react-icons/hi2";
import { Container } from "@/components/layout/Container";
import {
  AI_GOVERNANCE_CLASSES,
  AI_GOVERNANCE_IMAGE,
  AI_GOVERNANCE_OFFER,
  AI_GOVERNANCE_SLUG,
} from "@/lib/ai-governance-intake";
import { courseFee } from "@/lib/course-fee";
import { htmlPath } from "@/lib/html-url";

const standard = courseFee(3);
const money = (n: number) =>
  `S$${n.toLocaleString("en-SG", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

/**
 * Hero banner at the top of /courses.html: Batch 1 of the AI Security and
 * Governance Management course is a confirmed run (Jan–Apr 2027) at the 2027
 * promotional fee. Shown only while the promotion is upcoming or active.
 */
export function CoursesPromoBanner({ title }: { title: string }) {
  const offer = AI_GOVERNANCE_OFFER;
  const course = htmlPath(`/courses/${AI_GOVERNANCE_SLUG}`);
  const register = htmlPath(`/courses/${AI_GOVERNANCE_SLUG}/register`);
  const saving = standard.excl - offer.beforeGst;

  return (
    <section aria-label="Confirmed run and promotion" data-theme="dark" className="cpb relative overflow-hidden bg-(--color-bg) text-(--color-text)">
      <Image
        src={AI_GOVERNANCE_IMAGE.url}
        alt=""
        fill
        sizes="100vw"
        className="cpb-photo object-cover object-[62%_50%]"
        preload
      />
      <div aria-hidden className="cpb-scrim absolute inset-0" />
      <div aria-hidden className="cpb-orb cpb-orb-a" />
      <div aria-hidden className="cpb-orb cpb-orb-b" />

      <Container className="relative grid gap-8 py-10 md:py-14 lg:grid-cols-[1.4fr_1fr] lg:items-center lg:gap-12">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <span className="cpb-badge">
              <HiCheckBadge aria-hidden className="size-4" /> Confirmed run
            </span>
            <span className="cpb-chip">
              <HiCalendarDays aria-hidden className="size-4" /> Batch 1 · Jan – Apr 2027
            </span>
          </div>

          <h2 className="mt-5 font-display text-[clamp(1.8rem,4.2vw,3.3rem)] leading-[1.05] font-extrabold text-balance">
            {title}
          </h2>
          <p className="mt-4 max-w-xl text-lg leading-relaxed text-(--color-muted)">
            This class is confirmed and will run. Join Batch 1 at our{" "}
            <strong className="text-(--color-amber)">special 2027 promotional fee</strong> and save{" "}
            <strong className="text-(--color-text)">{money(saving)}</strong>.
          </p>

          <ul aria-label="How the classes run" className="mt-5 flex flex-wrap gap-2 text-sm">
            {[
              { icon: HiVideoCamera, text: AI_GOVERNANCE_CLASSES.delivery },
              { icon: HiClock, text: `${AI_GOVERNANCE_CLASSES.schedule} (SGT)` },
            ].map(({ icon: Icon, text }) => (
              <li key={text} className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 backdrop-blur">
                <Icon aria-hidden className="size-4 text-(--color-cyan)" /> {text}
              </li>
            ))}
            <li className="inline-flex items-center rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 backdrop-blur">
              117 hours · 3 modules
            </li>
          </ul>

          <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3">
            <Link href={register} className="btn-primary cpb-cta">Secure your place in Batch 1 →</Link>
            <Link href={course} className="text-sm font-semibold text-(--color-cyan) underline-offset-4 hover:underline">
              View course details
            </Link>
          </div>
        </div>

        <div className="cpb-price">
          <div className="cpb-price-inner p-6 md:p-7">
            <p className="font-mono text-xs font-bold tracking-[0.18em] text-(--color-amber) uppercase">Promotional fee</p>
            <p className="mt-2 text-lg text-(--color-muted)">
              <del className="decoration-2">
                <span className="sr-only">Original fee </span>
                {money(standard.excl)}
              </del>{" "}
              <span className="text-xs">before GST</span>
            </p>
            <p className="mt-1 flex flex-wrap items-baseline gap-x-2">
              <strong className="cpb-amount font-display text-6xl leading-none md:text-7xl">
                <span className="sr-only">Promotional fee </span>
                {money(offer.beforeGst)}
              </strong>
              <span className="text-sm font-semibold">before GST</span>
            </p>
            <p className="mt-2 text-sm text-(--color-muted)">
              {money(offer.includingGst)} including GST · two instalments of {money(offer.instalment)}
            </p>
            <p className="mt-4 inline-flex rounded-lg bg-(--color-amber) px-3 py-1.5 text-sm font-extrabold text-(--color-bg)">
              Save {Math.round((saving / standard.excl) * 100)}% · {money(saving)} off
            </p>
            <p className="mt-3 text-xs text-(--color-muted)">Offer valid {offer.dates}.</p>
          </div>
        </div>
      </Container>
    </section>
  );
}

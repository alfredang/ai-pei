import Image from "next/image";
import { HiArrowDownTray, HiCheckCircle } from "react-icons/hi2";
import { Container } from "@/components/layout/Container";
import {
  AI_GOVERNANCE_BROCHURE,
  AI_GOVERNANCE_OFFER,
  AI_GOVERNANCE_PERMISSION,
  aiGovernanceOfferStatus,
} from "@/lib/ai-governance-intake";
import { courseFee } from "@/lib/course-fee";

const standard = courseFee(3);
const money = new Intl.NumberFormat("en-SG", { maximumFractionDigits: 2 });
const formatFee = (amount: number) => `S$${money.format(amount)}`;

export function AIGovernanceHero({
  title,
  status,
  intake,
}: {
  title: string;
  status: ReturnType<typeof aiGovernanceOfferStatus>;
  intake?: string;
}) {
  const offer = AI_GOVERNANCE_OFFER;

  return (
    <>
      <section data-theme="dark" className="bg-(--color-bg) text-(--color-text)">
        <Container width="default" className="grid items-stretch py-7 md:grid-cols-[1.15fr_1fr] md:py-10">
          <div className="reveal relative z-10 py-2 md:pr-8">
            {intake && <p className="mb-3 font-mono text-sm font-semibold text-(--color-cyan)">{intake}</p>}
            <h1 className="font-display text-[clamp(2rem,4.5vw,3.75rem)] leading-[1.04] font-extrabold">{title}</h1>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-(--color-muted) sm:text-lg">
              Develop AI security policies, manage AI and supplier risks, and design controls for the systems your organisation puts into use.
            </p>
            <p className="mt-4 text-sm font-semibold">100% live online · Part-time · 117 hours</p>
            <p className="mt-2 text-sm text-(--color-muted)">
              SWDA course permission reference <span className="font-mono font-semibold text-(--color-cyan)">{AI_GOVERNANCE_PERMISSION}</span>
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
              <a href="#register" className="btn-primary">Register your interest</a>
              <a href={AI_GOVERNANCE_BROCHURE} download className="inline-flex items-center gap-2 py-2 text-sm font-semibold text-(--color-cyan) underline-offset-4 hover:underline">
                <HiArrowDownTray aria-hidden className="size-5" /> Download brochure (PDF)
              </a>
            </div>
          </div>
          <div className="relative mt-6 aspect-[16/9] overflow-hidden rounded-xl md:mt-0 md:aspect-auto">
            <Image
              src="/images/programmes/ai-security-governance.webp"
              alt="Illustration of a shield around an AI network above the Singapore skyline"
              fill
              sizes="(min-width: 1280px) 545px, (min-width: 768px) 46vw, 90vw"
              className="object-cover object-[62%_52%] transition-transform duration-500 motion-safe:hover:scale-105"
              preload
            />
          </div>
        </Container>
      </section>

      <section aria-labelledby="governance-fee" className="border-b border-(--color-border) bg-(--color-bg-deeper) py-6">
        <Container width="default">
          <div className="grid overflow-hidden rounded-xl border border-(--color-border) bg-(--color-bg-elevated) sm:grid-cols-[1.15fr_1fr]">
            <div className="p-5 sm:p-6">
              <h2 id="governance-fee" className="font-display text-xl font-bold">
                {status === "upcoming" ? "2027 promotional course fee" : status === "active" ? "Promotional course fee" : "Course fee"}
              </h2>
              <p className="mt-1 font-display text-4xl font-extrabold text-(--color-cyan)">
                {formatFee(status === "ended" ? standard.incl : offer.includingGst)}
                <span className="ml-2 text-base font-semibold">including GST</span>
              </p>
              <p className="mt-1 text-sm text-(--color-muted)">
                {formatFee(status === "ended" ? standard.excl : offer.beforeGst)} before GST
              </p>
              {status !== "ended" && (
                <p className="mt-3 text-sm text-(--color-muted)">
                  Original fee {formatFee(standard.incl)} including GST ({formatFee(standard.excl)} before GST)
                </p>
              )}
            </div>
            {status !== "ended" && (
              <div className="border-t border-(--color-border) bg-(--color-bg) p-5 sm:border-t-0 sm:border-l sm:p-6">
                <p className="font-semibold">1 Jan to 31 Dec 2027 · Full certificate</p>
                <dl className="mt-3 grid gap-2 text-sm">
                  <div className="flex flex-wrap gap-x-2">
                    <dt className="font-bold text-(--color-cyan)">{formatFee(offer.instalment)}</dt>
                    <dd>Before the first class</dd>
                  </div>
                  <div className="flex flex-wrap gap-x-2">
                    <dt className="font-bold text-(--color-cyan)">{formatFee(offer.instalment)}</dt>
                    <dd>Two months after the first class</dd>
                  </div>
                </dl>
                <p className="mt-3 text-xs leading-relaxed text-(--color-muted)">
                  Offer availability after 18 Nov 2027 is subject to renewal of the Academy’s PEI registration.
                </p>
              </div>
            )}
          </div>
          <p className="mt-3 text-xs leading-relaxed text-(--color-muted)">
            Tertiary Infotech Academy · PEI registration 201200696W · 19 Nov 2025 to 18 Nov 2027
          </p>
        </Container>
      </section>
    </>
  );
}

type ProgrammeModule = { id: number; title: string; details: string | null };
const moduleSummaries = [
  "Develop AI security policies, assign governance responsibilities, and plan incident response.",
  "Assess AI risks and vulnerabilities, choose how to address them, and evaluate suppliers.",
  "Design security controls for AI systems and plan how to monitor them throughout the AI life cycle.",
];

export function AIGovernanceCurriculum({
  modules,
  outcomes,
}: {
  modules: ProgrammeModule[];
  outcomes: string[];
}) {
  return (
    <section className="py-8" aria-labelledby="governance-modules">
      <Container width="default" className="grid items-start gap-6 lg:grid-cols-[1.55fr_1fr]">
        <div>
          <h2 id="governance-modules" className="font-display text-[clamp(1.75rem,3vw,2.5rem)] leading-tight font-extrabold">Modules and course timeline</h2>
          <p className="mt-2 text-sm leading-relaxed text-(--color-muted) sm:text-base">
            Three modules over approximately 3.5 months. Each module has 12 teaching sessions and one assessment, for 39 hours per module.
          </p>
          <p className="mt-1 text-sm text-(--color-muted)">Admissions confirms the live class timetable with applicants.</p>
          <ol className="mt-5 border-s-2 border-(--color-cyan)/25">
            {modules.map((module, index) => (
              <li key={module.id} className="group relative pb-3 ps-5 last:pb-0">
                <span aria-hidden className="absolute start-[-7px] top-5 size-3 rounded-full border-2 border-(--color-bg) bg-(--color-cyan)" />
                <div className="rounded-lg border border-(--color-border) bg-(--color-bg-elevated) p-4 transition-colors group-hover:border-(--color-cyan)/45 sm:p-5">
                  <p className="text-xs font-semibold text-(--color-cyan)">Module {index + 1} · Sessions {index * 13 + 1}–{(index + 1) * 13} · 39 hours</p>
                  <h3 className="mt-1.5 font-display text-xl leading-snug font-bold">{module.title.replace(/^Module\s+\d+\s*:\s*/i, "")}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-(--color-muted)">{moduleSummaries[index] ?? module.details}</p>
                  {module.details && (
                    <details className="mt-3 text-sm">
                      <summary className="w-fit cursor-pointer font-semibold text-(--color-cyan)">Module details</summary>
                      <p className="mt-2 leading-relaxed whitespace-pre-line text-(--color-muted)">{module.details}</p>
                    </details>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </div>
        {outcomes.length > 0 && (
          <div className="rounded-xl border border-(--color-border) bg-(--color-bg-elevated) p-5 sm:p-6 lg:sticky lg:top-24">
            <h2 className="font-display text-[clamp(1.75rem,3vw,2.5rem)] leading-tight font-extrabold">Learning outcomes</h2>
            <ul className="mt-3 divide-y divide-(--color-border)">
              {outcomes.map((outcome) => (
                <li key={outcome} className="flex items-start gap-3 py-3 text-sm leading-relaxed text-(--color-muted)">
                  <HiCheckCircle aria-hidden className="mt-0.5 size-5 shrink-0 text-(--color-cyan)" />
                  <span>{outcome}</span>
                </li>
              ))}
            </ul>
            <h3 className="mt-3 border-t border-(--color-border) pt-4 font-display text-lg font-bold">Entry requirements</h3>
            <p className="mt-2 text-sm leading-relaxed text-(--color-muted)">
              Applicants must be at least 21 and have at least C6 in three GCE O-Level subjects or equivalent.
              Mature applicants may qualify from age 25 with at least four years of work experience.
            </p>
          </div>
        )}
      </Container>
    </section>
  );
}

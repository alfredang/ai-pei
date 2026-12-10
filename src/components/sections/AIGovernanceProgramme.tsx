import Image from "next/image";
import Link from "next/link";
import { HiArrowDownTray, HiArrowUpRight, HiCheckCircle, HiClock, HiCodeBracketSquare, HiCpuChip, HiLink, HiShieldCheck, HiVideoCamera, HiWrenchScrewdriver } from "react-icons/hi2";
import { Container } from "@/components/layout/Container";
import {
  AI_GOVERNANCE_BROCHURE,
  AI_GOVERNANCE_CLASSES,
  AI_GOVERNANCE_IMAGE,
  AI_GOVERNANCE_OFFER,
  AI_GOVERNANCE_PERMISSION_DIRECTORY,
  WSQ_AI_SECURITY_PROFESSIONAL,
  aiGovernanceOfferStatus,
} from "@/lib/ai-governance-intake";
import { courseFee } from "@/lib/course-fee";

const standard = courseFee(3);
const money = new Intl.NumberFormat("en-SG", { maximumFractionDigits: 2 });
const formatFee = (amount: number) => `S$${money.format(amount)}`;

export function AIGovernanceHero({
  title,
  courseCode,
  status,
  intake,
}: {
  title: string;
  courseCode: string | null;
  status: ReturnType<typeof aiGovernanceOfferStatus>;
  intake?: string;
}) {
  const offer = AI_GOVERNANCE_OFFER;

  return (
    <>
      <section data-theme="dark" className="overflow-hidden bg-(--color-bg) text-(--color-text)">
        <Container width="default" className="relative grid items-stretch gap-6 py-7 md:grid-cols-[1.05fr_1fr] lg:gap-10">
          <div className="reveal relative z-10 self-center">
            <p className="mb-2 text-sm font-semibold text-(--color-cyan)">{intake ? `${intake} · ` : ""}Live online · Instructor-led</p>
            <h1 className="max-w-[34rem] font-display text-[clamp(1.85rem,4vw,3.45rem)] leading-[1.03] font-extrabold text-balance">{title}</h1>
            <p className="mt-4 max-w-xl text-[clamp(1.2rem,2.4vw,1.7rem)] leading-tight font-semibold text-white">
              Your team is about to launch an AI system. Would you sign off?
            </p>
            <p className="mt-2.5 max-w-lg text-sm leading-relaxed text-(--color-muted) sm:text-base">
              Learn how{" "}
              <a href={WSQ_AI_SECURITY_PROFESSIONAL} target="_blank" rel="noopener noreferrer" className="font-semibold text-(--color-cyan) underline underline-offset-4 hover:no-underline">
                AI security
              </a>{" "}
              engineers assess AI cyber security risk and decide which safeguards an organisation needs before launch.
            </p>
            <ul aria-label="How the classes run" className="mt-4 grid max-w-lg gap-2 text-sm sm:grid-cols-3">
              {[
                { icon: HiVideoCamera, text: AI_GOVERNANCE_CLASSES.delivery },
                { icon: HiClock, text: `${AI_GOVERNANCE_CLASSES.schedule} (SGT)` },
                { icon: HiWrenchScrewdriver, text: AI_GOVERNANCE_CLASSES.style },
              ].map(({ icon: Icon, text }) => (
                <li key={text} className="flex items-start gap-2 rounded-lg border border-(--color-border) bg-(--color-bg-elevated) px-3 py-2 leading-snug">
                  <Icon aria-hidden className="mt-0.5 size-4 shrink-0 text-(--color-cyan)" />
                  <span>{text}</span>
                </li>
              ))}
            </ul>
            <div className="mt-5 max-w-lg border-s-2 border-(--color-cyan) bg-(--color-bg-elevated) px-4 py-3">
              <h2 id="governance-fee" className="text-sm font-semibold text-(--color-muted)">
                {status === "upcoming" ? "2027 promotional course fee" : status === "active" ? "Promotional course fee" : "Course fee"}
              </h2>
              <p className="mt-0.5 flex flex-wrap items-baseline gap-x-3">
                {status !== "ended" && (
                  <del className="font-display text-2xl leading-none font-bold text-(--color-muted) decoration-2 sm:text-3xl">
                    <span className="sr-only">Original fee </span>{formatFee(standard.incl)}
                  </del>
                )}
                <strong className="font-display text-5xl leading-none text-(--color-cyan) sm:text-6xl">
                  {status !== "ended" && <span className="sr-only">Promotional fee </span>}
                  {formatFee(status === "ended" ? standard.incl : offer.includingGst)}
                </strong>
                <span className="text-sm font-semibold">including GST</span>
              </p>
              <p className="mt-1 text-sm text-(--color-muted)">
                {status !== "ended" && <><del>{formatFee(standard.excl)}</del>{" "}</>}
                {formatFee(status === "ended" ? standard.excl : offer.beforeGst)} before GST
                {status !== "ended" && <span> · {offer.dates}</span>}
              </p>
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2.5">
              <a href="#register" className="btn-primary">Register your interest</a>
              <a href={AI_GOVERNANCE_BROCHURE} download className="inline-flex items-center gap-2 py-2 text-sm font-semibold text-(--color-cyan) underline-offset-4 hover:underline">
                <HiArrowDownTray aria-hidden className="size-5" /> Download brochure (PDF)
              </a>
            </div>
          </div>
          <figure className="group relative min-h-64 overflow-hidden rounded-xl border border-(--color-cyan)/20 md:min-h-[27rem]">
            <Image
              src={AI_GOVERNANCE_IMAGE.url}
              alt={AI_GOVERNANCE_IMAGE.alt}
              fill
              sizes="(min-width: 1280px) 545px, (min-width: 768px) 46vw, 90vw"
              className="object-cover object-[62%_51%] transition-transform duration-700 motion-safe:group-hover:scale-105"
              preload
            />
            <figcaption className="absolute inset-x-0 bottom-0 bg-linear-to-t from-(--color-bg) to-transparent px-4 pt-14 pb-4 sm:px-5">
              <dl className="grid grid-cols-3 gap-2 border-t border-white/30 pt-3 text-white">
                <div><dt className="text-xs">Learning hours</dt><dd className="font-display text-2xl font-bold">117</dd></div>
                <div><dt className="text-xs">Modules</dt><dd className="font-display text-2xl font-bold">3</dd></div>
                <div><dt className="text-xs">Part-time duration</dt><dd className="font-display text-2xl font-bold">3.5 months</dd></div>
              </dl>
            </figcaption>
          </figure>
        </Container>
      </section>

      <section aria-label="Course fee and instalments" className="border-b border-(--color-border) bg-(--color-bg-deeper) py-4">
        <Container width="default">
          {status !== "ended" && (
            <div className="grid gap-y-2 rounded-xl border border-(--color-border) bg-(--color-bg-elevated) px-4 py-3 text-sm sm:grid-cols-[1fr_1.1fr_1.2fr] sm:items-center sm:gap-4 sm:px-5">
              <p className="font-display text-lg font-bold">Two equal instalments</p>
              <p><strong className="me-2 text-(--color-cyan)">{formatFee(offer.instalment)}</strong>before the first class</p>
              <p><strong className="me-2 text-(--color-cyan)">{formatFee(offer.instalment)}</strong>two months after the first class</p>
            </div>
          )}
          <div className="mt-3 rounded-lg border border-(--color-border) bg-(--color-bg-elevated) px-4 py-3 sm:flex sm:items-center sm:justify-between sm:gap-4">
            {courseCode && (
              <p className="text-sm text-(--color-muted)">
                Course Code: <strong className="text-(--color-text)">{courseCode}</strong>
              </p>
            )}
            <div>
              <a href={AI_GOVERNANCE_PERMISSION_DIRECTORY} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-(--color-cyan) underline underline-offset-4 sm:min-h-0">
                Verify in TPGateway’s permitted courses directory <HiArrowUpRight aria-hidden className="size-3.5 shrink-0" />
              </a>
              <p className="text-xs leading-relaxed text-(--color-muted)">Search for “AI Security and Governance Management”.</p>
            </div>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-(--color-muted)">
            Tertiary Infotech Academy · PEI registration 201200696W · 19 Nov 2025 to 18 Nov 2027.
            {status !== "ended" && " Offer availability after 18 Nov 2027 is subject to PEI registration renewal."}
          </p>
        </Container>
      </section>
    </>
  );
}

const launchDecisions = [
  { question: "Who owns the decision?", answer: "Set clear responsibilities, define the rules and know who takes charge if something goes wrong." },
  { question: "What could go wrong?", answer: "Assess the risks in your AI system and the suppliers it depends on, then decide which ones need action." },
  { question: "What would make it ready?", answer: "Choose controls for your data and models, and decide what to monitor after launch." },
];

export function AIGovernanceStory() {
  return (
    <section className="py-7" aria-labelledby="governance-story">
      <Container width="default" className="grid gap-5 lg:grid-cols-[0.85fr_1.15fr] lg:items-stretch">
        <div className="group relative min-h-48 overflow-hidden rounded-xl bg-(--color-bg-deeper)">
          <Image
            src="/images/programmes/ai-security-governance.webp"
            alt="Illustration of a shield protecting an AI network above the Singapore skyline"
            fill
            sizes="(min-width: 1024px) 510px, 90vw"
            className="object-cover object-[60%_50%] transition-transform duration-700 motion-safe:group-hover:scale-105"
          />
        </div>
        <div className="rounded-xl border border-(--color-border) bg-(--color-bg-elevated) p-5 sm:p-6">
          <h2 id="governance-story" className="font-display text-[clamp(1.65rem,3.25vw,2.65rem)] leading-tight font-extrabold">Build a launch decision you can defend</h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-(--color-muted) sm:text-base">
            Imagine your company is about to use AI to answer customer enquiries. In this instructor-led AI security and AI governance course, taught live online from Singapore, you practise AI security management on that launch decision. The three modules show how to assign responsibility, assess AI cyber security risks in models and suppliers, and choose safeguards.
          </p>
          <ol className="mt-4 border-t border-(--color-border)">
            {launchDecisions.map(({ question, answer }, index) => (
              <li key={question} className="grid grid-cols-[2rem_1fr] gap-3 border-b border-(--color-border) py-2.5 last:border-b-0 last:pb-0">
                <span aria-hidden className="font-mono text-lg font-semibold text-(--color-cyan)">{String(index + 1).padStart(2, "0")}</span>
                <div>
                  <h3 className="font-display text-lg font-bold">{question}</h3>
                  <p className="text-sm leading-relaxed text-(--color-muted)">{answer}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </Container>
    </section>
  );
}

const securityPillars = [
  {
    title: "LLM Security",
    icon: HiShieldCheck,
    detail: "Recognise risks to large language models and choose controls for inputs, outputs and sensitive data.",
    modules: "Modules 2 and 3",
  },
  {
    title: "AI APIs and MCP",
    icon: HiLink,
    detail: "Assess AI APIs and Model Context Protocol integrations for access, permissions and supplier risk.",
    modules: "Modules 2 and 3",
  },
  {
    title: "Agentic AI",
    icon: HiCpuChip,
    detail: "Set boundaries for AI agents, decide which actions need human approval, and monitor what agents do.",
    modules: "Modules 1 and 3",
  },
  {
    title: "Vibe Coding",
    icon: HiCodeBracketSquare,
    detail: "Review AI-generated code and define the checks it needs before release.",
    modules: "Modules 1 and 3",
  },
];

export function AIGovernancePillars() {
  return (
    <section id="ai-security-pillars" aria-labelledby="ai-security-pillars-heading" className="border-t border-(--color-border)">
      <Container width="default">
        <div className="overflow-hidden rounded-xl border border-(--color-border) bg-(--color-bg-elevated) lg:grid lg:grid-cols-[0.75fr_1.25fr]">
          <div data-theme="dark" className="bg-(--color-bg-elevated) p-5 text-(--color-text) sm:p-6">
            <h2 id="ai-security-pillars-heading" className="font-display text-[clamp(1.65rem,3vw,2.5rem)] leading-tight font-extrabold">
              The 4 Pillars of AI Security
            </h2>
            <p className="mt-2 max-w-sm text-sm leading-relaxed text-(--color-muted)">
              The course covers all four pillars across its three modules, from protecting language models to reviewing AI-generated code.
            </p>
          </div>
          <ul className="grid gap-px bg-(--color-border) sm:grid-cols-2">
            {securityPillars.map(({ title, icon: Icon, detail, modules }) => (
              <li key={title} className="grid grid-cols-[auto_1fr] gap-3 bg-(--color-bg-elevated) p-4 sm:p-5">
                <Icon aria-hidden className="mt-0.5 size-6 text-(--color-cyan)" />
                <div>
                  <h3 className="font-display text-lg font-bold text-(--color-text)">{title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-(--color-muted)">{detail}</p>
                  <p className="mt-2 text-xs font-semibold text-(--color-cyan)">{modules}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </Container>
    </section>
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
    <section className="border-y border-(--color-border) bg-(--color-bg-deeper) py-8" aria-labelledby="governance-modules">
      <Container width="default" className="grid items-start gap-6 lg:grid-cols-[1.55fr_1fr]">
        <div>
          <h2 id="governance-modules" className="font-display text-[clamp(1.75rem,3vw,2.5rem)] leading-tight font-extrabold">AI security and governance course timeline</h2>
          <p className="mt-2 text-sm leading-relaxed text-(--color-muted) sm:text-base">
            Three modules over approximately 3.5 months. Each module has 12 teaching sessions and one exam, for 39 hours per module.
          </p>
          <p className="mt-1 text-sm text-(--color-muted)">
            An instructor teaches every class live online, {AI_GOVERNANCE_CLASSES.schedule} {AI_GOVERNANCE_CLASSES.timeZone}.
            Classes are highly hands-on and practical. Admissions confirms the class days with applicants.
          </p>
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

const catalogMoney = (amount: number) =>
  `$${amount.toLocaleString("en-SG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/**
 * Featured card for the /courses.html catalogue while the 2027 promotion is
 * upcoming or active: full width, dark, glowing border and a blinking badge.
 */
export function AIGovernancePromoCard({
  href,
  title,
  summary,
  tags,
  status,
}: {
  href: string;
  title: string;
  summary: string | null;
  tags: string[];
  status: "upcoming" | "active";
}) {
  const offer = AI_GOVERNANCE_OFFER;
  return (
    <Link href={href} data-theme="dark" className="promo-card group mb-6 block">
      <div className="promo-card-inner grid gap-6 p-6 md:grid-cols-[1.35fr_1fr] md:items-center md:gap-10 md:p-8">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <span className="promo-badge">
              <span aria-hidden className="promo-badge-dot" />
              {status === "upcoming" ? "2027 Promotion" : "Promotion"}
            </span>
            <span className="meta-line">
              {tags.slice(0, 3).map((t) => (
                <span key={t}>{t}</span>
              ))}
            </span>
          </div>
          <h3 className="mt-4 font-display text-[clamp(1.4rem,2.6vw,2rem)] leading-tight font-extrabold text-(--color-text) transition group-hover:text-(--color-cyan)">
            {title}
          </h3>
          {summary && <p className="mt-3 max-w-2xl leading-relaxed text-(--color-muted)">{summary}</p>}
          <ul aria-label="How the classes run" className="mt-4 flex flex-wrap gap-2 text-xs">
            {[AI_GOVERNANCE_CLASSES.delivery, `${AI_GOVERNANCE_CLASSES.schedule} (SGT)`, "117 learning hours · 3 modules"].map((t) => (
              <li key={t} className="rounded-full border border-(--color-border) bg-(--color-bg-deeper) px-3 py-1 text-(--color-text)">
                {t}
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-xl border border-(--color-amber)/40 bg-(--color-bg-deeper) p-5">
          <p className="text-sm font-semibold text-(--color-amber)">
            {status === "upcoming" ? "2027 promotional course fee" : "Promotional course fee"}
          </p>
          <p className="mt-1 text-lg font-semibold text-(--color-muted)">
            <del className="decoration-2">
              <span className="sr-only">Original fee </span>
              {standard.exclText}
            </del>{" "}
            <span className="text-xs font-normal">excl. GST</span>
          </p>
          <p className="mt-1 flex flex-wrap items-baseline gap-x-2">
            <strong className="font-display text-5xl leading-none text-(--color-cyan)">
              <span className="sr-only">Promotional fee </span>
              {catalogMoney(offer.beforeGst)}
            </strong>
            <span className="text-sm font-semibold text-(--color-text)">excl. GST</span>
          </p>
          <p className="mt-1 text-sm text-(--color-muted)">
            {catalogMoney(offer.includingGst)} incl. GST · <del>{standard.inclText}</del>
          </p>
          <p className="mt-3 inline-block rounded-md bg-(--color-amber) px-2.5 py-1 text-sm font-bold text-(--color-bg)">
            Save {catalogMoney(standard.excl - offer.beforeGst)} · {offer.dates}
          </p>
          <span className="btn-primary mt-4 flex w-full justify-center">View promotion →</span>
        </div>
      </div>
    </Link>
  );
}

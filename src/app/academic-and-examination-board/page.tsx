/* eslint-disable @next/next/no-img-element */
import type { Metadata } from "next";
import Link from "next/link";
import { FaLinkedinIn } from "react-icons/fa6";
import { HiAcademicCap, HiCheckCircle, HiClipboardDocumentCheck } from "react-icons/hi2";
import { Container } from "@/components/layout/Container";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { BOARDS, getBoardMembers, type BoardMember } from "@/lib/boards";
import { htmlPath } from "@/lib/html-url";

export const revalidate = 300;

const SITE_URL = "https://www.tertiaryinfotech.edu.sg";
const PAGE_URL = `${SITE_URL}/academic-and-examination-board.html`;
const TITLE = "Academic Board and Examination Board";
const DESCRIPTION =
  "Meet the Academic Board and Examination Board of Tertiary Infotech Academy, the members who oversee course quality, admissions, examinations and appeals.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  keywords:
    "academic board, examination board, private education institution Singapore, PEI academic board, Tertiary Infotech Academy board members, academic quality Singapore",
  alternates: { canonical: PAGE_URL, languages: { "en-SG": PAGE_URL, "x-default": PAGE_URL } },
  openGraph: {
    type: "website",
    locale: "en_SG",
    url: PAGE_URL,
    title: `${TITLE} | Tertiary Infotech Academy`,
    description: DESCRIPTION,
    siteName: "Tertiary Infotech Academy",
    images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "Academic Board and Examination Board, Tertiary Infotech Academy" }],
  },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION, images: ["/opengraph-image"] },
};

const BOARD_ICONS = { academic: HiAcademicCap, examination: HiClipboardDocumentCheck };
// Date of the members' appointment letters (see src/lib/boards.ts).
const APPOINTED = "25 April 2025";

function initials(name: string) {
  return name
    .replace(/^(Dr|Mr|Ms|Mrs|Prof)\.?\s+/i, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
}

/** A member's portrait, or their initials when no photo is saved. */
function Portrait({ m, size, className = "" }: { m: BoardMember; size: number; className?: string }) {
  return m.photoUrl ? (
    <img
      src={m.photoUrl}
      alt={`Portrait of ${m.name}`}
      width={size}
      height={size}
      loading="lazy"
      style={{ width: size, height: size }}
      className={`rounded-full object-cover shrink-0 border-2 border-(--color-bg-elevated) bg-(--color-bg-deeper) ${className}`}
    />
  ) : (
    <div
      aria-hidden
      style={{ width: size, height: size, fontSize: size * 0.3 }}
      className={`rounded-full shrink-0 grid place-items-center font-display font-bold text-(--color-cyan) border-2 border-(--color-bg-elevated) bg-(--color-bg-deeper) ${className}`}
    >
      {initials(m.name)}
    </div>
  );
}

function LinkedInLink({ m }: { m: BoardMember }) {
  if (!m.linkedinUrl) return null;
  return (
    <a
      href={m.linkedinUrl}
      target="_blank"
      rel="noopener noreferrer"
      className="mt-auto inline-flex min-h-11 items-center gap-2 self-start rounded-lg border border-(--color-border) px-4 text-sm font-semibold hover:border-(--color-cyan) hover:text-(--color-cyan) transition"
    >
      <FaLinkedinIn className="w-4 h-4" aria-hidden />
      LinkedIn profile
      <span className="sr-only"> of {m.name} (opens in a new tab)</span>
    </a>
  );
}

export default async function BoardPage() {
  const members = await getBoardMembers();
  // The Principal leads the page; everyone else sits beside them.
  const leadIndex = Math.max(0, members.findIndex((m) => /^principal\b/i.test(m.role)));
  const lead = members[leadIndex];
  const others = members.filter((_, i) => i !== leadIndex);
  const onBoth = members.length > 0 && members.every((m) => m.boards.length === BOARDS.length);
  const counts = BOARDS.map((b) => ({ ...b, members: members.filter((m) => m.boards.includes(b.key)) }));

  const pageLd = {
    "@context": "https://schema.org",
    "@type": "AboutPage",
    name: TITLE,
    url: PAGE_URL,
    inLanguage: "en-SG",
    description: DESCRIPTION,
    mainEntity: {
      "@type": "EducationalOrganization",
      name: "Tertiary Infotech Academy",
      url: SITE_URL,
      member: members.map((m) => ({
        "@type": "Person",
        name: m.name,
        jobTitle: m.role,
        description: m.summary,
        ...(m.photoUrl ? { image: m.photoUrl } : {}),
        ...(m.linkedinUrl ? { sameAs: [m.linkedinUrl] } : {}),
      })),
    },
  };
  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_URL}/` },
      { "@type": "ListItem", position: 2, name: TITLE, item: PAGE_URL },
    ],
  };

  return (
    <>
      <Navbar />
      <main>
        <section className="pt-6 pb-6 md:pt-10">
          <Container>
            <div className="grid gap-8 lg:grid-cols-12 items-center">
              <div className="lg:col-span-7 reveal">
                <h1 className="font-display text-[clamp(2.1rem,4.6vw,3.25rem)] font-extrabold leading-[1.06]">
                  Academic Board and <span className="gradient-text">Examination Board</span>
                </h1>
                <p className="mt-4 text-(--color-muted) text-lg">
                  As a registered Private Education Institution in Singapore, Tertiary Infotech Academy has an Academic Board
                  and an Examination Board. Together they are responsible for the quality of our courses and for fair,
                  consistent assessment of every student.
                </p>
                <div className="mt-6 flex flex-wrap gap-3">
                  <a href="#members" className="btn-primary">Meet the members</a>
                  <a href="#roles" className="btn-secondary">What the boards do</a>
                </div>
              </div>

              {members.length > 0 && (
                <div className="lg:col-span-5 glass rounded-2xl p-6 reveal reveal-d1">
                  <div className="flex items-center">
                    {members.map((m, i) => (
                      <Portrait key={m.name} m={m} size={72} className={`${i ? "-ml-4" : ""} shadow-sm`} />
                    ))}
                  </div>
                  <dl className="mt-5 divide-y divide-(--color-border) border-y border-(--color-border)">
                    {counts.map((b) => {
                      const Icon = BOARD_ICONS[b.key];
                      return (
                        <div key={b.key} className="flex items-center gap-3 py-3">
                          <Icon className="w-6 h-6 text-(--color-cyan) shrink-0" aria-hidden />
                          <dt className="font-semibold flex-1">{b.name}</dt>
                          <dd className="font-mono text-sm text-(--color-muted)">
                            {b.members.length} {b.members.length === 1 ? "member" : "members"}
                          </dd>
                        </div>
                      );
                    })}
                  </dl>
                  <p className="mt-4 text-sm text-(--color-muted)">
                    {lead && /^principal\b/i.test(lead.role) ? <>Led by <span className="text-(--color-text) font-semibold">{lead.name}</span>, Principal. </> : null}
                    Members appointed {APPOINTED}.
                  </p>
                </div>
              )}
            </div>
          </Container>
        </section>

        <section className="py-6 md:py-8 scroll-mt-24" id="members" aria-labelledby="members-heading">
          <Container>
            <div className="flex flex-wrap items-end justify-between gap-3 mb-6">
              <h2 id="members-heading" className="font-display text-[clamp(1.75rem,3vw,2.5rem)] font-bold">
                Board members
              </h2>
              {onBoth && <p className="text-(--color-muted)">Every member sits on both boards.</p>}
            </div>
            {lead && (
              <div className="grid gap-px rounded-2xl overflow-hidden border border-(--color-border) bg-(--color-border) lg:grid-cols-12">
                <article className={`bg-(--color-bg-elevated) p-6 md:p-7 flex flex-col reveal ${others.length ? "lg:col-span-5" : "lg:col-span-12"}`}>
                  <div className="board-ring self-start">
                    <Portrait m={lead} size={168} />
                  </div>
                  <h3 className="mt-5 font-display text-2xl font-bold leading-tight">{lead.name}</h3>
                  {lead.credentials && <p className="mt-1 text-(--color-muted)">{lead.credentials}</p>}
                  {lead.role && <p className="mt-3 text-sm font-semibold text-(--color-cyan)">{lead.role}</p>}
                  <p className="mt-3 mb-5 text-(--color-muted) leading-relaxed">{lead.summary}</p>
                  <LinkedInLink m={lead} />
                </article>
                {others.length > 0 && (
                  <div className="lg:col-span-7 grid gap-px bg-(--color-border)">
                    {others.map((m, i) => (
                      <article
                        key={m.name}
                        className={`bg-(--color-bg-elevated) p-6 md:p-7 flex flex-col sm:flex-row gap-5 card-hover reveal reveal-d${Math.min(i + 1, 4)}`}
                      >
                        <Portrait m={m} size={120} />
                        <div className="flex flex-col min-w-0 flex-1">
                          <h3 className="font-display text-xl font-bold leading-tight">{m.name}</h3>
                          {m.credentials && <p className="mt-1 text-sm text-(--color-muted)">{m.credentials}</p>}
                          {m.role && <p className="mt-2 text-sm font-semibold text-(--color-cyan)">{m.role}</p>}
                          <p className="mt-3 mb-4 text-(--color-muted) leading-relaxed">{m.summary}</p>
                          <LinkedInLink m={m} />
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </div>
            )}
          </Container>
        </section>

        <section className="py-6 md:py-8 pb-10 scroll-mt-24" id="roles" aria-labelledby="roles-heading">
          <Container>
            <div className="flex flex-wrap items-end justify-between gap-3 mb-6">
              <h2 id="roles-heading" className="font-display text-[clamp(1.75rem,3vw,2.5rem)] font-bold">
                What the boards do
              </h2>
              <div className="flex flex-wrap gap-3">
                <Link href={htmlPath("/courses")} className="btn-primary">
                  See our Advanced Certificates →
                </Link>
                <Link href="/#contact" className="btn-secondary">
                  Contact the academy
                </Link>
              </div>
            </div>
            <div className="grid gap-px rounded-2xl overflow-hidden border border-(--color-border) bg-(--color-border) md:grid-cols-2">
              {counts.map((b, i) => {
                const Icon = BOARD_ICONS[b.key];
                return (
                  <article key={b.key} className={`bg-(--color-bg-elevated) p-6 md:p-7 flex flex-col reveal reveal-d${i + 1}`}>
                    <div className="flex items-center gap-3">
                      <Icon className="w-8 h-8 text-(--color-cyan)" aria-hidden />
                      <h3 className="font-display text-xl font-bold">{b.name}</h3>
                    </div>
                    <p className="mt-3 text-(--color-muted)">{b.lead}</p>
                    <ul className="mt-4 mb-5 space-y-2">
                      {b.duties.map((d) => (
                        <li key={d} className="flex gap-3">
                          <HiCheckCircle className="w-5 h-5 mt-0.5 shrink-0 text-(--color-cyan)" aria-hidden />
                          <span>{d}</span>
                        </li>
                      ))}
                    </ul>
                    {b.members.length > 0 && (
                      <div className="mt-auto pt-4 border-t border-(--color-border) flex flex-wrap items-center gap-3">
                        <div className="flex">
                          {b.members.map((m, j) => (
                            <Portrait key={m.name} m={m} size={40} className={j ? "-ml-3" : ""} />
                          ))}
                        </div>
                        <p className="text-sm text-(--color-muted)">
                          <span className="sr-only">Members: </span>
                          {b.members.map((m) => m.name).join(" · ")}
                        </p>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </Container>
        </section>
      </main>
      <Footer />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(pageLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }} />
    </>
  );
}

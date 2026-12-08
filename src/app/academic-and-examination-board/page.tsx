/* eslint-disable @next/next/no-img-element */
import type { Metadata } from "next";
import Link from "next/link";
import { FaLinkedinIn } from "react-icons/fa6";
import { HiAcademicCap, HiClipboardDocumentCheck } from "react-icons/hi2";
import { Container } from "@/components/layout/Container";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { getBoardMembers } from "@/lib/boards";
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

// The duties are those set out in each member's appointment letter.
const BOARDS = [
  {
    icon: HiAcademicCap,
    name: "Academic Board",
    lead: "Develops, implements and reviews the policies and procedures that keep academic quality high across every programme.",
    duties: [
      "Develops and reviews academic policies and procedures",
      "Sees that academic standards are implemented and followed",
      "Monitors and improves the quality and relevance of the curriculum",
      "Approves new courses and programmes",
      "Reviews and approves admission criteria and graduation requirements",
    ],
  },
  {
    icon: HiClipboardDocumentCheck,
    name: "Examination Board",
    lead: "Develops and implements the processes for the conduct of examinations and assessments.",
    duties: [
      "Develops and reviews examination and assessment policies and procedures",
      "Sees that examinations and assessments are fair, transparent and equitable",
      "Oversees the moderation of assessment papers for consistency and validity",
      "Hears and resolves appeals on examinations and assessments, promptly and objectively",
      "For externally developed courses, sees that assessments follow the course owner's procedures",
    ],
  },
];

function initials(name: string) {
  return name
    .replace(/^(Dr|Mr|Ms|Mrs|Prof)\.?\s+/i, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
}

export default async function BoardPage() {
  const members = await getBoardMembers();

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
        <section className="pt-8 pb-8 md:pt-12">
          <Container>
            <div className="kicker mb-4">[ ACADEMIC GOVERNANCE ]</div>
            <h1 className="font-display text-[clamp(2.1rem,4.6vw,3.25rem)] font-extrabold leading-[1.06] mb-4 max-w-4xl">
              Academic Board and <span className="gradient-text">Examination Board</span>
            </h1>
            <p className="text-(--color-muted) text-lg max-w-3xl">
              As a registered Private Education Institution in Singapore, Tertiary Infotech Academy has an Academic Board and
              an Examination Board. Together they are responsible for the quality of our courses and for fair, consistent
              assessment of every student.
            </p>
          </Container>
        </section>

        <section className="pb-10" aria-labelledby="members">
          <Container>
            <h2 id="members" className="font-display text-2xl md:text-3xl font-bold mb-6">
              Board members
            </h2>
            <ul className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {members.map((m) => (
                <li key={m.name} className="glass rounded-2xl p-6 flex flex-col">
                  <div className="flex items-center gap-4 mb-4">
                    {m.photoUrl ? (
                      <img
                        src={m.photoUrl}
                        alt={`Portrait of ${m.name}`}
                        width={96}
                        height={96}
                        loading="lazy"
                        className="w-24 h-24 rounded-full object-cover shrink-0 border border-(--color-border)"
                      />
                    ) : (
                      <div
                        aria-hidden
                        className="w-24 h-24 rounded-full shrink-0 grid place-items-center font-display text-2xl font-bold text-(--color-cyan) border border-(--color-border) bg-(--color-cyan)/10"
                      >
                        {initials(m.name)}
                      </div>
                    )}
                    <div className="min-w-0">
                      <h3 className="font-display text-xl font-bold leading-tight">{m.name}</h3>
                      {m.credentials && <p className="text-sm text-(--color-muted) mt-1">{m.credentials}</p>}
                    </div>
                  </div>
                  {m.role && <p className="meta-label text-(--color-cyan) mb-3">{m.role}</p>}
                  <p className="text-(--color-muted) leading-relaxed flex-1">{m.summary}</p>
                  {m.linkedinUrl && (
                    <a
                      href={m.linkedinUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-5 inline-flex min-h-11 items-center gap-2 self-start rounded-lg border border-(--color-border) px-4 text-sm font-semibold hover:border-(--color-cyan) hover:text-(--color-cyan) transition"
                    >
                      <FaLinkedinIn className="w-4 h-4" aria-hidden />
                      LinkedIn profile
                      <span className="sr-only"> of {m.name} (opens in a new tab)</span>
                    </a>
                  )}
                </li>
              ))}
            </ul>
          </Container>
        </section>

        <section className="pb-12" aria-labelledby="roles">
          <Container>
            <h2 id="roles" className="font-display text-2xl md:text-3xl font-bold mb-6">
              What the boards do
            </h2>
            <div className="grid gap-6 md:grid-cols-2">
              {BOARDS.map((b) => (
                <article key={b.name} className="glass rounded-2xl p-6">
                  <div className="flex items-center gap-3 mb-3">
                    <b.icon className="w-7 h-7 text-(--color-cyan)" aria-hidden />
                    <h3 className="font-display text-xl font-bold">{b.name}</h3>
                  </div>
                  <p className="text-(--color-muted) mb-4">{b.lead}</p>
                  <ul className="space-y-2 list-disc pl-5 text-(--color-muted)">
                    {b.duties.map((d) => (
                      <li key={d}>{d}</li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href={htmlPath("/courses")} className="btn-primary">
                See our Advanced Certificates →
              </Link>
              <Link
                href="/#contact"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-lg border border-(--color-border) hover:border-(--color-cyan) hover:text-(--color-cyan) transition"
              >
                Contact the academy
              </Link>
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

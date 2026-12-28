import { permanentRedirect, redirect } from "next/navigation";
import { db } from "@/db";
import { pages, redirects, categories } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { Container } from "@/components/layout/Container";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { ServiceLeadForm } from "@/components/sections/ServiceLeadForm";
import { absoluteHtmlUrl, htmlPath, STOREFRONT_ORIGIN } from "@/lib/html-url";
import { FaGithub } from "react-icons/fa";
import { HiArrowUpRight } from "react-icons/hi2";
import type { Metadata } from "next";

const PORTFOLIO_CATEGORY_SLUGS = new Set(["portfolio", "bespoke-apps"]);

export const dynamic = "force-dynamic";

async function getPage(slug: string) {
  const [p] = await db
    .select()
    .from(pages)
    .where(and(eq(pages.slug, slug), eq(pages.status, "published")))
    .limit(1);
  return p;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const page = await getPage(slug);
  if (!page) return { title: "Not found" };
  const canonical = htmlPath(page.canonicalUrl ?? `/${page.slug}`);
  const ogImage = page.ogImage ?? "/opengraph-image";
  return {
    title: page.seoTitle ?? page.title,
    description: page.seoDescription ?? page.excerpt ?? undefined,
    keywords: page.seoKeywords ?? undefined,
    alternates: { canonical },
    robots: page.noIndex ? { index: false } : undefined,
    openGraph: {
      title: page.seoTitle ?? page.title,
      description: page.seoDescription ?? page.excerpt ?? undefined,
      images: [ogImage],
      type: "article",
      url: htmlPath(`/${page.slug}`),
      locale: "en_SG",
      siteName: "Tertiary Infotech Academy",
    },
    twitter: {
      card: "summary_large_image",
      title: page.seoTitle ?? page.title,
      description: page.seoDescription ?? page.excerpt ?? undefined,
      images: [ogImage],
    },
  };
}

export default async function CmsPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  // Reserved top-level routes are handled by their own pages; the redirects table covers moved paths.
  const [redir] = await db
    .select()
    .from(redirects)
    .where(eq(redirects.fromPath, `/${slug}`))
    .limit(1);
  if (redir) redirect(redir.toPath);

  const page = await getPage(slug);
  // Not a page here: an old storefront address, so send it to the storefront.
  if (!page) permanentRedirect(`${STOREFRONT_ORIGIN}/${encodeURIComponent(slug)}.html`);

  const SITE_URL = "https://www.tertiaryinfotech.edu.sg";
  const pageUrl = absoluteHtmlUrl(SITE_URL, `/${page.slug}`);
  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_URL}/` },
      { "@type": "ListItem", position: 2, name: page.title, item: pageUrl },
    ],
  };
  const webPageLd = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: page.seoTitle ?? page.title,
    description: page.seoDescription ?? page.excerpt ?? undefined,
    url: pageUrl,
    inLanguage: "en-SG",
    isPartOf: { "@type": "WebSite", name: "Tertiary Infotech Academy", url: SITE_URL },
    dateModified: page.updatedAt?.toISOString(),
  };

  // Source-tag the embedded lead form so submissions are attributable to this page
  const leadSource = `page-${page.slug}`;

  // Portfolio pages link out to their GitHub repo (alfredang/<slug>).
  const [pageCategory] = page.categoryId
    ? await db.select().from(categories).where(eq(categories.id, page.categoryId)).limit(1)
    : [null];
  const isPortfolio = pageCategory ? PORTFOLIO_CATEGORY_SLUGS.has(pageCategory.slug) : false;
  const githubUrl = isPortfolio ? `https://github.com/alfredang/${page.slug}` : null;

  return (
    <>
      <Navbar />
      <main className="pt-16">
        <Container className="max-w-3xl py-16">
          <h1 className="text-3xl md:text-5xl font-bold mb-6">{page.title}</h1>
          {githubUrl && (
            <a
              href={githubUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="group inline-flex items-center gap-2 mb-8 px-4 py-2 rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 hover:border-(--color-cyan)/40 transition"
            >
              <FaGithub className="w-5 h-5 text-white/80 group-hover:text-(--color-cyan) transition" />
              <span className="text-sm font-mono text-white/80 group-hover:text-(--color-cyan) transition">
                alfredang/{page.slug}
              </span>
              <HiArrowUpRight className="w-4 h-4 text-white/40 group-hover:text-(--color-cyan) transition" />
            </a>
          )}
          <div
            className="prose-dark"
            dangerouslySetInnerHTML={{ __html: page.contentHtml ?? "" }}
          />
        </Container>

        {/* Consultation form — embedded on every DB-driven page so every URL doubles as a lead-gen funnel. */}
        <section className="relative py-16 border-t border-white/5">
          <div
            className="glow-blob"
            style={{
              bottom: "-30%",
              right: "10%",
              width: 460,
              height: 460,
              background: "radial-gradient(circle, #3CE07C 0%, transparent 70%)",
              opacity: 0.35,
            }}
          />
          <Container className="max-w-5xl relative">
            <div className="grid lg:grid-cols-[1fr_1fr] gap-10 items-start">
              <div>
                <div className="kicker mb-3">[ FREE CONSULTATION ]</div>
                <h2 className="font-display text-3xl md:text-4xl font-extrabold leading-tight">
                  Want something like <span className="gradient-text">{page.title}</span> for your team?
                </h2>
                <p className="mt-4 text-(--color-muted) leading-relaxed">
                  Tell us what you&apos;re building. We&apos;ll scope a fixed-fee deployment, share a working
                  prototype within 1&ndash;2 weeks, and hand over a self-hosted system you fully own — no
                  vendor lock-in, weekly demos, Singapore data residency by default.
                </p>
                <ul className="mt-5 space-y-2 text-sm text-white/80">
                  <li>✓ Fixed-fee scoping with a clear deliverable</li>
                  <li>✓ Weekly demo cadence — no surprises</li>
                  <li>✓ Self-hosted in your own cloud — your data, your control</li>
                  <li>✓ Free reply within 1 business day</li>
                </ul>
              </div>
              <ServiceLeadForm
                source={leadSource}
                buttonLabel="Book my free consultation →"
                qualifyingPlaceholder="Tell us about the project — team size, timeline, must-have integrations…"
              />
            </div>
          </Container>
        </section>
      </main>
      <Footer />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(webPageLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }}
      />
    </>
  );
}

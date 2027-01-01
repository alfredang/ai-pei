import type { Metadata } from "next";
import { SERVICE_PAGES } from "@/lib/service-pages";
import { ServicePageTemplate } from "@/components/sections/ServicePageTemplate";
import { getServicePageOverride, mergeServicePage } from "@/lib/site-settings";

const SLUG = "learning-management-system";
const baseContent = SERVICE_PAGES[SLUG];
const PAGE_URL = `https://www.tertiaryinfotech.edu.sg/${SLUG}.html`;

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const override = await getServicePageOverride(SLUG);
  const content = mergeServicePage(baseContent, override);
  return {
    title: content.meta.title,
    description: content.meta.description,
    // Copy of the tertiaryinfotech.com page, which is the one to index. A canonical, not
    // noindex: Search Console reports noindex pages as failed fixes (2 Jan 2027).
    alternates: { canonical: `https://www.tertiaryinfotech.com/${SLUG}` },
    openGraph: {
      type: "website",
      locale: "en_SG",
      url: PAGE_URL,
      title: content.meta.title,
      description: content.meta.description,
      siteName: "Tertiary Infotech Academy",
      images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "Tertiary Infotech Academy" }],
    },
    twitter: {
      card: "summary_large_image",
      title: content.meta.title,
      description: content.meta.description,
      images: ["/opengraph-image"],
    },
  };
}

export default async function Page() {
  const override = await getServicePageOverride(SLUG);
  const content = mergeServicePage(baseContent, override);
  return <ServicePageTemplate content={content} />;
}

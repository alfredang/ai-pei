import Link from "next/link";
import { requireStaff } from "@/lib/admin-role";

const tabs: { href: string; label: string; adminOnly?: boolean }[] = [
  { href: "/admin/marketing", label: "Dashboard" },
  { href: "/admin/marketing/blog", label: "Blog Pipeline" },
  { href: "/admin/marketing/newsletter", label: "Newsletter" },
  { href: "/admin/marketing/testimonials", label: "Testimonials", adminOnly: true },
  { href: "/admin/marketing/affiliate-payouts", label: "Affiliate Payouts" },
  { href: "/admin/marketing/redirects", label: "URL Redirects", adminOnly: true },
  { href: "/admin/posts", label: "Blog ↗" },
  { href: "/admin/leads", label: "Leads ↗" },
  { href: "/admin/affiliates", label: "Affiliates ↗" },
];

export default async function MarketingLayout({ children }: { children: React.ReactNode }) {
  const session = await requireStaff(["admin", "marketing"]);
  const isAdmin = session.roles.includes("admin");
  return (
    <div>
      <div className="mb-8">
        <h1 className="text-3xl font-bold font-display">Marketing</h1>
        <p className="text-sm text-(--color-muted) mt-1">
          {isAdmin ? "Newsletters, blog, testimonials, affiliates, leads and the site's URL redirects." : "Newsletters, blog, affiliates and leads."}
        </p>
      </div>
      <nav className="flex flex-wrap gap-1 border-b border-white/10 mb-8 -mx-8 px-8">
        {tabs.filter((t) => isAdmin || !t.adminOnly).map((t) => (
          <Link
            key={t.href}
            href={t.href}
            className="px-4 py-3 text-sm font-medium border-b-2 border-transparent hover:text-(--color-cyan) hover:border-(--color-cyan)/40 -mb-px transition"
          >
            {t.label}
          </Link>
        ))}
      </nav>
      {children}
    </div>
  );
}

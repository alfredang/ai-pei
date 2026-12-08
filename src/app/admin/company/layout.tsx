import Link from "next/link";
import { requireStaff } from "@/lib/admin-role";

// Company Settings: the Principal edits their own details and the board
// boards, their members and minutes (the first five tabs); every other tab is for Admins only.
const tabs = [
  { href: "/admin/company", label: "Principal" },
  { href: "/admin/company/academic-board", label: "Academic Board" },
  { href: "/admin/company/examination-board", label: "Examination Board" },
  { href: "/admin/company/boards", label: "Board Members" },
  { href: "/admin/company/minutes", label: "Board Minutes" },
  { href: "/admin/company/integrations", label: "Integrations" },
  { href: "/admin/company/email-templates", label: "Email Templates" },
  { href: "/admin/settings/company", label: "Company Details ↗" },
  { href: "/admin/settings/credentials", label: "Credentials ↗" },
];

export default async function CompanyLayout({ children }: { children: React.ReactNode }) {
  const session = await requireStaff(["admin", "principal"]);
  const shown = session.roles.includes("admin") ? tabs : tabs.slice(0, 5);
  return (
    <div>
      <div className="mb-8 print:hidden">
        <h1 className="text-3xl font-bold font-display">Company Settings</h1>
        <p className="text-sm text-(--color-muted) mt-1">
          The academy&apos;s Principal, connected services and the emails the system sends.
        </p>
      </div>
      <nav className="flex flex-wrap gap-1 border-b border-white/10 mb-8 -mx-8 px-8 print:hidden">
        {shown.map((t) => (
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

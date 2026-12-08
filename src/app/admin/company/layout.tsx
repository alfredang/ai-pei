import { requireStaff } from "@/lib/admin-role";

// Company Settings has no tab bar: its pages are sidebar items (src/app/admin/layout.tsx).
export default async function CompanyLayout({ children }: { children: React.ReactNode }) {
  await requireStaff(["admin", "principal"]);
  return <>{children}</>;
}

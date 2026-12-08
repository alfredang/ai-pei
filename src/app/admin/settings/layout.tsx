import { requireStaff } from "@/lib/admin-role";

// Settings has no tab bar: its pages are sidebar items (src/app/admin/layout.tsx).
export default async function SettingsLayout({ children }: { children: React.ReactNode }) {
  await requireStaff(["admin"]);
  return <>{children}</>;
}

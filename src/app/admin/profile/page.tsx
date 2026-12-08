import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/session";
import { MyProfile } from "@/components/portal/MyProfile";

export const dynamic = "force-dynamic";

export default async function AdminProfilePage({ searchParams }: { searchParams: Promise<{ saved?: string; err?: string }> }) {
  const sp = await searchParams;
  const user = await getCurrentUser();
  if (!user) redirect("/adminlogin?from=/admin/profile");
  return <MyProfile userId={user.id} roles={user.roles} activeRole={user.activeRole} back="/admin/profile" saved={sp.saved} err={sp.err} />;
}

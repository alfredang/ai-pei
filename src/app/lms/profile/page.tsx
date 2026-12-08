import { requirePortalUser } from "@/lib/lms";
import { MyProfile } from "@/components/portal/MyProfile";

export default async function ProfilePage({ searchParams }: { searchParams: Promise<{ saved?: string; err?: string }> }) {
  const sp = await searchParams;
  const user = await requirePortalUser("/lms/profile");
  return <MyProfile userId={user.id} roles={user.roles} activeRole={user.activeRole} back="/lms/profile" saved={sp.saved} err={sp.err} />;
}

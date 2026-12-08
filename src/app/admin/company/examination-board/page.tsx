import { requireStaff } from "@/lib/admin-role";
import { BoardView } from "@/components/admin/BoardView";

export const dynamic = "force-dynamic";

export default async function Page() {
  await requireStaff(["admin", "principal"]);
  return <BoardView board="examination" />;
}

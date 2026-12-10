import { NextResponse } from "next/server";
import { canSeeIdentity } from "@/lib/attendance-sheet";
import { renderContractPdf } from "@/lib/contract-pdf";
import { loadContract } from "@/lib/contracts";
import { getCurrentUser } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The contract as a PDF: for the Admin or Principal, and for the student once they have signed it. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const { id } = await params;
  const row = await loadContract(Number(id));
  if (!row) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const owner = row.contract.userId === user.id && row.contract.status === "signed";
  if (!owner && !canSeeIdentity(user.roles)) return NextResponse.json({ error: "Not found." }, { status: 404 });
  try {
    const pdf = await renderContractPdf(row.contract.id);
    return new NextResponse(new Uint8Array(pdf), {
      headers: {
        "content-type": "application/pdf",
        "content-disposition": `attachment; filename="${row.contract.contractNo}.pdf"`,
        "cache-control": "private, no-store",
      },
    });
  } catch (err) {
    console.error(`[contracts] PDF of ${row.contract.contractNo} failed:`, err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "The PDF could not be made. Use Print → Save as PDF on the contract page." }, { status: 500 });
  }
}

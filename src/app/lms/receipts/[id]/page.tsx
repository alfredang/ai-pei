import { BillingDocument } from "@/components/portal/BillingDocument";

export const metadata = { title: "Receipt" };

export default async function ReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  return <BillingDocument id={(await params).id} kind="receipt" />;
}

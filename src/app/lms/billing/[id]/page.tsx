import { BillingDocument } from "@/components/portal/BillingDocument";

export const metadata = { title: "Invoice" };

export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  return <BillingDocument id={(await params).id} kind="invoice" />;
}

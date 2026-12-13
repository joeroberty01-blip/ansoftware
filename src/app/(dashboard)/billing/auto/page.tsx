import { eatToday } from "@/lib/work-report-periods";
import { AutoInvoicingView } from "./_components/auto-invoicing-view";

export const metadata = { title: "Auto Invoicing" };

// Access: the Billing layout lets in Admins, Accountants and front desk only.
export default function AutoInvoicingPage() {
  return <AutoInvoicingView today={eatToday()} />;
}

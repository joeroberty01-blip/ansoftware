import { eatToday } from "@/lib/work-report-periods";
import { InsuranceView } from "./_components/insurance-view";

export const metadata = { title: "Afya Insurance" };

// Access: the layout lets in Admins, Accountants and front desk only (the billing team).
export default function InsurancePage() {
  return <InsuranceView today={eatToday()} />;
}

import { Card } from "../../components/ui/Card";
import { PageHeader } from "../../components/ui/PageHeader";

export function PaymentsPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Payments" sub="What you've been paid and what's still pending." />
      <Card className="border-dashed text-muted">
        Track A stub: list pending/paid payments, totals from <code>OWNER_EARNINGS</code>, and trace
        any payment back to its readings and pool price. Payout method is on the Profile page.
      </Card>
    </div>
  );
}

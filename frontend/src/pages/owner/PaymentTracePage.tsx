import { useParams } from "react-router-dom";
import { PaymentTrace } from "../../components/PaymentTrace";
import { ButtonLink } from "../../components/ui/Button";

// the payment trace as its own page (phones)
export function PaymentTracePage() {
  const { paymentId } = useParams();

  return (
    <div className="flex flex-col gap-4">
      <div>
        <ButtonLink to="/owner/payments" variant="quiet" icon="chevronLeft" className="-ml-3">
          Payments
        </ButtonLink>
      </div>
      <PaymentTrace paymentId={Number(paymentId)} />
    </div>
  );
}

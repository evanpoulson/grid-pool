import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ApiError, ownerApi, type EarningsTotals, type Payment } from "../../api/client";
import { PaymentTrace } from "../../components/PaymentTrace";
import { Banner } from "../../components/ui/Banner";
import { Button } from "../../components/ui/Button";
import { StatTile } from "../../components/ui/Card";
import { DataTable, type Column } from "../../components/ui/DataTable";
import { EmptyState, Skeleton } from "../../components/ui/EmptyState";
import { PageHeader } from "../../components/ui/PageHeader";
import { Pill } from "../../components/ui/Pill";
import { useAuth } from "../../context/AuthContext";
import { formatDate, formatInterval, formatMoney, PAYOUT_LABELS } from "../../lib/format";
import { paymentPill } from "../../lib/status";

export function PaymentsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [payments, setPayments] = useState<Payment[]>([]);
  const [totals, setTotals] = useState<EarningsTotals | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<number | null>(null);

  useEffect(() => {
    ownerApi
      .payments()
      .then((res) => {
        setPayments(res.payments);
        setTotals(res.totals);
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : "Could not load your payments"))
      .finally(() => setLoading(false));
  }, []);

  // phones open the trace as its own page, bigger screens show it next to the table
  const openTrace = (payment: Payment) => {
    if (window.matchMedia("(min-width: 768px)").matches) {
      setSelected(payment.payment_id === selected ? null : payment.payment_id);
    } else {
      navigate(`/owner/payments/${payment.payment_id}`);
    }
  };

  const failed = payments.filter((p) => p.status === "failed");
  const pendingCount = payments.filter((p) => p.status === "pending").length;

  const columns: Column<Payment>[] = [
    {
      key: "settled",
      header: "Settled",
      mobile: "meta",
      render: (p) => <span className="whitespace-nowrap">{formatDate(p.settled_on)}</span>,
    },
    {
      key: "interval",
      header: "Interval",
      mobile: "title",
      render: (p) => `#${p.interval_id}`,
      sub: (p) => `${formatInterval(p.start_time, p.end_time)} · ${p.portfolio_name}`,
    },
    { key: "amount", header: "Amount", align: "right", mobile: "value", render: (p) => formatMoney(p.amount) },
    {
      key: "status",
      header: "Status",
      mobile: "status",
      render: (p) => {
        const pill = paymentPill(p.status);
        return <Pill tone={pill.tone}>{pill.label}</Pill>;
      },
    },
    {
      key: "paid",
      header: "Paid on",
      mobile: "hide",
      render: (p) =>
        p.paid_on ? <span className="whitespace-nowrap">{formatDate(p.paid_on)}</span> : <span className="text-muted">-</span>,
    },
    {
      key: "trace",
      header: "",
      mobile: "hide",
      render: (p) => (
        <Button
          variant="quiet"
          onClick={(e) => {
            e.stopPropagation();
            openTrace(p);
          }}
        >
          Trace
        </Button>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Payments" sub="What GridPool has paid you, and how each payment was worked out." />

      {failed.length > 0 && (
        <Banner tone="err">
          {failed.length === 1
            ? `One payment failed (${formatDate(failed[0].settled_on)}).`
            : `${failed.length} payments failed.`}{" "}
          Check your payout method. An operator will retry it.
        </Banner>
      )}
      {error && <Banner tone="err">{error}</Banner>}

      <div className="grid gap-3 sm:grid-cols-3">
        <StatTile label="Total paid" value={formatMoney(totals?.paid ?? 0)} loading={loading} sub="All time" />
        <StatTile
          label="Pending"
          value={formatMoney(totals?.pending ?? 0)}
          loading={loading}
          sub={`${pendingCount} ${pendingCount === 1 ? "payment" : "payments"} waiting`}
        />
        <StatTile
          label="Payout method"
          value={user?.payout_method ? PAYOUT_LABELS[user.payout_method] : "-"}
          sub={
            <Link to="/profile" className="-my-3 inline-flex min-h-11 items-center font-medium text-link hover:underline">
              Change
            </Link>
          }
        />
      </div>

      {loading ? (
        <Skeleton className="h-64 rounded-card" />
      ) : (
        <div className={`grid items-start gap-4 ${selected ? "xl:grid-cols-[minmax(0,1fr)_420px]" : ""}`}>
          <DataTable
            caption="Your payments"
            columns={selected ? columns.filter((c) => c.key !== "paid") : columns}
            rows={payments}
            rowKey={(p) => String(p.payment_id)}
            onRowClick={openTrace}
            isSelected={(p) => p.payment_id === selected}
            empty={
              <EmptyState
                icon="payments"
                title="No payments yet"
                text="After an interval your devices helped with is settled, your share shows up here."
              />
            }
          />
          {selected && (
            <div className="hidden md:block">
              <div className="mb-3 flex justify-end">
                <Button variant="quiet" icon="x" onClick={() => setSelected(null)}>
                  Close
                </Button>
              </div>
              <PaymentTrace paymentId={selected} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

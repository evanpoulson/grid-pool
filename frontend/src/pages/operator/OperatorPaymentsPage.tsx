import { useEffect, useState } from "react";
import {
  ApiError,
  operatorApi,
  type OperatorPaymentRow,
  type OperatorPaymentsSummary,
} from "../../api/client";
import { Banner } from "../../components/ui/Banner";
import { Button } from "../../components/ui/Button";
import { StatTile } from "../../components/ui/Card";
import { DataTable, type Column } from "../../components/ui/DataTable";
import { EmptyState, Skeleton } from "../../components/ui/EmptyState";
import { PageHeader } from "../../components/ui/PageHeader";
import { Pill } from "../../components/ui/Pill";
import { Segmented } from "../../components/ui/Segmented";
import { ConfirmSheet } from "../../components/ui/Sheet";
import { useAuth } from "../../context/AuthContext";
import {
  formatDate,
  formatInterval,
  formatMoney,
  PAYOUT_LABELS,
} from "../../lib/format";
import { paymentPill } from "../../lib/status";

type StatusFilter = "pending" | "paid" | "failed" | "all";

export function OperatorPaymentsPage() {
  const { user } = useAuth();
  const canPay = user?.access_level === "full";

  const [filter, setFilter] = useState<StatusFilter>("pending");
  const [summary, setSummary] = useState<OperatorPaymentsSummary | null>(null);
  const [payments, setPayments] = useState<OperatorPaymentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const [confirmPayAll, setConfirmPayAll] = useState(false);
  const [payingAll, setPayingAll] = useState(false);
  const [payingId, setPayingId] = useState<number | null>(null);

  const loadPayments = async (nextFilter: StatusFilter = filter) => {
    try {
      const res = await operatorApi.payments(nextFilter === "all" ? undefined : nextFilter);
      setSummary(res.summary);
      setPayments(res.payments);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load payments");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadPayments(filter);
  }, [filter]);

  const handlePayAll = async () => {
    setError(null);
    setPayingAll(true);
    try {
      const res = await operatorApi.payPending();
      setConfirmPayAll(false);
      setMessage(
        `Marked ${res.paid_count} pending ${res.paid_count === 1 ? "payment" : "payments"} paid (${formatMoney(res.total_paid)}).`
      );
      await loadPayments(filter);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not process payouts");
      setConfirmPayAll(false);
    } finally {
      setPayingAll(false);
    }
  };

  const handlePayOne = async (row: OperatorPaymentRow) => {
    setError(null);
    setPayingId(row.payment_id);
    try {
      await operatorApi.payPending(row.payment_id);
      setMessage(`Marked ${row.owner_name}'s payment (${formatMoney(row.amount)}) as paid.`);
      await loadPayments(filter);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not mark payment paid");
    } finally {
      setPayingId(null);
    }
  };

  const columns: Column<OperatorPaymentRow>[] = [
    {
      key: "owner",
      header: "Owner",
      mobile: "title",
      render: (r) => r.owner_name,
      sub: (r) => PAYOUT_LABELS[r.payout_method],
    },
    {
      key: "interval",
      header: "Interval",
      mobile: "meta",
      render: (r) => `#${r.interval_id} · ${formatInterval(r.start_time, r.end_time)}`,
    },
    {
      key: "portfolio",
      header: "Portfolio",
      mobile: "meta",
      wideOnly: true,
      render: (r) => r.portfolio_name,
    },
    {
      key: "amount",
      header: "Amount",
      mobile: "value",
      align: "right",
      render: (r) => formatMoney(r.amount),
    },
    {
      key: "status",
      header: "Status",
      mobile: "status",
      render: (r) => {
        const pill = paymentPill(r.status);
        return <Pill tone={pill.tone}>{pill.label}</Pill>;
      },
    },
    {
      key: "paid_on",
      header: "Paid on",
      mobile: "hide",
      wideOnly: true,
      render: (r) => (r.paid_on ? formatDate(r.paid_on) : "-"),
    },
    {
      key: "action",
      header: "",
      mobile: "action",
      render: (r) =>
        canPay && (r.status === "pending" || r.status === "failed") ? (
          <Button
            variant="secondary"
            full={false}
            loading={payingId === r.payment_id}
            onClick={() => handlePayOne(r)}
          >
            {r.status === "failed" ? "Retry" : "Mark paid"}
          </Button>
        ) : null,
    },
  ];

  const pendingTotal = summary?.pending_total ?? 0;
  const pendingCount = summary?.pending_count ?? 0;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Payouts"
        sub="Settle owner earnings created after each cleared dispatch interval."
        actions={
          canPay && pendingCount > 0 ? (
            <Button onClick={() => setConfirmPayAll(true)}>
              Pay all pending · {formatMoney(pendingTotal)}
            </Button>
          ) : undefined
        }
      />

      {!canPay && (
        <Banner tone="neutral">
          View-only access. Ask a full-access operator to pay out owners.
        </Banner>
      )}
      {message && <Banner tone="ok">{message}</Banner>}
      {error && <Banner tone="err">{error}</Banner>}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 md:gap-4">
        <StatTile
          loading={loading}
          label="Pending"
          value={summary ? formatMoney(summary.pending_total) : "-"}
          sub={
            summary
              ? `${summary.pending_count} ${summary.pending_count === 1 ? "payment" : "payments"}`
              : undefined
          }
        />
        <StatTile
          loading={loading}
          label="Paid this month"
          value={summary ? formatMoney(summary.paid_this_month_total) : "-"}
          sub={
            summary
              ? `${summary.paid_this_month_count} ${summary.paid_this_month_count === 1 ? "payment" : "payments"}`
              : undefined
          }
        />
        <StatTile
          loading={loading}
          label="Failed"
          value={summary ? summary.failed_count : "-"}
          sub={summary ? formatMoney(summary.failed_total) : undefined}
        />
      </div>

      <Segmented<StatusFilter>
        label="Filter payments by status"
        value={filter}
        onChange={setFilter}
        options={[
          { value: "pending", label: `Pending (${summary?.pending_count ?? 0})` },
          { value: "paid", label: `Paid (${summary?.paid_count ?? 0})` },
          { value: "failed", label: `Failed (${summary?.failed_count ?? 0})` },
          { value: "all", label: `All (${summary?.all_count ?? 0})` },
        ]}
      />

      {loading ? (
        <Skeleton className="h-64 rounded-card" />
      ) : (
        <DataTable
          caption="Owner payments"
          columns={columns}
          rows={payments}
          rowKey={(r) => String(r.payment_id)}
          empty={
            <EmptyState
              icon="payments"
              title={filter === "pending" ? "No pending payouts" : "No matching payments"}
              text={
                filter === "pending"
                  ? "All settled intervals have been paid out."
                  : "Try switching the status filter above."
              }
            />
          }
        />
      )}

      <p className="text-[13px] leading-[18px] text-muted">
        Paying out marks pending payments as paid with today's date in GridPool. Actual bank
        transfers are handled outside GridPool using each owner's chosen payout method.
      </p>

      <ConfirmSheet
        open={confirmPayAll}
        title="Pay all pending owner payouts?"
        message={
          <>
            This will mark {pendingCount} pending {pendingCount === 1 ? "payment" : "payments"}{" "}
            totaling <span className="tabular font-semibold text-text">{formatMoney(pendingTotal)}</span>{" "}
            as paid today.
          </>
        }
        confirmLabel={`Pay ${formatMoney(pendingTotal)}`}
        busy={payingAll}
        onConfirm={handlePayAll}
        onClose={() => setConfirmPayAll(false)}
      />
    </div>
  );
}

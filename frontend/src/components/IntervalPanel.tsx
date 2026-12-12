import { useState, type FormEvent } from "react";
import {
  ApiError,
  operatorApi,
  type IntervalDetail,
  type IntervalOffer,
  type IntervalStatus,
  type PortfolioSummary,
} from "../api/client";
import { Banner } from "./ui/Banner";
import { Button, ButtonLink } from "./ui/Button";
import { Card, CardHeader } from "./ui/Card";
import { EmptyState } from "./ui/EmptyState";
import { SelectField, TextField } from "./ui/Field";
import { Pill } from "./ui/Pill";
import { ConfirmSheet } from "./ui/Sheet";
import {
  formatInterval,
  formatKw,
  formatKwh,
  formatMoney,
  formatPrice,
} from "../lib/format";
import { commandPill, intervalPill } from "../lib/status";

const STEPS: { key: IntervalStatus; label: string }[] = [
  { key: "upcoming", label: "Upcoming" },
  { key: "active", label: "Active" },
  { key: "cleared", label: "Cleared" },
  { key: "settled", label: "Settled" },
];

interface IntervalPanelProps {
  detail: IntervalDetail;
  portfolios: PortfolioSummary[];
  canEdit: boolean;
  onUpdated: (next: IntervalDetail, message: string) => void;
}

export function IntervalPanel({
  detail,
  portfolios,
  canEdit,
  onUpdated,
}: IntervalPanelProps) {
  const { interval, offers, dispatches, settlement_preview, settlements } = detail;
  const currentStepIndex = STEPS.findIndex((s) => s.key === interval.status);

  const offeredIds = new Set(offers.map((o) => o.portfolio_id));
  const unofferedPortfolios = portfolios.filter((p) => !offeredIds.has(p.portfolio_id));

  const [offerPortfolioId, setOfferPortfolioId] = useState<string>("");
  const [offerPrice, setOfferPrice] = useState("120.00");
  const [editingOfferId, setEditingOfferId] = useState<number | null>(null);
  const [editPriceValue, setEditPriceValue] = useState("");
  const [poolPriceInput, setPoolPriceInput] = useState(
    interval.pool_price !== null ? String(interval.pool_price) : ""
  );
  const [confirmSettle, setConfirmSettle] = useState(false);

  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [lastIntervalId, setLastIntervalId] = useState(interval.interval_id);
  if (interval.interval_id !== lastIntervalId) {
    setLastIntervalId(interval.interval_id);
    setPoolPriceInput(interval.pool_price !== null ? String(interval.pool_price) : "");
    setEditingOfferId(null);
    setOfferPortfolioId("");
    setError(null);
  }

  const chosenPortfolioId =
    offerPortfolioId || (unofferedPortfolios[0] ? String(unofferedPortfolios[0].portfolio_id) : "");

  const missingReadingsCount = dispatches.filter((d) => d.energy_kwh === null).length;

  const handlePrepareOffer = async (e: FormEvent) => {
    e.preventDefault();
    if (!chosenPortfolioId) return;
    const price = Number(offerPrice);
    if (Number.isNaN(price) || price < 0) {
      setError("Enter a valid non-negative offer price.");
      return;
    }
    setError(null);
    setBusyAction("offer");
    try {
      const next = await operatorApi.submitOffer(interval.interval_id, Number(chosenPortfolioId), price);
      setOfferPortfolioId("");
      onUpdated(next, "Offer submitted via prepare_offer.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not submit offer");
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveOfferPrice = async (offer: IntervalOffer) => {
    const price = Number(editPriceValue);
    if (Number.isNaN(price) || price < 0) {
      setError("Enter a valid non-negative offer price.");
      return;
    }
    setError(null);
    setBusyAction(`edit-${offer.portfolio_id}`);
    try {
      const next = await operatorApi.updateOfferPrice(interval.interval_id, offer.portfolio_id, price);
      setEditingOfferId(null);
      onUpdated(next, `Updated ${offer.portfolio_name} offer price to ${formatPrice(price)}.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not update offer price");
    } finally {
      setBusyAction(null);
    }
  };

  const handleDispatch = async (offer: IntervalOffer) => {
    setError(null);
    setBusyAction(`dispatch-${offer.portfolio_id}`);
    try {
      const next = await operatorApi.dispatchPortfolio(interval.interval_id, offer.portfolio_id);
      onUpdated(next, `Dispatched ${offer.portfolio_name} via dispatch_portfolio.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not dispatch portfolio");
    } finally {
      setBusyAction(null);
    }
  };

  const handleSimulateReadings = async () => {
    setError(null);
    setBusyAction("simulate");
    try {
      const next = await operatorApi.simulateReadings(interval.interval_id);
      const count = next.simulated_count ?? 0;
      onUpdated(
        next,
        `Simulated ${count} hour-ending device ${count === 1 ? "reading" : "readings"}.`
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not simulate readings");
    } finally {
      setBusyAction(null);
    }
  };

  const handleClear = async (e: FormEvent) => {
    e.preventDefault();
    const price = Number(poolPriceInput);
    if (poolPriceInput.trim() === "" || Number.isNaN(price) || price < 0) {
      setError("Enter a valid non-negative pool price in $/MWh.");
      return;
    }
    setError(null);
    setBusyAction("clear");
    try {
      const next = await operatorApi.clearInterval(interval.interval_id, price);
      onUpdated(next, `Recorded pool price ${formatPrice(price)} and marked interval cleared.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not clear interval");
    } finally {
      setBusyAction(null);
    }
  };

  const handleSettle = async () => {
    setError(null);
    setBusyAction("settle");
    try {
      const next = await operatorApi.settleInterval(interval.interval_id);
      setConfirmSettle(false);
      onUpdated(next, `Settled interval #${interval.interval_id} via settle_interval.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not settle interval");
      setConfirmSettle(false);
    } finally {
      setBusyAction(null);
    }
  };

  const statusBadge = intervalPill(interval.status);
  const previewTotal = settlement_preview.reduce((sum, r) => sum + r.amount, 0);

  return (
    <div className="flex flex-col gap-4">
      {error && <Banner tone="err">{error}</Banner>}

      <Card>
        <CardHeader
          title={`Interval #${interval.interval_id}`}
          sub={formatInterval(interval.start_time, interval.end_time)}
          action={<Pill tone={statusBadge.tone}>{statusBadge.label}</Pill>}
        />

        {/* Status stepper: vertical on phones, horizontal on sm+ */}
        <ol className="grid grid-cols-1 gap-2 sm:grid-cols-4" aria-label="Interval status progress">
          {STEPS.map((step, index) => {
            const isCurrent = index === currentStepIndex;
            const isDone = index < currentStepIndex;
            return (
              <li
                key={step.key}
                className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-sm ${
                  isCurrent
                    ? "border-accent bg-accent-soft font-semibold text-link"
                    : isDone
                    ? "border-border bg-field text-text"
                    : "border-border bg-surface text-muted"
                }`}
              >
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                    isCurrent
                      ? "bg-accent text-on-accent"
                      : isDone
                      ? "bg-ok-bg text-ok-text"
                      : "bg-field text-muted"
                  }`}
                >
                  {index + 1}
                </span>
                <span>{step.label}</span>
              </li>
            );
          })}
        </ol>

        {interval.pool_price !== null && (
          <p className="text-sm text-muted">
            Cleared pool price:{" "}
            <span className="tabular font-semibold text-text">
              {formatPrice(interval.pool_price)}
            </span>
          </p>
        )}
      </Card>

      {/* Offers & Dispatch */}
      <Card>
        <CardHeader
          title={`Offers (${offers.length})`}
          sub="Offered capacity comes from PORTFOLIO_CAPACITY via prepare_offer"
        />

        {offers.length === 0 ? (
          <EmptyState
            icon="portfolios"
            title="No offers yet"
            text={
              interval.status === "upcoming"
                ? "Prepare an offer for a portfolio with online devices below."
                : "No portfolios offered into this interval."
            }
          />
        ) : (
          <ul className="divide-y divide-border">
            {offers.map((offer) => {
              const isEditing = editingOfferId === offer.portfolio_id;
              const isDispatched = offer.dispatched_count > 0;
              return (
                <li
                  key={offer.portfolio_id}
                  className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-medium">{offer.portfolio_name}</p>
                      <p className="tabular text-[13px] text-muted">
                        Offered {formatKw(offer.offered_kw)} at {formatPrice(offer.offer_price)}
                      </p>
                    </div>
                    <Pill tone={isDispatched ? "info" : "neutral"}>
                      {isDispatched
                        ? `Dispatched (${offer.dispatched_count})`
                        : "Not dispatched"}
                    </Pill>
                  </div>

                  {canEdit && isEditing ? (
                    <div className="flex flex-wrap items-end gap-2">
                      <div className="w-36">
                        <TextField
                          label="Offer price ($/MWh)"
                          type="number"
                          inputMode="decimal"
                          step="0.01"
                          min={0}
                          value={editPriceValue}
                          onChange={(e) => setEditPriceValue(e.target.value)}
                        />
                      </div>
                      <Button
                        loading={busyAction === `edit-${offer.portfolio_id}`}
                        onClick={() => handleSaveOfferPrice(offer)}
                      >
                        Save
                      </Button>
                      <Button variant="secondary" onClick={() => setEditingOfferId(null)}>
                        Cancel
                      </Button>
                    </div>
                  ) : (
                    canEdit &&
                    (interval.status === "upcoming" || interval.status === "active") && (
                      <div className="flex flex-wrap gap-2">
                        {interval.status === "upcoming" && (
                          <Button
                            variant="secondary"
                            onClick={() => {
                              setEditingOfferId(offer.portfolio_id);
                              setEditPriceValue(String(offer.offer_price));
                            }}
                          >
                            Edit price
                          </Button>
                        )}
                        {!isDispatched && (
                          <Button
                            loading={busyAction === `dispatch-${offer.portfolio_id}`}
                            onClick={() => handleDispatch(offer)}
                          >
                            Dispatch portfolio
                          </Button>
                        )}
                      </div>
                    )
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {canEdit && interval.status === "upcoming" && unofferedPortfolios.length > 0 && (
          <form
            onSubmit={handlePrepareOffer}
            className="grid gap-3 border-t border-border pt-4 sm:grid-cols-[1fr_140px_auto] sm:items-end"
          >
            <SelectField
              label="Portfolio"
              value={chosenPortfolioId}
              onChange={(e) => setOfferPortfolioId(e.target.value)}
            >
              {unofferedPortfolios.map((p) => (
                <option key={p.portfolio_id} value={p.portfolio_id}>
                  {p.portfolio_name} ({formatKw(p.total_capacity_kw)})
                </option>
              ))}
            </SelectField>
            <TextField
              label="Offer $/MWh"
              type="number"
              inputMode="decimal"
              step="0.01"
              min={0}
              required
              value={offerPrice}
              onChange={(e) => setOfferPrice(e.target.value)}
            />
            <Button type="submit" loading={busyAction === "offer"}>
              Prepare offer
            </Button>
          </form>
        )}
      </Card>

      {/* Dispatched devices & telemetry simulator */}
      {dispatches.length > 0 && (
        <Card>
          <CardHeader
            title={`Dispatched devices (${dispatches.length})`}
            sub={
              missingReadingsCount > 0
                ? `${missingReadingsCount} waiting for end-of-hour telemetry`
                : "All dispatched devices have reported readings"
            }
            action={
              canEdit && interval.status === "active" && missingReadingsCount > 0 ? (
                <Button
                  variant="secondary"
                  icon="dispatches"
                  loading={busyAction === "simulate"}
                  onClick={handleSimulateReadings}
                >
                  Simulate readings
                </Button>
              ) : undefined
            }
          />

          <ul className="divide-y divide-border">
            {dispatches.map((d) => {
              const cmd = commandPill(d.command);
              return (
                <li
                  key={d.serial_number}
                  className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0 text-sm"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">
                        {d.manufacturer} {d.model}
                      </span>
                      <Pill tone={cmd.tone}>{cmd.label}</Pill>
                    </div>
                    <p className="text-[13px] text-muted">
                      {d.owner_name} · {d.portfolio_name ?? "—"} ·{" "}
                      <span className="font-mono">{d.serial_number}</span>
                    </p>
                  </div>
                  <div className="tabular shrink-0 text-right">
                    <p className="font-medium">
                      {d.energy_kwh !== null ? formatKwh(d.energy_kwh) : "Waiting"}
                    </p>
                    <p className="text-[13px] text-muted">Target {formatKw(d.target_kw)}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      {/* Clear interval (pool price) */}
      {canEdit && (interval.status === "active" || interval.status === "cleared") && (
        <Card>
          <CardHeader
            title={interval.status === "active" ? "Record pool price" : "Update pool price"}
            sub="Enter the AESO clearing price ($/MWh) to mark this interval cleared"
          />
          {interval.status === "active" && missingReadingsCount > 0 && (
            <Banner tone="warn">
              {missingReadingsCount} dispatched{" "}
              {missingReadingsCount === 1 ? "device has" : "devices have"} no reading yet. Simulate
              readings first so settlement calculates owner payouts.
            </Banner>
          )}
          <form onSubmit={handleClear} className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1">
              <TextField
                label="Pool price ($/MWh)"
                type="number"
                inputMode="decimal"
                step="0.01"
                min={0}
                placeholder="148.20"
                required
                value={poolPriceInput}
                onChange={(e) => setPoolPriceInput(e.target.value)}
              />
            </div>
            <Button type="submit" variant="secondary" loading={busyAction === "clear"}>
              {interval.status === "active" ? "Save & clear interval" : "Update price"}
            </Button>
          </form>
        </Card>
      )}

      {/* Settle interval */}
      {interval.status === "cleared" && (
        <Card>
          <CardHeader
            title="Ready to settle"
            sub="Running settle_interval writes permanent SETTLEMENT and PAYMENT rows"
          />
          {settlement_preview.length === 0 ? (
            <Banner tone="info">
              No positive delivered energy was recorded for this interval. Settling will create
              $0.00 settlement records with no owner payments.
            </Banner>
          ) : (
            <ul className="divide-y divide-border text-sm">
              {settlement_preview.map((row) => (
                <li
                  key={`${row.portfolio_id}-${row.owner_id}`}
                  className="flex items-center justify-between gap-2 py-2 first:pt-0 last:pb-0"
                >
                  <div>
                    <p className="font-medium">{row.owner_name}</p>
                    <p className="text-[13px] text-muted">
                      {row.portfolio_name} · <span className="tabular">{formatKwh(row.energy_kwh)}</span>
                    </p>
                  </div>
                  <span className="tabular font-semibold">{formatMoney(row.amount)}</span>
                </li>
              ))}
            </ul>
          )}

          {canEdit && (
            <Button onClick={() => setConfirmSettle(true)} full>
              Settle interval
            </Button>
          )}
        </Card>
      )}

      {/* Settled summary */}
      {interval.status === "settled" && (
        <Card>
          <CardHeader
            title="Settlement results"
            sub="Stored financial records for this interval"
            action={
              <ButtonLink variant="quiet" to="/operator/payments">
                View payouts
              </ButtonLink>
            }
          />
          {settlements.length === 0 ? (
            <p className="text-sm text-muted">No settlements recorded for this interval.</p>
          ) : (
            <ul className="divide-y divide-border text-sm">
              {settlements.map((s) => (
                <li key={s.settlement_id} className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                  <div>
                    <p className="font-medium">{s.portfolio_name}</p>
                    <p className="text-[13px] text-muted">
                      {s.payment_count} owner {s.payment_count === 1 ? "payment" : "payments"} ·
                      GridPool fee {formatMoney(s.gridpool_fee)}
                    </p>
                  </div>
                  <div className="tabular text-right">
                    <p className="font-semibold">{formatMoney(s.total_revenue)}</p>
                    <p className="text-[13px] text-muted">
                      Owners {formatMoney(s.paid_to_owners)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      <ConfirmSheet
        open={confirmSettle}
        title={`Settle interval #${interval.interval_id}?`}
        message={
          settlement_preview.length === 0 ? (
            "This will mark the interval settled with $0.00 revenue and 0 payments."
          ) : (
            <div className="flex flex-col gap-3">
              <p>
                This will create {settlement_preview.length} pending owner{" "}
                {settlement_preview.length === 1 ? "payment" : "payments"} totaling{" "}
                <span className="tabular font-semibold text-text">{formatMoney(previewTotal)}</span>:
              </p>
              <ul className="divide-y divide-border rounded-xl border border-border px-3 text-sm text-text">
                {settlement_preview.map((row) => (
                  <li
                    key={`${row.portfolio_id}-${row.owner_id}`}
                    className="flex justify-between gap-2 py-2"
                  >
                    <span>
                      {row.owner_name} ({row.portfolio_name})
                    </span>
                    <span className="tabular font-medium">{formatMoney(row.amount)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )
        }
        confirmLabel="Confirm & settle"
        busy={busyAction === "settle"}
        onConfirm={handleSettle}
        onClose={() => setConfirmSettle(false)}
      />
    </div>
  );
}

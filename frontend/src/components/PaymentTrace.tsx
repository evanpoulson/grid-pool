import { useEffect, useState } from "react";
import { ApiError, ownerApi, type PaymentTrace as Trace } from "../api/client";
import { formatDate, formatInterval, formatMoney, formatPrice } from "../lib/format";
import { paymentPill } from "../lib/status";
import { Banner } from "./ui/Banner";
import { Card, CardHeader } from "./ui/Card";
import { Skeleton } from "./ui/EmptyState";
import { Pill } from "./ui/Pill";

// shows how settle_interval got to this amount: kWh / 1000 x pool price x your share
export function PaymentTrace({ paymentId }: { paymentId: number }) {
  const [trace, setTrace] = useState<Trace | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setTrace(null);
    setError(null);
    ownerApi
      .paymentTrace(paymentId)
      .then(setTrace)
      .catch((err) => setError(err instanceof ApiError ? err.message : "Could not load this payment"));
  }, [paymentId]);

  if (error) return <Banner tone="err">{error}</Banner>;
  if (!trace) return <Skeleton className="h-72 rounded-card" />;

  const pill = paymentPill(trace.status);
  const totalKwh = trace.devices.reduce((sum, d) => sum + d.energy_kwh, 0);
  const shares = new Set(trace.devices.map((d) => d.revenue_share_pct));
  const unrounded = trace.devices.reduce((sum, d) => sum + d.amount, 0);
  const oneShare = shares.size === 1 ? trace.devices[0].revenue_share_pct : null;

  return (
    <Card>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[13px] leading-[18px] text-muted">
            Interval #{trace.interval_id} · {formatInterval(trace.start_time, trace.end_time)}
          </p>
          <p className="tabular mt-1 text-[34px] font-bold leading-10 tracking-[-0.02em]">
            {formatMoney(trace.amount)}
          </p>
        </div>
        <Pill tone={pill.tone}>{pill.label}</Pill>
      </div>
      <p className="-mt-2 text-[13px] leading-[18px] text-muted">
        {trace.portfolio_name} · settled {formatDate(trace.settled_on)}
        {trace.paid_on ? ` · paid ${formatDate(trace.paid_on)}` : ""}
      </p>

      <CardHeader title="How it was worked out" />
      {oneShare !== null ? (
        <ol className="tabular flex flex-col gap-1.5">
          <li className="flex justify-between gap-4">
            <span className="text-muted">Delivered</span>
            <span>{totalKwh.toFixed(2)} kWh</span>
          </li>
          <li className="flex justify-between gap-4">
            <span className="text-muted">÷ 1000 (kWh to MWh)</span>
            <span>{(totalKwh / 1000).toFixed(5)} MWh</span>
          </li>
          <li className="flex justify-between gap-4">
            <span className="text-muted">× pool price</span>
            <span>{formatPrice(trace.pool_price)}</span>
          </li>
          <li className="flex justify-between gap-4">
            <span className="text-muted">× your share</span>
            <span>{oneShare}%</span>
          </li>
          <li className="flex justify-between gap-4 border-t border-border pt-2 font-semibold">
            <span>= your payment</span>
            <span>{formatMoney(trace.amount)}</span>
          </li>
        </ol>
      ) : (
        <p className="text-muted">
          Your devices had different shares in this portfolio, so each one is worked out separately below
          (kWh ÷ 1000 × {formatPrice(trace.pool_price)} × share).
        </p>
      )}

      {/* phones: one stacked row per device instead of a 4-column table */}
      <ul className="tabular flex flex-col sm:hidden">
        {trace.devices.map((d) => (
          <li key={d.serial_number} className="flex flex-col gap-0.5 border-t border-border py-2.5">
            <span className="font-medium">
              {d.manufacturer} {d.model}
            </span>
            <span className="break-all font-mono text-[13px] text-muted">{d.serial_number}</span>
            <span className="flex justify-between gap-3">
              <span className="text-muted">
                {d.energy_kwh.toFixed(2)} kWh × {d.revenue_share_pct}%
              </span>
              <span>${d.amount.toFixed(4)}</span>
            </span>
          </li>
        ))}
      </ul>

      <div className="hidden overflow-x-auto sm:block">
        <table className="w-full text-left">
          <thead>
            <tr className="text-[13px] leading-[18px] text-muted">
              <th className="pb-2 pr-4 font-normal">Device</th>
              <th className="pb-2 pr-4 text-right font-normal">Delivered</th>
              <th className="pb-2 pr-4 text-right font-normal">Share</th>
              <th className="pb-2 text-right font-normal">Amount</th>
            </tr>
          </thead>
          <tbody className="tabular">
            {trace.devices.map((d) => (
              <tr key={d.serial_number} className="border-t border-border">
                <td className="py-2.5 pr-4">
                  <div className="font-medium">
                    {d.manufacturer} {d.model}
                  </div>
                  <div className="font-mono text-[13px] text-muted">{d.serial_number}</div>
                </td>
                <td className="whitespace-nowrap py-2.5 pr-4 text-right">{d.energy_kwh.toFixed(2)} kWh</td>
                <td className="py-2.5 pr-4 text-right">{d.revenue_share_pct}%</td>
                <td className="py-2.5 text-right">${d.amount.toFixed(4)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-[13px] leading-[18px] text-muted">
        The device amounts add up to ${unrounded.toFixed(4)}, which is rounded to the cent to make{" "}
        {formatMoney(trace.amount)}.
      </p>
    </Card>
  );
}

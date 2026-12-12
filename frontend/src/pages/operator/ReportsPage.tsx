import { useEffect, useState } from "react";
import {
  ApiError,
  operatorApi,
  type CapacityReport,
  type DeviceType,
  type DispatchHistoryRow,
  type RevenueReport,
} from "../../api/client";
import { BarChart, type Bar } from "../../components/BarChart";
import { Banner } from "../../components/ui/Banner";
import { Button } from "../../components/ui/Button";
import { Card, CardHeader, StatTile } from "../../components/ui/Card";
import { DataTable, type Column } from "../../components/ui/DataTable";
import { EmptyState, Skeleton } from "../../components/ui/EmptyState";
import { PageHeader } from "../../components/ui/PageHeader";
import { Pill } from "../../components/ui/Pill";
import { Segmented } from "../../components/ui/Segmented";
import {
  DEVICE_TYPE_LABELS,
  formatDate,
  formatInterval,
  formatKw,
  formatKwh,
  formatMoney,
  formatPrice,
} from "../../lib/format";
import { intervalPill } from "../../lib/status";

type RangeOption = "7" | "30" | "all";

const TYPE_COLORS: Record<DeviceType, string> = {
  battery: "var(--color-accent)",
  solar_array: "var(--color-warn-dot)",
  ev_charger: "var(--color-info-dot)",
};

function shortDayLabel(isoDay: string) {
  const [y, m, d] = isoDay.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function downloadRevenueCsv(rows: RevenueReport["settlements"]) {
  const header = [
    "Settlement_ID",
    "Interval_ID",
    "Start_time",
    "End_time",
    "Portfolio",
    "Total_revenue_CAD",
    "Paid_to_owners_CAD",
    "GridPool_fee_CAD",
  ];
  const escape = (val: string | number) => {
    const str = String(val);
    return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };
  const lines = [
    header.join(","),
    ...rows.map((r) =>
      [
        r.settlement_id,
        r.interval_id,
        r.start_time,
        r.end_time,
        r.portfolio_name,
        r.total_revenue.toFixed(2),
        r.paid_to_owners.toFixed(2),
        r.gridpool_fee.toFixed(2),
      ]
        .map(escape)
        .join(",")
    ),
  ];
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `gridpool-revenue-report.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

export function ReportsPage() {
  const [range, setRange] = useState<RangeOption>("all");
  const [capacity, setCapacity] = useState<CapacityReport | null>(null);
  const [revenue, setRevenue] = useState<RevenueReport | null>(null);
  const [dispatchRows, setDispatchRows] = useState<DispatchHistoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const days = range === "all" ? undefined : Number(range);
    setLoading(true);
    setError(null);
    Promise.all([
      operatorApi.capacityReport(),
      operatorApi.revenueReport(days),
      operatorApi.dispatchHistoryReport(days),
    ])
      .then(([cap, rev, disp]) => {
        if (!active) return;
        setCapacity(cap);
        setRevenue(rev);
        setDispatchRows(disp);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof ApiError ? err.message : "Could not load reports");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [range]);

  const bars: Bar[] = (revenue?.daily_delivered ?? []).map((d) => ({
    key: d.day,
    label: shortDayLabel(d.day),
    value: d.delivered_kwh,
    title: `${formatDate(d.day)}: ${formatKwh(d.delivered_kwh)}`,
  }));

  const typeSegments = (capacity?.by_device_type ?? []).filter((t) => t.capacity_kw > 0);
  const totalTypeKw = typeSegments.reduce((sum, t) => sum + t.capacity_kw, 0);

  const feePct =
    revenue && revenue.totals.total_revenue > 0
      ? Math.round((revenue.totals.gridpool_fee / revenue.totals.total_revenue) * 100)
      : 0;

  const revenueColumns: Column<RevenueReport["settlements"][number]>[] = [
    {
      key: "interval",
      header: "Interval",
      mobile: "title",
      render: (r) => `#${r.interval_id}`,
      sub: (r) => formatInterval(r.start_time, r.end_time),
    },
    {
      key: "portfolio",
      header: "Portfolio",
      mobile: "meta",
      render: (r) => r.portfolio_name,
    },
    {
      key: "total",
      header: "Total revenue",
      mobile: "value",
      align: "right",
      render: (r) => formatMoney(r.total_revenue),
    },
    {
      key: "owners",
      header: "Paid to owners",
      mobile: "meta",
      align: "right",
      render: (r) => formatMoney(r.paid_to_owners),
    },
    {
      key: "fee",
      header: "GridPool fee",
      mobile: "meta",
      align: "right",
      render: (r) => formatMoney(r.gridpool_fee),
    },
  ];

  const dispatchColumns: Column<DispatchHistoryRow>[] = [
    {
      key: "interval",
      header: "Interval",
      mobile: "title",
      render: (r) => `#${r.interval_id} · ${r.portfolio_name}`,
      sub: (r) => formatInterval(r.start_time, r.end_time),
    },
    {
      key: "status",
      header: "Status",
      mobile: "status",
      render: (r) => {
        const pill = intervalPill(r.status);
        return <Pill tone={pill.tone}>{pill.label}</Pill>;
      },
    },
    {
      key: "offered",
      header: "Offered",
      mobile: "meta",
      align: "right",
      render: (r) => formatKw(r.offered_kw),
    },
    {
      key: "offer_price",
      header: "Offer price",
      mobile: "hide",
      wideOnly: true,
      align: "right",
      render: (r) => formatPrice(r.offer_price),
    },
    {
      key: "pool_price",
      header: "Pool price",
      mobile: "meta",
      align: "right",
      render: (r) => (r.pool_price !== null ? formatPrice(r.pool_price) : "-"),
    },
    {
      key: "delivered",
      header: "Delivered",
      mobile: "value",
      align: "right",
      render: (r) => formatKwh(r.delivered_kwh),
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Reports"
        sub="Fleet capacity, offered vs. delivered energy, and settlement revenue split."
        actions={
          <Button
            variant="secondary"
            disabled={!revenue || revenue.settlements.length === 0}
            onClick={() => revenue && downloadRevenueCsv(revenue.settlements)}
          >
            Export CSV
          </Button>
        }
      />

      {error && <Banner tone="err">{error}</Banner>}

      <Segmented<RangeOption>
        label="Report time range"
        value={range}
        onChange={setRange}
        options={[
          { value: "7", label: "7 days" },
          { value: "30", label: "30 days" },
          { value: "all", label: "All time" },
        ]}
      />

      <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
        <StatTile
          loading={loading}
          label="Online capacity"
          value={capacity ? formatKw(capacity.total_capacity_kw) : "-"}
          sub={
            capacity
              ? `${capacity.total_online_devices} online ${capacity.total_online_devices === 1 ? "device" : "devices"}`
              : undefined
          }
        />
        <StatTile
          loading={loading}
          label="Delivered vs offered"
          value={revenue ? formatKwh(revenue.totals.total_delivered_kwh) : "-"}
          sub={revenue ? `of ${formatKw(revenue.totals.total_offered_kw)} offered` : undefined}
        />
        <StatTile
          loading={loading}
          label="Total revenue"
          value={revenue ? formatMoney(revenue.totals.total_revenue) : "-"}
          sub={revenue ? `Owners ${formatMoney(revenue.totals.paid_to_owners)}` : undefined}
        />
        <StatTile
          loading={loading}
          label="GridPool fee"
          value={revenue ? formatMoney(revenue.totals.gridpool_fee) : "-"}
          sub={revenue && revenue.totals.total_revenue > 0 ? `${feePct}% of revenue` : "-"}
        />
      </div>

      {loading ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <Skeleton className="h-56 rounded-card" />
          <Skeleton className="h-56 rounded-card" />
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader
              title="Delivered energy per day"
              sub="Net exported kWh across dispatched intervals"
            />
            {bars.length === 0 ? (
              <EmptyState
                icon="reports"
                title="No deliveries in this range"
                text="Try switching to All time or settling a dispatched interval."
              />
            ) : (
              <BarChart
                bars={bars}
                caption={`Delivered energy per day across ${bars.length} ${bars.length === 1 ? "day" : "days"}`}
              />
            )}
          </Card>

          <Card>
            <CardHeader
              title="Capacity by device type"
              sub="Exportable online kW currently enrolled"
            />
            {totalTypeKw === 0 ? (
              <EmptyState
                icon="devices"
                title="No online export capacity"
                text="Enroll online batteries, solar arrays, or bidirectional EV chargers."
              />
            ) : (
              <div className="flex flex-col gap-4">
                <figure className="m-0">
                  <svg
                    viewBox="0 0 320 28"
                    className="h-7 w-full overflow-hidden rounded-lg"
                    role="img"
                    aria-label="Exportable capacity share by device type"
                  >
                    {(() => {
                      let offset = 0;
                      return typeSegments.map((seg) => {
                        const w = (seg.capacity_kw / totalTypeKw) * 320;
                        const x = offset;
                        offset += w;
                        return (
                          <rect
                            key={seg.device_type}
                            x={x}
                            y={0}
                            width={Math.max(w, 2)}
                            height={28}
                            fill={TYPE_COLORS[seg.device_type]}
                          >
                            <title>
                              {DEVICE_TYPE_LABELS[seg.device_type]}: {formatKw(seg.capacity_kw)}
                            </title>
                          </rect>
                        );
                      });
                    })()}
                  </svg>
                  <figcaption className="sr-only">
                    {typeSegments
                      .map((s) => `${DEVICE_TYPE_LABELS[s.device_type]} ${formatKw(s.capacity_kw)}`)
                      .join(", ")}
                  </figcaption>
                </figure>

                <ul className="divide-y divide-border text-sm">
                  {(capacity?.by_device_type ?? []).map((seg) => {
                    const pct = totalTypeKw > 0 ? Math.round((seg.capacity_kw / totalTypeKw) * 100) : 0;
                    return (
                      <li
                        key={seg.device_type}
                        className="flex items-center justify-between gap-2 py-2 first:pt-0 last:pb-0"
                      >
                        <span className="inline-flex items-center gap-2 font-medium">
                          <span
                            aria-hidden="true"
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: TYPE_COLORS[seg.device_type] }}
                          />
                          {DEVICE_TYPE_LABELS[seg.device_type]}
                          <span className="font-normal text-muted">({seg.online_devices})</span>
                        </span>
                        <span className="tabular">
                          {formatKw(seg.capacity_kw)}{" "}
                          <span className="text-muted">({pct}%)</span>
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </Card>
        </div>
      )}

      <div className="flex flex-col gap-3">
        <h2 className="text-[19px] font-semibold leading-6 tracking-[-0.01em]">
          Revenue per settlement
        </h2>
        {loading ? (
          <Skeleton className="h-48 rounded-card" />
        ) : (
          <DataTable
            caption="Revenue per settlement"
            columns={revenueColumns}
            rows={revenue?.settlements ?? []}
            rowKey={(r) => String(r.settlement_id)}
            empty={
              <EmptyState
                icon="payments"
                title="No settlements in this range"
                text="Settled intervals appear here with total revenue, owner payouts, and GridPool's fee."
              />
            }
          />
        )}
      </div>

      <div className="flex flex-col gap-3">
        <h2 className="text-[19px] font-semibold leading-6 tracking-[-0.01em]">
          Dispatch history (offered vs. delivered)
        </h2>
        {loading ? (
          <Skeleton className="h-48 rounded-card" />
        ) : (
          <DataTable
            caption="Portfolio dispatch history"
            columns={dispatchColumns}
            rows={dispatchRows}
            rowKey={(r) => `${r.interval_id}-${r.portfolio_id}`}
            empty={
              <EmptyState
                icon="dispatches"
                title="No offers in this range"
                text="Offers and delivered energy for each portfolio will appear here."
              />
            }
          />
        )}
      </div>
    </div>
  );
}

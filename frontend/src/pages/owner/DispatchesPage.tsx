import { useEffect, useState } from "react";
import { ApiError, ownerApi, type Dispatch } from "../../api/client";
import { Banner } from "../../components/ui/Banner";
import { StatTile } from "../../components/ui/Card";
import { DataTable, type Column } from "../../components/ui/DataTable";
import { EmptyState, Skeleton } from "../../components/ui/EmptyState";
import { PageHeader } from "../../components/ui/PageHeader";
import { Pill } from "../../components/ui/Pill";
import { Segmented } from "../../components/ui/Segmented";
import { formatInterval, formatKw, formatKwh, formatPrice } from "../../lib/format";
import { commandPill, intervalPill } from "../../lib/status";

type Range = "7" | "30" | "all";

function Delivered({ row }: { row: Dispatch }) {
  if (row.delivered_kwh === null) return <span className="text-muted">No readings yet</span>;
  if (row.delivered_kwh < 0) {
    return (
      <span className="text-err-text" title="The device drew power from the grid during this interval">
        {formatKwh(row.delivered_kwh)}
      </span>
    );
  }
  return <>{formatKwh(row.delivered_kwh)}</>;
}

export function DispatchesPage() {
  const [range, setRange] = useState<Range>("all");
  const [rows, setRows] = useState<Dispatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    setError(null);
    ownerApi
      .dispatches(range === "all" ? undefined : Number(range))
      .then(setRows)
      .catch((err) => setError(err instanceof ApiError ? err.message : "Could not load your dispatches"))
      .finally(() => setLoading(false));
  }, [range]);

  const delivered = rows.reduce((sum, r) => sum + (r.delivered_kwh ?? 0), 0);
  const curtailed = rows.filter((r) => r.command === "curtail").length;

  const columns: Column<Dispatch>[] = [
    {
      key: "interval",
      header: "Interval",
      mobile: "hide",
      render: (r) => `#${r.interval_id}`,
      sub: (r) => formatInterval(r.start_time, r.end_time),
    },
    {
      key: "device",
      header: "Device",
      mobile: "title",
      render: (r) => `${r.manufacturer} ${r.model}`,
      sub: (r) => r.site_street,
    },
    {
      key: "command",
      header: "Command",
      mobile: "status",
      render: (r) => {
        const pill = commandPill(r.command);
        return <Pill tone={pill.tone}>{pill.label}</Pill>;
      },
    },
    { key: "target", header: "Target", align: "right", mobile: "hide", render: (r) => formatKw(r.target_kw) },
    {
      key: "delivered",
      header: "Delivered",
      align: "right",
      mobile: "value",
      render: (r) => <Delivered row={r} />,
    },
    {
      key: "price",
      header: "Pool price",
      align: "right",
      mobile: "hide",
      wideOnly: true,
      render: (r) => (r.pool_price === null ? <span className="text-muted">—</span> : formatPrice(r.pool_price)),
    },
    {
      key: "status",
      header: "Interval",
      mobile: "hide",
      wideOnly: true,
      render: (r) => {
        const pill = intervalPill(r.interval_status);
        return <Pill tone={pill.tone}>{pill.label}</Pill>;
      },
    },
    // phones get the interval time and status on one muted line
    {
      key: "phone-interval",
      header: "",
      mobile: "meta",
      phoneOnly: true,
      render: (r) => `#${r.interval_id} · ${formatInterval(r.start_time, r.end_time)}`,
    },
    {
      key: "phone-target",
      header: "",
      mobile: "meta",
      phoneOnly: true,
      render: (r) => `target ${formatKw(r.target_kw)}`,
    },
    {
      key: "phone-status",
      header: "",
      mobile: "meta",
      phoneOnly: true,
      render: (r) => intervalPill(r.interval_status).label,
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Dispatches"
        sub="What GridPool told your devices to do, and what they delivered."
      />

      <Segmented
        label="Date range"
        value={range}
        onChange={setRange}
        options={[
          { value: "7", label: "7 days" },
          { value: "30", label: "30 days" },
          { value: "all", label: "All" },
        ]}
      />

      {error && <Banner tone="err">{error}</Banner>}

      <div className="no-scrollbar -mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 md:mx-0 md:grid md:grid-cols-3 md:overflow-visible md:px-0">
        <div className="w-[80%] shrink-0 snap-start md:w-auto">
          <StatTile label="Dispatches" value={rows.length} loading={loading} sub="Device instructions" />
        </div>
        <div className="w-[80%] shrink-0 snap-start md:w-auto">
          <StatTile label="Delivered" value={formatKwh(delivered)} loading={loading} sub="Net energy from readings" />
        </div>
        <div className="w-[80%] shrink-0 snap-start md:w-auto">
          <StatTile label="Curtailed" value={curtailed} loading={loading} sub="Told to pause charging" />
        </div>
      </div>

      {loading ? (
        <Skeleton className="h-64 rounded-card" />
      ) : (
        <DataTable
          caption="Dispatch history"
          columns={columns}
          rows={rows}
          rowKey={(r) => `${r.interval_id}-${r.serial_number}`}
          empty={
            <EmptyState
              icon="dispatches"
              title={range === "all" ? "No dispatches yet" : "No dispatches in this range"}
              text={
                range === "all"
                  ? "When GridPool asks one of your devices to send power or pause charging, it shows up here."
                  : "Try a longer range."
              }
            />
          }
        />
      )}

      <p className="text-[13px] leading-[18px] text-muted">
        Delivered is the energy your device's meter recorded during the interval. Negative means it drew
        power. Curtail means it was asked to pause charging, so its target is 0 kW.
      </p>
    </div>
  );
}

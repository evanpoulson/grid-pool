import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ApiError, ownerApi, type Device, type Dispatch, type Payment, type Site } from "../../api/client";
import { BarChart } from "../../components/BarChart";
import { HomeCard } from "../../components/HomeCard";
import { Banner } from "../../components/ui/Banner";
import { Card, CardHeader, StatTile } from "../../components/ui/Card";
import { Skeleton } from "../../components/ui/EmptyState";
import { PageHeader } from "../../components/ui/PageHeader";
import { Pill } from "../../components/ui/Pill";
import { useAuth } from "../../context/AuthContext";
import { formatDateTime, formatKw, formatKwh, formatMoney } from "../../lib/format";
import { commandPill, devicePill } from "../../lib/status";

interface OverviewData {
  sites: Site[];
  devices: Device[];
  dispatches: Dispatch[];
  payments: Payment[];
  pending: number;
}

function greeting(now: Date) {
  const hour = now.getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

function monthKey(date: Date) {
  return `${date.getFullYear()}-${date.getMonth()}`;
}

function RailLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="inline-flex min-h-11 items-center text-[15px] font-medium text-link hover:underline">
      {children}
    </Link>
  );
}

export function OwnerDashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState<OverviewData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [siteId, setSiteId] = useState<number | null>(null);

  useEffect(() => {
    Promise.all([ownerApi.sites(), ownerApi.devices(), ownerApi.dispatches(), ownerApi.payments()])
      .then(([sites, devices, dispatches, payments]) => {
        setData({ sites, devices, dispatches, payments: payments.payments, pending: payments.totals.pending });
        // start on the site with the most devices online
        const online = (id: number) => devices.filter((d) => d.site_id === id && d.status === "online").length;
        const best = [...sites].sort((a, b) => online(b.site_id) - online(a.site_id))[0];
        setSiteId(best?.site_id ?? null);
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : "Could not load your overview"));
  }, []);

  const now = new Date();
  const header = (
    <PageHeader
      eyebrow={now.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}
      title={`${greeting(now)}, ${user?.first_name ?? ""}`}
    />
  );

  if (error) {
    return (
      <div className="flex flex-col gap-6">
        {header}
        <Banner tone="err">{error}</Banner>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="flex flex-col gap-6">
        {header}
        <Skeleton className="h-72 rounded-hero" />
        <div className="grid gap-3 md:grid-cols-3">
          <Skeleton className="h-28 rounded-card" />
          <Skeleton className="h-28 rounded-card" />
          <Skeleton className="h-28 rounded-card" />
        </div>
      </div>
    );
  }

  const { sites, devices, dispatches, payments, pending } = data;
  const current = devices.filter((d) => d.status !== "retired");
  const hasDevices = current.length > 0;

  // earned this month: paid and pending payments settled this month
  const thisMonth = monthKey(now);
  const earnedThisMonth = payments
    .filter((p) => p.status !== "failed" && monthKey(new Date(p.settled_on)) === thisMonth)
    .reduce((sum, p) => sum + p.amount, 0);

  const monthAgo = now.getTime() - 30 * 24 * 60 * 60 * 1000;
  const deliveredLast30 = dispatches
    .filter((d) => new Date(d.start_time).getTime() >= monthAgo)
    .reduce((sum, d) => sum + Math.max(d.delivered_kwh ?? 0, 0), 0);

  const online = current.filter((d) => d.status === "online").length;
  const waiting = current.filter((d) => d.verification_status === "pending").length;

  // last 6 months of earnings, oldest first
  const months = Array.from({ length: 6 }, (_, i) => new Date(now.getFullYear(), now.getMonth() - 5 + i, 1));
  const bars = months.map((m) => {
    const total = payments
      .filter((p) => p.status !== "failed" && monthKey(new Date(p.settled_on)) === monthKey(m))
      .reduce((sum, p) => sum + p.amount, 0);
    const label = m.toLocaleDateString("en-US", { month: "short" });
    return { key: monthKey(m), label, value: total, title: `${label}: ${formatMoney(total)}` };
  });
  const sixMonthTotal = bars.reduce((sum, b) => sum + b.value, 0);

  const activeDispatches = dispatches.filter((d) => d.interval_status === "active");
  const pendingPayments = payments.filter((p) => p.status === "pending");

  const rail = (
    <>
      <Card>
        <CardHeader title="Recent dispatches" action={<RailLink to="/owner/dispatches">View history</RailLink>} />
        {dispatches.length === 0 ? (
          <p className="text-muted">No dispatches yet.</p>
        ) : (
          <ul className="-mt-1 flex flex-col">
            {dispatches.slice(0, 5).map((d) => {
              const pill = commandPill(d.command);
              return (
                <li
                  key={`${d.interval_id}-${d.serial_number}`}
                  className="flex items-center justify-between gap-3 border-t border-border py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium">
                      {d.manufacturer} {d.model}
                    </p>
                    <p className="text-[13px] leading-[18px] text-muted">
                      {formatDateTime(d.start_time)} · target {formatKw(d.target_kw)}
                    </p>
                  </div>
                  <Pill tone={pill.tone}>{pill.label}</Pill>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Card>
        <CardHeader title="Devices" action={<RailLink to="/owner/devices">See all</RailLink>} />
        {current.length === 0 ? (
          <p className="text-muted">No devices yet. Devices you add show up here after an operator approves them.</p>
        ) : (
          <ul className="-mt-1 flex flex-col">
            {current.slice(0, 6).map((d) => {
              const pill = devicePill(d);
              return (
                <li key={d.serial_number} className="flex items-center justify-between gap-3 border-t border-border py-2.5">
                  <span className="min-w-0 truncate">
                    {d.manufacturer} {d.model}
                  </span>
                  <Pill tone={pill.tone}>{pill.label}</Pill>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Card>
        <CardHeader title="Pending payments" action={<RailLink to="/owner/payments">View payments</RailLink>} />
        <p>
          <span className="tabular text-2xl font-semibold">{formatMoney(pending)}</span>
          <span className="ml-2 text-muted">
            from {pendingPayments.length} {pendingPayments.length === 1 ? "payment" : "payments"}
          </span>
        </p>
      </Card>
    </>
  );

  return (
    <div className="flex flex-col gap-6">
      {header}

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex min-w-0 flex-col gap-6">
          <HomeCard
            sites={sites}
            siteId={siteId}
            onSiteChange={setSiteId}
            devices={devices}
            activeDispatches={activeDispatches}
          />

          <div className="no-scrollbar -mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 md:mx-0 md:grid md:grid-cols-3 md:overflow-visible md:px-0">
            <div className="w-[80%] shrink-0 snap-start md:w-auto">
              <StatTile
                label="Earned this month"
                value={hasDevices ? formatMoney(earnedThisMonth) : "—"}
                sub="Paid and pending"
              />
            </div>
            <div className="w-[80%] shrink-0 snap-start md:w-auto">
              <StatTile
                label="Energy delivered"
                value={hasDevices ? formatKwh(deliveredLast30) : "—"}
                sub="Last 30 days"
              />
            </div>
            <div className="w-[80%] shrink-0 snap-start md:w-auto">
              <StatTile
                label="Devices"
                value={hasDevices ? `${online} online` : "—"}
                sub={
                  hasDevices
                    ? waiting > 0
                      ? `${waiting} waiting for verification`
                      : `${current.length} registered`
                    : "None registered yet"
                }
              />
            </div>
          </div>

          <Card>
            <CardHeader
              title="Earnings"
              sub={`Last 6 months · ${formatMoney(sixMonthTotal)}`}
              action={<RailLink to="/owner/payments">View payments</RailLink>}
            />
            {sixMonthTotal === 0 ? (
              <p className="text-muted">No earnings in the last 6 months yet.</p>
            ) : (
              <BarChart
                caption={`Earnings for the last 6 months, ${formatMoney(sixMonthTotal)} in total, ${formatMoney(
                  bars[bars.length - 1].value
                )} this month`}
                bars={bars}
              />
            )}
          </Card>
        </div>

        {/* right rail on wide screens, a 2-column grid under the main column below that */}
        <aside className="grid gap-4 lg:grid-cols-2 xl:grid-cols-1">{rail}</aside>
      </div>
    </div>
  );
}

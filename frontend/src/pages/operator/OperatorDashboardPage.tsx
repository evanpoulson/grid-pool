import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ApiError, operatorApi, type OperatorOverview } from "../../api/client";
import { Banner } from "../../components/ui/Banner";
import { ButtonLink } from "../../components/ui/Button";
import { Card, CardHeader, StatTile } from "../../components/ui/Card";
import { EmptyState, Skeleton } from "../../components/ui/EmptyState";
import { PageHeader } from "../../components/ui/PageHeader";
import { Pill } from "../../components/ui/Pill";
import { useAuth } from "../../context/AuthContext";
import { formatInterval, formatKw, formatMoney, formatPrice } from "../../lib/format";
import { intervalPill } from "../../lib/status";

function greeting(firstName: string) {
  const hour = new Date().getHours();
  const part = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  return `${part}, ${firstName}`;
}

export function OperatorDashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState<OperatorOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    operatorApi
      .overview()
      .then(setData)
      .catch((err) => setError(err instanceof ApiError ? err.message : "Could not load overview"))
      .finally(() => setLoading(false));
  }, []);

  const today = new Date().toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
  const accessText = user?.access_level === "full" ? "full access" : "view only";
  const current = data?.current_interval ?? null;
  const currentPill = current ? intervalPill(current.status) : null;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow={today}
        title={user ? greeting(user.first_name) : "Operator overview"}
        sub={`Operator overview · ${accessText}`}
      />

      {error && <Banner tone="err">{error}</Banner>}

      <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
        <StatTile
          loading={loading}
          label="Waiting for verification"
          value={data ? data.verification_count : "—"}
          sub={data && data.verification_count === 0 ? "All caught up" : "Pending or rejected"}
        />
        <StatTile
          loading={loading}
          label="Online capacity"
          value={data ? formatKw(data.total_online_capacity_kw) : "—"}
          sub={
            data
              ? `${data.total_online_devices} online ${data.total_online_devices === 1 ? "device" : "devices"}`
              : undefined
          }
        />
        <StatTile
          loading={loading}
          label="Current interval"
          value={current ? `#${current.interval_id}` : "—"}
          sub={currentPill ? currentPill.label : "No intervals yet"}
        />
        <StatTile
          loading={loading}
          label="Pending payouts"
          value={data ? formatMoney(data.pending_payouts_total) : "—"}
          sub={
            data
              ? `${data.pending_payouts_count} ${data.pending_payouts_count === 1 ? "payment" : "payments"}`
              : undefined
          }
        />
      </div>

      {loading ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <Skeleton className="h-56 rounded-card" />
          <Skeleton className="h-56 rounded-card" />
        </div>
      ) : (
        data && (
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader
                title="Needs attention"
                sub="Devices waiting for a verification check"
                action={
                  <ButtonLink variant="quiet" to="/operator/verifications">
                    Open queue
                  </ButtonLink>
                }
              />
              {data.verification_preview.length === 0 ? (
                <EmptyState
                  icon="verify"
                  title="Nothing waiting"
                  text="Every registered device has been approved."
                />
              ) : (
                <ul className="divide-y divide-border">
                  {data.verification_preview.map((item) => (
                    <li
                      key={item.serial_number}
                      className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <Link
                          to="/operator/verifications"
                          className="block truncate font-medium hover:text-link"
                        >
                          {item.manufacturer} {item.model}
                        </Link>
                        <p className="truncate text-[13px] leading-[18px] text-muted">
                          {item.owner_name} · <span className="font-mono">{item.serial_number}</span>
                        </p>
                      </div>
                      <Pill tone={item.verification_status === "rejected" ? "err" : "warn"}>
                        {item.verification_status === "rejected" ? "Rejected" : "Pending"}
                      </Pill>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card>
              <CardHeader
                title="Current interval"
                sub="Next or active dispatch window"
                action={
                  <ButtonLink variant="quiet" to="/operator/intervals">
                    Manage intervals
                  </ButtonLink>
                }
              />
              {current && currentPill ? (
                <div className="flex flex-col gap-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-medium">Interval #{current.interval_id}</p>
                      <p className="text-[13px] leading-[18px] text-muted">
                        {formatInterval(current.start_time, current.end_time)}
                      </p>
                    </div>
                    <Pill tone={currentPill.tone}>{currentPill.label}</Pill>
                  </div>
                  <dl className="grid grid-cols-3 gap-3 rounded-xl bg-field p-3 text-sm">
                    <div>
                      <dt className="text-[13px] text-muted">Offers</dt>
                      <dd className="tabular font-semibold">{current.offer_count}</dd>
                    </div>
                    <div>
                      <dt className="text-[13px] text-muted">Dispatched</dt>
                      <dd className="tabular font-semibold">{current.dispatched_count}</dd>
                    </div>
                    <div>
                      <dt className="text-[13px] text-muted">Pool price</dt>
                      <dd className="tabular font-semibold">
                        {current.pool_price !== null ? formatPrice(current.pool_price) : "—"}
                      </dd>
                    </div>
                  </dl>
                </div>
              ) : (
                <EmptyState
                  icon="intervals"
                  title="No intervals scheduled"
                  text="Open a dispatch interval to submit offers and dispatch portfolios."
                  action={
                    <ButtonLink variant="secondary" to="/operator/intervals">
                      Go to intervals
                    </ButtonLink>
                  }
                />
              )}
            </Card>

            <Card className="lg:col-span-2">
              <CardHeader
                title="Capacity by portfolio"
                sub="Exportable online capacity from PORTFOLIO_CAPACITY"
                action={
                  <ButtonLink variant="quiet" to="/operator/portfolios">
                    Manage portfolios
                  </ButtonLink>
                }
              />
              {data.portfolios.length === 0 ? (
                <EmptyState
                  icon="portfolios"
                  title="No portfolios yet"
                  text="Create a portfolio to start enrolling approved devices."
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left">
                    <thead>
                      <tr>
                        <th className="pb-2 text-[13px] font-normal text-muted">Portfolio</th>
                        <th className="pb-2 text-right text-[13px] font-normal text-muted">
                          Online devices
                        </th>
                        <th className="pb-2 text-right text-[13px] font-normal text-muted">
                          Exportable capacity
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.portfolios.map((p) => (
                        <tr key={p.portfolio_id} className="border-t border-border">
                          <td className="py-3 font-medium">{p.portfolio_name}</td>
                          <td className="tabular py-3 text-right">{p.online_devices}</td>
                          <td className="tabular py-3 text-right font-medium">
                            {formatKw(p.total_capacity_kw)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </div>
        )
      )}
    </div>
  );
}

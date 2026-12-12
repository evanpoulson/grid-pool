import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import {
  ApiError,
  operatorApi,
  type IntervalDetail,
  type IntervalRow,
  type PortfolioSummary,
} from "../../api/client";
import { IntervalPanel } from "../../components/IntervalPanel";
import { Banner } from "../../components/ui/Banner";
import { Button } from "../../components/ui/Button";
import { DataTable, type Column } from "../../components/ui/DataTable";
import { EmptyState, Skeleton } from "../../components/ui/EmptyState";
import { TextField } from "../../components/ui/Field";
import { PageHeader } from "../../components/ui/PageHeader";
import { Pill } from "../../components/ui/Pill";
import { Sheet } from "../../components/ui/Sheet";
import { useAuth } from "../../context/AuthContext";
import { formatInterval, formatPrice } from "../../lib/format";
import { intervalPill } from "../../lib/status";

function defaultNextHourLocal() {
  const d = new Date();
  d.setMinutes(0, 0, 0);
  d.setHours(d.getHours() + 1);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:00`;
}

export function IntervalsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const canEdit = user?.access_level === "full";

  const [intervals, setIntervals] = useState<IntervalRow[]>([]);
  const [portfolios, setPortfolios] = useState<PortfolioSummary[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [detail, setDetail] = useState<IntervalDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [startLocal, setStartLocal] = useState(defaultNextHourLocal);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const loadList = async () => {
    try {
      const [iRows, pRows] = await Promise.all([
        operatorApi.intervals(),
        operatorApi.portfolios(),
      ]);
      setIntervals(iRows);
      setPortfolios(pRows);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load intervals");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadList();
  }, []);

  const loadDetail = async (id: number) => {
    setDetailLoading(true);
    try {
      const d = await operatorApi.intervalDetail(id);
      setDetail(d);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load interval details");
    } finally {
      setDetailLoading(false);
    }
  };

  const openInterval = (row: IntervalRow) => {
    if (window.matchMedia("(min-width: 768px)").matches) {
      if (selectedId === row.interval_id) {
        setSelectedId(null);
        setDetail(null);
      } else {
        setSelectedId(row.interval_id);
        void loadDetail(row.interval_id);
      }
    } else {
      navigate(`/operator/intervals/${row.interval_id}`);
    }
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!startLocal) {
      setCreateError("Pick a start time.");
      return;
    }
    const startDate = new Date(startLocal);
    if (Number.isNaN(startDate.getTime())) {
      setCreateError("Invalid date or time.");
      return;
    }
    setCreateError(null);
    setCreating(true);
    try {
      const created = await operatorApi.createInterval(startDate.toISOString());
      setCreateOpen(false);
      setMessage(`Opened interval #${created.interval_id}.`);
      await loadList();
      if (window.matchMedia("(min-width: 768px)").matches) {
        setSelectedId(created.interval_id);
        void loadDetail(created.interval_id);
      }
    } catch (err) {
      setCreateError(err instanceof ApiError ? err.message : "Could not create interval");
    } finally {
      setCreating(false);
    }
  };

  const columns: Column<IntervalRow>[] = [
    {
      key: "interval",
      header: "Interval",
      mobile: "title",
      render: (r) => `#${r.interval_id}`,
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
      key: "offers",
      header: "Offers",
      mobile: "meta",
      align: "right",
      render: (r) => `${r.offer_count} ${r.offer_count === 1 ? "offer" : "offers"}`,
    },
    {
      key: "dispatched",
      header: "Dispatched",
      mobile: "meta",
      wideOnly: true,
      align: "right",
      render: (r) => `${r.dispatched_count} devices`,
    },
    {
      key: "price",
      header: "Pool price",
      mobile: "value",
      align: "right",
      render: (r) => (r.pool_price !== null ? formatPrice(r.pool_price) : "—"),
    },
    {
      key: "manage",
      header: "",
      mobile: "hide",
      render: (r) => (
        <Button
          variant="quiet"
          onClick={(e) => {
            e.stopPropagation();
            openInterval(r);
          }}
        >
          Manage
        </Button>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Intervals"
        sub="Open dispatch windows, submit offers, dispatch portfolios, simulate readings, and settle."
        actions={
          canEdit ? (
            <Button
              icon="plus"
              onClick={() => {
                setStartLocal(defaultNextHourLocal());
                setCreateOpen(true);
              }}
            >
              New interval
            </Button>
          ) : undefined
        }
      />

      {!canEdit && (
        <Banner tone="neutral">
          View-only access. Ask a full-access operator to open, dispatch, or settle intervals.
        </Banner>
      )}
      {message && <Banner tone="ok">{message}</Banner>}
      {error && <Banner tone="err">{error}</Banner>}

      {loading ? (
        <Skeleton className="h-64 rounded-card" />
      ) : (
        <div
          className={`grid items-start gap-4 ${
            selectedId ? "xl:grid-cols-[minmax(0,1fr)_500px]" : ""
          }`}
        >
          <DataTable
            caption="Dispatch intervals"
            columns={selectedId ? columns.filter((c) => c.key !== "dispatched") : columns}
            rows={intervals}
            rowKey={(r) => String(r.interval_id)}
            onRowClick={openInterval}
            isSelected={(r) => r.interval_id === selectedId}
            empty={
              <EmptyState
                icon="intervals"
                title="No intervals yet"
                text="Open your first one-hour dispatch interval to get started."
                action={
                  canEdit ? (
                    <Button icon="plus" onClick={() => setCreateOpen(true)}>
                      New interval
                    </Button>
                  ) : undefined
                }
              />
            }
          />

          {selectedId && (
            <div className="hidden md:block">
              <div className="mb-3 flex justify-end">
                <Button
                  variant="quiet"
                  icon="x"
                  onClick={() => {
                    setSelectedId(null);
                    setDetail(null);
                  }}
                >
                  Close
                </Button>
              </div>
              {detailLoading || !detail ? (
                <Skeleton className="h-80 rounded-card" />
              ) : (
                <IntervalPanel
                  detail={detail}
                  portfolios={portfolios}
                  canEdit={canEdit}
                  onUpdated={(next, msg) => {
                    setDetail(next);
                    setMessage(msg);
                    void loadList();
                  }}
                />
              )}
            </div>
          )}
        </div>
      )}

      <Sheet
        open={createOpen}
        onClose={() => {
          setCreateOpen(false);
          setCreateError(null);
        }}
        title="New dispatch interval"
      >
        <form onSubmit={handleCreate} className="flex flex-col gap-4">
          {createError && <Banner tone="err">{createError}</Banner>}
          <TextField
            label="Start time"
            type="datetime-local"
            required
            value={startLocal}
            onChange={(e) => setStartLocal(e.target.value)}
            hint="End time is set automatically to +1 hour."
          />
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={creating}>
              Open interval
            </Button>
          </div>
        </form>
      </Sheet>
    </div>
  );
}

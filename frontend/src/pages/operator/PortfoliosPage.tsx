import { useEffect, useState, type FormEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  ApiError,
  operatorApi,
  type EnrollableDevice,
  type PortfolioSummary,
} from "../../api/client";
import { PortfolioPanel } from "../../components/PortfolioPanel";
import { Banner } from "../../components/ui/Banner";
import { Button } from "../../components/ui/Button";
import { DataTable, type Column } from "../../components/ui/DataTable";
import { EmptyState, Skeleton } from "../../components/ui/EmptyState";
import { TextField } from "../../components/ui/Field";
import { PageHeader } from "../../components/ui/PageHeader";
import { Sheet } from "../../components/ui/Sheet";
import { useAuth } from "../../context/AuthContext";
import { formatDate, formatKw } from "../../lib/format";

export function PortfoliosPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const canEdit = user?.access_level === "full";

  const [portfolios, setPortfolios] = useState<PortfolioSummary[]>([]);
  const [devices, setDevices] = useState<EnrollableDevice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(
    (location.state as { message?: string } | null)?.message ?? null
  );
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const loadAll = async () => {
    try {
      const [pRows, dRows] = await Promise.all([
        operatorApi.portfolios(),
        operatorApi.enrollableDevices(),
      ]);
      setPortfolios(pRows);
      setDevices(dRows);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load portfolios");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) {
      setCreateError("Enter a portfolio name.");
      return;
    }
    setCreateError(null);
    setCreating(true);
    try {
      const created = await operatorApi.createPortfolio(trimmed);
      setNewName("");
      setCreateOpen(false);
      setMessage(`Created portfolio "${created.portfolio_name}".`);
      setSelectedId(created.portfolio_id);
      await loadAll();
    } catch (err) {
      setCreateError(err instanceof ApiError ? err.message : "Could not create portfolio");
    } finally {
      setCreating(false);
    }
  };

  const openPortfolio = (p: PortfolioSummary) => {
    if (window.matchMedia("(min-width: 768px)").matches) {
      setSelectedId(p.portfolio_id === selectedId ? null : p.portfolio_id);
    } else {
      navigate(`/operator/portfolios/${p.portfolio_id}`);
    }
  };

  const selected = portfolios.find((p) => p.portfolio_id === selectedId) ?? null;

  const columns: Column<PortfolioSummary>[] = [
    {
      key: "name",
      header: "Portfolio",
      mobile: "title",
      render: (p) => p.portfolio_name,
      sub: (p) => `Managed by ${p.operator_name}`,
    },
    {
      key: "created",
      header: "Created",
      mobile: "meta",
      wideOnly: true,
      render: (p) => formatDate(p.created_date),
    },
    {
      key: "online",
      header: "Online devices",
      mobile: "meta",
      align: "right",
      render: (p) => `${p.online_devices} / ${p.enrolled_devices}`,
    },
    {
      key: "capacity",
      header: "Capacity",
      mobile: "value",
      align: "right",
      render: (p) => formatKw(p.total_capacity_kw),
    },
    {
      key: "manage",
      header: "",
      mobile: "hide",
      render: (p) => (
        <Button
          variant="quiet"
          onClick={(e) => {
            e.stopPropagation();
            openPortfolio(p);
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
        title="Portfolios"
        sub={`${portfolios.length} ${portfolios.length === 1 ? "portfolio" : "portfolios"} · group approved devices to offer into intervals`}
        actions={
          canEdit ? (
            <Button icon="plus" onClick={() => setCreateOpen(true)}>
              New portfolio
            </Button>
          ) : undefined
        }
      />

      {!canEdit && (
        <Banner tone="neutral">
          View-only access. Ask a full-access operator to create portfolios or enroll devices.
        </Banner>
      )}
      {message && <Banner tone="ok">{message}</Banner>}
      {error && <Banner tone="err">{error}</Banner>}

      {loading ? (
        <Skeleton className="h-64 rounded-card" />
      ) : (
        <div
          className={`grid items-start gap-4 ${
            selected ? "xl:grid-cols-[minmax(0,1fr)_480px]" : ""
          }`}
        >
          <DataTable
            caption="Portfolios"
            columns={columns}
            rows={portfolios}
            rowKey={(p) => String(p.portfolio_id)}
            onRowClick={openPortfolio}
            isSelected={(p) => p.portfolio_id === selectedId}
            empty={
              <EmptyState
                icon="portfolios"
                title="No portfolios yet"
                text="Create your first portfolio to enroll verified devices."
                action={
                  canEdit ? (
                    <Button icon="plus" onClick={() => setCreateOpen(true)}>
                      New portfolio
                    </Button>
                  ) : undefined
                }
              />
            }
          />

          {selected && (
            <div className="hidden md:block">
              <div className="mb-3 flex justify-end">
                <Button variant="quiet" icon="x" onClick={() => setSelectedId(null)}>
                  Close
                </Button>
              </div>
              <PortfolioPanel
                portfolio={selected}
                devices={devices}
                canEdit={canEdit}
                onChanged={(msg) => {
                  setMessage(msg);
                  void loadAll();
                }}
                onDeleted={(name) => {
                  setSelectedId(null);
                  setMessage(`Deleted portfolio "${name}".`);
                  void loadAll();
                }}
              />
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
        title="New portfolio"
      >
        <form onSubmit={handleCreate} className="flex flex-col gap-4">
          {createError && <Banner tone="err">{createError}</Banner>}
          <TextField
            label="Portfolio name"
            placeholder="Okotoks Pilot"
            required
            maxLength={60}
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
          />
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={creating}>
              Create portfolio
            </Button>
          </div>
        </form>
      </Sheet>
    </div>
  );
}

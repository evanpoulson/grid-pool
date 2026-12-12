import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  ApiError,
  operatorApi,
  type EnrollableDevice,
  type PortfolioSummary,
} from "../../api/client";
import { PortfolioPanel } from "../../components/PortfolioPanel";
import { Banner } from "../../components/ui/Banner";
import { ButtonLink } from "../../components/ui/Button";
import { Skeleton } from "../../components/ui/EmptyState";
import { useAuth } from "../../context/AuthContext";

export function PortfolioDetailPage() {
  const { portfolioId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const canEdit = user?.access_level === "full";

  const [portfolio, setPortfolio] = useState<PortfolioSummary | null>(null);
  const [devices, setDevices] = useState<EnrollableDevice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const idNum = Number(portfolioId);

  const loadAll = async () => {
    try {
      const [pRows, dRows] = await Promise.all([
        operatorApi.portfolios(),
        operatorApi.enrollableDevices(),
      ]);
      const found = pRows.find((p) => p.portfolio_id === idNum) ?? null;
      if (!found) {
        setError("Portfolio not found.");
      }
      setPortfolio(found);
      setDevices(dRows);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load portfolio");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, [idNum]);

  return (
    <div className="flex flex-col gap-4">
      <div>
        <ButtonLink variant="quiet" icon="chevronLeft" to="/operator/portfolios">
          Back to portfolios
        </ButtonLink>
      </div>

      {!canEdit && (
        <Banner tone="neutral">
          View-only access. Ask a full-access operator to make changes.
        </Banner>
      )}
      {message && <Banner tone="ok">{message}</Banner>}
      {error && <Banner tone="err">{error}</Banner>}

      {loading ? (
        <Skeleton className="h-64 rounded-card" />
      ) : (
        portfolio && (
          <PortfolioPanel
            portfolio={portfolio}
            devices={devices}
            canEdit={canEdit}
            onChanged={(msg) => {
              setMessage(msg);
              void loadAll();
            }}
            onDeleted={(name) =>
              navigate("/operator/portfolios", {
                state: { message: `Deleted portfolio "${name}".` },
              })
            }
          />
        )
      )}
    </div>
  );
}

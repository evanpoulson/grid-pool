import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import {
  ApiError,
  operatorApi,
  type IntervalDetail,
  type PortfolioSummary,
} from "../../api/client";
import { IntervalPanel } from "../../components/IntervalPanel";
import { Banner } from "../../components/ui/Banner";
import { ButtonLink } from "../../components/ui/Button";
import { Skeleton } from "../../components/ui/EmptyState";
import { useAuth } from "../../context/AuthContext";

export function IntervalDetailPage() {
  const { intervalId } = useParams();
  const { user } = useAuth();
  const canEdit = user?.access_level === "full";

  const [detail, setDetail] = useState<IntervalDetail | null>(null);
  const [portfolios, setPortfolios] = useState<PortfolioSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const idNum = Number(intervalId);

  useEffect(() => {
    Promise.all([operatorApi.intervalDetail(idNum), operatorApi.portfolios()])
      .then(([d, p]) => {
        setDetail(d);
        setPortfolios(p);
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : "Could not load interval"))
      .finally(() => setLoading(false));
  }, [idNum]);

  return (
    <div className="flex flex-col gap-4">
      <div>
        <ButtonLink variant="quiet" icon="chevronLeft" to="/operator/intervals">
          Back to intervals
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
        <Skeleton className="h-80 rounded-card" />
      ) : (
        detail && (
          <IntervalPanel
            detail={detail}
            portfolios={portfolios}
            canEdit={canEdit}
            onUpdated={(next, msg) => {
              setDetail(next);
              setMessage(msg);
            }}
          />
        )
      )}
    </div>
  );
}

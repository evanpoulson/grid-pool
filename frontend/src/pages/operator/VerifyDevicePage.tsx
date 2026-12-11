import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ApiError, verificationApi, type QueueDevice } from "../../api/client";
import { VerifyPanel } from "../../components/VerifyPanel";
import { Banner } from "../../components/ui/Banner";
import { ButtonLink } from "../../components/ui/Button";
import { Skeleton } from "../../components/ui/EmptyState";
import { useAuth } from "../../context/AuthContext";

// the review panel as its own page (phones), with Approve/Reject in a sticky bar
export function VerifyDevicePage() {
  const { serial } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [device, setDevice] = useState<QueueDevice | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    verificationApi
      .queue()
      .then((queue) => {
        const match = queue.find((d) => d.serial_number === serial);
        if (match) setDevice(match);
        else setError("This device isn't waiting for verification any more.");
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : "Could not load the device"));
  }, [serial]);

  return (
    <div className="flex flex-col gap-4 pb-20 md:pb-0">
      <div>
        <ButtonLink to="/operator/verifications" variant="quiet" icon="chevronLeft" className="-ml-3">
          Verify
        </ButtonLink>
      </div>
      {error && <Banner tone="err">{error}</Banner>}
      {!device && !error && <Skeleton className="h-64 rounded-card" />}
      {device && (
        <VerifyPanel
          device={device}
          canVerify={user?.access_level === "full"}
          stickyActions
          onDecided={(s, result) =>
            navigate("/operator/verifications", { state: { message: `${s} ${result}.` } })
          }
        />
      )}
    </div>
  );
}

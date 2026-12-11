import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { ApiError, ownerApi, type Device } from "../../api/client";
import { DeviceDetail } from "../../components/DeviceDetail";
import { Banner } from "../../components/ui/Banner";
import { ButtonLink } from "../../components/ui/Button";
import { Skeleton } from "../../components/ui/EmptyState";

// the device detail as its own page (used on phones, works on any width)
export function DeviceDetailPage() {
  const { serial } = useParams();
  const [device, setDevice] = useState<Device | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    ownerApi
      .devices()
      .then((list) => {
        const match = list.find((d) => d.serial_number === serial);
        if (match) setDevice(match);
        else setError("We couldn't find that device on your account.");
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : "Could not load the device"));
  }, [serial]);

  return (
    <div className="flex flex-col gap-4">
      <div>
        <ButtonLink to="/owner/devices" variant="quiet" icon="chevronLeft" className="-ml-3">
          Devices
        </ButtonLink>
      </div>
      {error && <Banner tone="err">{error}</Banner>}
      {!device && !error && <Skeleton className="h-64 rounded-card" />}
      {device && <DeviceDetail device={device} onChange={setDevice} />}
    </div>
  );
}

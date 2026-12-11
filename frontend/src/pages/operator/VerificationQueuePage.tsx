import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ApiError, verificationApi, type QueueDevice } from "../../api/client";
import { queueDeviceName, VerifyPanel } from "../../components/VerifyPanel";
import { Banner } from "../../components/ui/Banner";
import { Button } from "../../components/ui/Button";
import { DataTable, type Column } from "../../components/ui/DataTable";
import { EmptyState, Skeleton } from "../../components/ui/EmptyState";
import { Icon } from "../../components/ui/Icon";
import { PageHeader } from "../../components/ui/PageHeader";
import { Pill } from "../../components/ui/Pill";
import { useAuth } from "../../context/AuthContext";
import { DEVICE_TYPE_LABELS } from "../../lib/format";

function latestResult(device: QueueDevice) {
  return device.verification_status === "rejected" ? (
    <Pill tone="err">Rejected</Pill>
  ) : (
    <Pill tone="warn">Not checked</Pill>
  );
}

export function VerificationQueuePage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const canVerify = user?.access_level === "full";

  const [queue, setQueue] = useState<QueueDevice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  // the phone review page sends its result back here
  const [message, setMessage] = useState<string | null>(
    (location.state as { message?: string } | null)?.message ?? null
  );

  const loadQueue = () =>
    verificationApi
      .queue()
      .then(setQueue)
      .catch((err) => setError(err instanceof ApiError ? err.message : "Could not load the queue"))
      .finally(() => setLoading(false));

  useEffect(() => {
    void loadQueue();
  }, []);

  const handleDecided = (serial: string, result: "approved" | "rejected") => {
    setMessage(`${serial} ${result}.`);
    setSelected(null);
    void loadQueue();
  };

  const openDevice = (device: QueueDevice) => {
    if (window.matchMedia("(min-width: 768px)").matches) {
      setSelected(device.serial_number === selected ? null : device.serial_number);
    } else {
      navigate(`/operator/verifications/${encodeURIComponent(device.serial_number)}`);
    }
  };

  const selectedDevice = queue.find((d) => d.serial_number === selected) ?? null;

  const columns: Column<QueueDevice>[] = [
    {
      key: "device",
      header: "Device",
      mobile: "title",
      render: (d) => (
        <span className="inline-flex items-center gap-2">
          {queueDeviceName(d)}
          {d.same_model_serials.length > 0 && (
            <span title="Possible duplicate" className="text-warn-dot">
              <Icon name="warning" size={16} />
              <span className="sr-only">Possible duplicate</span>
            </span>
          )}
        </span>
      ),
      sub: (d) => (
        <>
          {DEVICE_TYPE_LABELS[d.device_type]} · <span className="font-mono">{d.serial_number}</span>
        </>
      ),
    },
    { key: "owner", header: "Owner", mobile: "meta", render: (d) => d.owner_name },
    { key: "latest", header: "Latest result", mobile: "status", render: latestResult },
    {
      key: "review",
      header: "",
      mobile: "hide",
      render: (d) => (
        <Button
          variant="quiet"
          onClick={(e) => {
            e.stopPropagation();
            openDevice(d);
          }}
        >
          Review
        </Button>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Verify devices" sub="Devices with no check yet, or whose latest check was a rejection." />

      {!canVerify && <Banner tone="neutral">View-only access. Ask a full-access operator to verify.</Banner>}
      {message && <Banner tone="ok">{message}</Banner>}
      {error && <Banner tone="err">{error}</Banner>}

      {loading ? (
        <Skeleton className="h-64 rounded-card" />
      ) : (
        <div className={`grid items-start gap-4 ${selectedDevice ? "xl:grid-cols-[minmax(0,1fr)_440px]" : ""}`}>
          <DataTable
            caption="Devices waiting for verification"
            columns={selectedDevice ? columns.filter((c) => c.key !== "owner") : columns}
            rows={queue}
            rowKey={(d) => d.serial_number}
            onRowClick={openDevice}
            isSelected={(d) => d.serial_number === selected}
            empty={<EmptyState icon="verify" title="Nothing to verify" text="Every device has been checked." />}
          />
          {selectedDevice && (
            <div className="hidden md:block">
              <div className="mb-3 flex justify-end">
                <Button variant="quiet" icon="x" onClick={() => setSelected(null)}>
                  Close
                </Button>
              </div>
              <VerifyPanel device={selectedDevice} canVerify={canVerify} onDecided={handleDecided} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

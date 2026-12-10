import { useEffect, useState } from "react";
import {
  ApiError,
  verificationApi,
  type QueueDevice,
  type VerificationEntry,
} from "../../api/client";

const TYPE_LABELS: Record<QueueDevice["device_type"], string> = {
  battery: "Battery",
  solar_array: "Solar array",
  ev_charger: "EV charger",
};

function typeDetails(device: QueueDevice) {
  if (device.device_type === "battery") return `${device.energy_capacity_kwh} kWh capacity`;
  if (device.device_type === "solar_array") {
    return `${device.panel_count} panels, ${device.peak_output_kw} kW peak`;
  }
  return `${device.max_charge_kw} kW max charge${device.is_bidirectional ? ", bidirectional" : ""}`;
}

function formatDate(value: string) {
  return new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

function QueueCard({ device }: { device: QueueDevice }) {
  const [history, setHistory] = useState<VerificationEntry[] | null>(null);
  const [showHistory, setShowHistory] = useState(false);

  const toggleHistory = async () => {
    if (!showHistory && history === null) {
      try {
        setHistory(await verificationApi.history(device.serial_number));
      } catch {
        setHistory([]);
      }
    }
    setShowHistory(!showHistory);
  };

  return (
    <li className="rounded-2xl border border-slate-200 bg-white p-5 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <p className="font-medium text-slate-900">
          {device.manufacturer} {device.model}
        </p>
        <span
          className={`rounded-full px-2 py-0.5 text-xs font-medium capitalize ${
            device.verification_status === "pending"
              ? "bg-amber-100 text-amber-800"
              : "bg-red-100 text-red-700"
          }`}
        >
          {device.verification_status}
        </span>
      </div>
      <p className="mt-1 font-mono text-xs text-slate-500">{device.serial_number}</p>
      <p className="mt-1 text-slate-600">
        {TYPE_LABELS[device.device_type]} · {device.rated_power_kw} kW · {typeDetails(device)}
      </p>
      <p className="text-slate-600">
        {device.owner_name} · {device.site_street}, {device.site_city} · installed{" "}
        {device.install_date}
      </p>

      {device.verification_notes && (
        <p className="mt-2 text-xs text-slate-500">Last note: {device.verification_notes}</p>
      )}

      {device.same_model_serials.length > 0 && (
        <div className="mt-3 rounded-lg bg-amber-50 p-3 text-xs text-amber-900">
          Possible duplicate: this owner already has another {device.manufacturer}{" "}
          {device.model} ({device.same_model_serials.join(", ")}). Check the nameplate serial
          carefully.
        </div>
      )}

      <button
        type="button"
        onClick={toggleHistory}
        className="mt-3 text-xs font-medium text-slate-600 hover:underline"
      >
        {showHistory ? "Hide history" : "Show history"}
      </button>
      {showHistory && history !== null && (
        <ul className="mt-2 space-y-1 text-xs text-slate-600">
          {history.length === 0 ? (
            <li>Not checked yet.</li>
          ) : (
            history.map((entry) => (
              <li key={entry.verification_id}>
                <span className="capitalize">{entry.result}</span> by {entry.operator_name} on{" "}
                {formatDate(entry.verified_on)}
                {entry.notes && <> · {entry.notes}</>}
              </li>
            ))
          )}
        </ul>
      )}
    </li>
  );
}

export function VerificationQueuePage() {
  const [queue, setQueue] = useState<QueueDevice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    verificationApi
      .queue()
      .then(setQueue)
      .catch((err) => setError(err instanceof ApiError ? err.message : "Could not load queue"))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-slate-900">Device Verification Queue</h1>
      <p className="text-sm text-slate-600">
        Devices that haven't been checked yet or were rejected last time. A device has to be
        approved before it can be enrolled in a portfolio.
      </p>

      {error && (
        <div role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <p className="text-sm text-slate-500">Loading queue...</p>
      ) : queue.length === 0 ? (
        <p className="rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-500">
          Nothing to verify right now.
        </p>
      ) : (
        <ul className="space-y-3">
          {queue.map((device) => (
            <QueueCard key={device.serial_number} device={device} />
          ))}
        </ul>
      )}
    </div>
  );
}

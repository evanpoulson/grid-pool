import { useEffect, useState } from "react";
import { ApiError, ownerApi, type Device } from "../../api/client";

const TYPE_LABELS: Record<Device["device_type"], string> = {
  battery: "Battery",
  solar_array: "Solar array",
  ev_charger: "EV charger",
};

const VERIFICATION_STYLES: Record<Device["verification_status"], string> = {
  pending: "bg-amber-100 text-amber-800",
  approved: "bg-emerald-100 text-emerald-800",
  rejected: "bg-red-100 text-red-700",
};

function subtypeDetails(device: Device) {
  if (device.device_type === "battery") {
    const soc = device.state_of_charge !== null ? `, ${device.state_of_charge}% charged` : "";
    return `${device.energy_capacity_kwh} kWh capacity${soc}`;
  }
  if (device.device_type === "solar_array") {
    return `${device.panel_count} panels, ${device.peak_output_kw} kW peak`;
  }
  return `${device.max_charge_kw} kW max charge${device.is_bidirectional ? ", bidirectional" : ""}`;
}

export function DevicesPage() {
  const [devices, setDevices] = useState<Device[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    ownerApi
      .devices()
      .then(setDevices)
      .catch((err) => setError(err instanceof ApiError ? err.message : "Could not load devices"))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-slate-900">My Devices</h1>

      {error && (
        <div role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        {loading ? (
          <p className="text-sm text-slate-500">Loading devices...</p>
        ) : devices.length === 0 ? (
          <p className="text-sm text-slate-500">No devices registered yet.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {devices.map((device) => (
              <li key={device.serial_number} className="py-4 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-medium text-slate-900">
                    {device.manufacturer} {device.model}
                  </p>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-medium capitalize ${
                      VERIFICATION_STYLES[device.verification_status]
                    }`}
                  >
                    {device.verification_status}
                  </span>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium capitalize text-slate-700">
                    {device.status}
                  </span>
                </div>
                <p className="mt-1 font-mono text-xs text-slate-500">{device.serial_number}</p>
                <p className="mt-1 text-slate-600">
                  {TYPE_LABELS[device.device_type]} · {device.rated_power_kw} kW ·{" "}
                  {subtypeDetails(device)}
                </p>
                <p className="text-slate-600">
                  {device.site_street}
                  {device.portfolio_name && <> · Enrolled in {device.portfolio_name}</>}
                </p>
                {device.verification_notes && (
                  <p className="mt-1 text-xs text-slate-500">
                    Operator note: {device.verification_notes}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

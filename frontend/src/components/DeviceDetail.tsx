import { useEffect, useState } from "react";
import { ApiError, ownerApi, type Device, type Reading } from "../api/client";
import { DEVICE_TYPE_LABELS, formatDate, formatDateTime, formatKw } from "../lib/format";
import { deviceStatusPill, verificationPill } from "../lib/status";
import { BarChart } from "./BarChart";
import { Banner } from "./ui/Banner";
import { Button } from "./ui/Button";
import { Card, CardHeader, StatTile } from "./ui/Card";
import { Skeleton } from "./ui/EmptyState";
import { Pill } from "./ui/Pill";
import { ConfirmSheet } from "./ui/Sheet";

export function deviceName(device: Device) {
  return `${device.manufacturer} ${device.model}`;
}

// the spec tiles differ by device type
function specTiles(device: Device): { label: string; value: string }[] {
  const rated = { label: "Rated power", value: formatKw(device.rated_power_kw) };
  if (device.device_type === "battery") {
    return [
      {
        label: "Battery charge",
        value: device.state_of_charge != null ? `${device.state_of_charge}%` : "-",
      },
      { label: "Capacity", value: `${device.energy_capacity_kwh} kWh` },
      rated,
    ];
  }
  if (device.device_type === "solar_array") {
    return [
      { label: "Peak output", value: formatKw(device.peak_output_kw ?? 0) },
      { label: "Panels", value: String(device.panel_count) },
      rated,
    ];
  }
  return [
    { label: "Max charge", value: formatKw(device.max_charge_kw ?? 0) },
    { label: "Bidirectional", value: device.is_bidirectional ? "Yes" : "No" },
    rated,
  ];
}

interface DeviceDetailProps {
  device: Device;
  onChange: (device: Device) => void;
}

export function DeviceDetail({ device, onChange }: DeviceDetailProps) {
  const [readings, setReadings] = useState<Reading[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmRetire, setConfirmRetire] = useState(false);

  useEffect(() => {
    setReadings(null);
    ownerApi
      .deviceReadings(device.serial_number)
      .then(setReadings)
      .catch(() => setReadings([]));
  }, [device.serial_number]);

  const retired = device.status === "retired";
  const approved = device.verification_status === "approved";
  const status = deviceStatusPill(device.status);
  const verification = verificationPill(device.verification_status);

  const toggle = async () => {
    setError(null);
    setBusy(true);
    try {
      onChange(await ownerApi.setDeviceStatus(device.serial_number, device.status === "online" ? "offline" : "online"));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not change the device status");
    } finally {
      setBusy(false);
    }
  };

  const retire = async () => {
    setError(null);
    setBusy(true);
    try {
      onChange(await ownerApi.retireDevice(device.serial_number));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not retire the device");
    } finally {
      setBusy(false);
      setConfirmRetire(false);
    }
  };

  // oldest to newest so the latest reading is the highlighted bar on the right
  const chartReadings = (readings ?? []).slice(0, 24).reverse();

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <div className="flex flex-col gap-2">
          <h2 className="text-[19px] font-semibold leading-6 tracking-[-0.01em]">{deviceName(device)}</h2>
          <p className="font-mono text-[13px] text-muted">{device.serial_number}</p>
          <div className="flex flex-wrap gap-2">
            <Pill tone={status.tone}>{status.label}</Pill>
            <Pill tone={verification.tone}>{verification.label}</Pill>
          </div>
          <p className="text-[13px] leading-[18px] text-muted">
            {DEVICE_TYPE_LABELS[device.device_type]} · {device.site_street} · installed{" "}
            {formatDate(device.install_date)}
            {device.portfolio_name ? ` · in ${device.portfolio_name}` : " · not enrolled"}
          </p>
        </div>

        {error && <Banner tone="err">{error}</Banner>}

        {!retired && (
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button
              variant="secondary"
              loading={busy && !confirmRetire}
              disabled={!approved}
              onClick={toggle}
            >
              {device.status === "online" ? "Turn off" : "Turn on"}
            </Button>
            <Button variant="danger" onClick={() => setConfirmRetire(true)}>
              Retire device
            </Button>
          </div>
        )}
        {!retired && !approved && (
          <p className="-mt-2 text-[13px] leading-[18px] text-muted">
            You can turn it on once an operator approves it.
          </p>
        )}
      </Card>

      <div className="grid grid-cols-3 gap-3">
        {specTiles(device).map((tile) => (
          <StatTile key={tile.label} label={tile.label} value={tile.value} />
        ))}
      </div>

      <Card>
        <CardHeader title="Readings" sub="Power at the end of each hour. Negative means the device drew power." />
        {readings === null ? (
          <Skeleton className="h-40" />
        ) : readings.length === 0 ? (
          <p className="text-muted">No readings yet. They show up after the device is dispatched in a market interval.</p>
        ) : (
          <>
            <BarChart
              caption={`Latest ${chartReadings.length} readings for ${deviceName(device)}, most recent ${formatKw(
                readings[0].power_kw
              )}`}
              bars={chartReadings.map((r) => ({
                key: r.reading_time,
                label: new Date(r.reading_time).toLocaleTimeString("en-US", { hour: "numeric" }),
                value: r.power_kw,
                title: `${formatDateTime(r.reading_time)}: ${formatKw(r.power_kw)}`,
              }))}
            />
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="text-[13px] leading-[18px] text-muted">
                    <th className="pb-2 pr-4 font-normal">Hour ending</th>
                    <th className="pb-2 pr-4 text-right font-normal">Power</th>
                    <th className="pb-2 pr-4 text-right font-normal">Energy</th>
                    <th className="hidden pb-2 text-right font-normal sm:table-cell">Interval</th>
                  </tr>
                </thead>
                <tbody>
                  {readings.slice(0, 10).map((r) => (
                    <tr key={r.reading_time} className="border-t border-border">
                      <td className="py-2.5 pr-4">{formatDateTime(r.reading_time)}</td>
                      <td className="tabular whitespace-nowrap py-2.5 pr-4 text-right">{formatKw(r.power_kw)}</td>
                      <td
                        className={`tabular whitespace-nowrap py-2.5 pr-4 text-right ${
                          r.energy_kwh < 0 ? "text-err-text" : ""
                        }`}
                      >
                        {r.energy_kwh.toFixed(2)} kWh
                      </td>
                      <td className="tabular hidden py-2.5 text-right sm:table-cell">#{r.interval_id}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Card>

      <Card>
        <CardHeader title="Verification" />
        {device.verification_status === "pending" ? (
          <p className="text-muted">Waiting for an operator to check the serial against the nameplate.</p>
        ) : (
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <Pill tone={verification.tone}>{verification.label}</Pill>
              {device.verified_on && (
                <span className="text-[13px] text-muted">{formatDateTime(device.verified_on)}</span>
              )}
            </div>
            {device.verification_notes && <p className="mt-1">"{device.verification_notes}"</p>}
          </div>
        )}
      </Card>

      <ConfirmSheet
        open={confirmRetire}
        title="Retire this device?"
        message={
          <>
            {deviceName(device)} leaves its portfolio and can't be turned back on. This can't be undone. Its
            readings and payment history are kept.
          </>
        }
        confirmLabel="Retire device"
        danger
        busy={busy}
        onConfirm={retire}
        onClose={() => setConfirmRetire(false)}
      />
    </div>
  );
}

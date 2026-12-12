import { useEffect, useState } from "react";
import { ApiError, verificationApi, type QueueDevice, type VerificationEntry } from "../api/client";
import { DEVICE_TYPE_LABELS, formatDate, formatDateTime, formatKw } from "../lib/format";
import { Banner } from "./ui/Banner";
import { Button } from "./ui/Button";
import { Card, CardHeader } from "./ui/Card";
import { TextAreaField } from "./ui/Field";
import { Pill } from "./ui/Pill";

export function queueDeviceName(device: QueueDevice) {
  return `${device.manufacturer} ${device.model}`;
}

function typeDetails(device: QueueDevice) {
  if (device.device_type === "battery") return `${device.energy_capacity_kwh} kWh capacity`;
  if (device.device_type === "solar_array") {
    return `${device.panel_count} panels, ${formatKw(device.peak_output_kw ?? 0)} peak`;
  }
  return `${formatKw(device.max_charge_kw ?? 0)} max charge, ${device.is_bidirectional ? "bidirectional" : "one-way"}`;
}

interface VerifyPanelProps {
  device: QueueDevice;
  canVerify: boolean;
  onDecided: (serial: string, result: "approved" | "rejected") => void;
  // on the phone page the buttons sit in a sticky bar at the bottom
  stickyActions?: boolean;
}

export function VerifyPanel({ device, canVerify, onDecided, stickyActions = false }: VerifyPanelProps) {
  const [history, setHistory] = useState<VerificationEntry[] | null>(null);
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState<"approved" | "rejected" | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setHistory(null);
    setNotes("");
    setError(null);
    verificationApi
      .history(device.serial_number)
      .then(setHistory)
      .catch(() => setHistory([]));
  }, [device.serial_number]);

  const decide = async (result: "approved" | "rejected") => {
    setError(null);
    setSaving(result);
    try {
      await verificationApi.record(device.serial_number, result, notes);
      onDecided(device.serial_number, result);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save the decision");
    } finally {
      setSaving(null);
    }
  };

  const specs: [string, string][] = [
    ["Type", DEVICE_TYPE_LABELS[device.device_type]],
    ["Serial", device.serial_number],
    ["Rated power", formatKw(device.rated_power_kw)],
    ["Details", typeDetails(device)],
    ["Installed", formatDate(device.install_date)],
    ["Owner", device.owner_name],
    ["Site", `${device.site_street}, ${device.site_city}`],
  ];

  const actions = canVerify && (
    <div
      className={
        stickyActions
          ? "fixed inset-x-0 bottom-[calc(49px+env(safe-area-inset-bottom))] z-20 flex gap-2 border-t border-border bg-surface px-4 py-3 md:static md:border-0 md:bg-transparent md:p-0 [&>*]:flex-1 md:[&>*]:flex-none"
          : "flex gap-2"
      }
    >
      <Button loading={saving === "approved"} disabled={saving !== null} onClick={() => decide("approved")}>
        Approve
      </Button>
      <Button
        variant="danger"
        loading={saving === "rejected"}
        disabled={saving !== null || !notes.trim()}
        onClick={() => decide("rejected")}
      >
        Reject
      </Button>
    </div>
  );

  return (
    <Card>
      <CardHeader title={queueDeviceName(device)} sub={device.verification_status === "rejected" ? "Rejected last time" : "Not checked yet"} />

      {!canVerify && stickyActions && (
        <Banner tone="neutral">View-only access. Ask a full-access operator to verify.</Banner>
      )}

      {device.same_model_serials.length > 0 && (
        <Banner tone="warn">
          Possible duplicate: this owner already has another {queueDeviceName(device)} (
          <span className="font-mono">{device.same_model_serials.join(", ")}</span>). Check the nameplate serial
          carefully.
        </Banner>
      )}

      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2">
        {specs.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-muted">{label}</dt>
            <dd className={label === "Serial" ? "font-mono" : ""}>{value}</dd>
          </div>
        ))}
      </dl>

      <div>
        <h3 className="mb-2 font-medium">Previous checks</h3>
        {history === null ? (
          <p className="text-muted">Loading...</p>
        ) : history.length === 0 ? (
          <p className="text-muted">Not checked yet.</p>
        ) : (
          <ul className="flex flex-col">
            {history.map((entry) => (
              <li key={entry.verification_id} className="flex flex-col gap-1 border-t border-border py-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Pill tone={entry.result === "approved" ? "ok" : "err"}>
                    {entry.result === "approved" ? "Approved" : "Rejected"}
                  </Pill>
                  <span className="text-[13px] text-muted">
                    {entry.operator_name} · {formatDateTime(entry.verified_on)}
                  </span>
                </div>
                {entry.notes && <p>"{entry.notes}"</p>}
              </li>
            ))}
          </ul>
        )}
      </div>

      {canVerify && (
        <>
          {error && <Banner tone="err">{error}</Banner>}
          <TextAreaField
            label="Notes"
            hint="Required to reject. Tell the owner what to fix."
            maxLength={200}
            rows={3}
            placeholder="Serial matches nameplate photo"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
          {actions}
        </>
      )}
    </Card>
  );
}

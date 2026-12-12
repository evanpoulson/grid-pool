import { useState, type FormEvent } from "react";
import {
  ApiError,
  operatorApi,
  type EnrollableDevice,
  type EnrollmentHistoryEntry,
  type PortfolioSummary,
} from "../api/client";
import { Banner } from "./ui/Banner";
import { Button } from "./ui/Button";
import { Card, CardHeader } from "./ui/Card";
import { EmptyState } from "./ui/EmptyState";
import { TextField } from "./ui/Field";
import { Pill } from "./ui/Pill";
import { ConfirmSheet, Sheet } from "./ui/Sheet";
import { DEVICE_TYPE_LABELS, formatDate, formatDateTime, formatKw } from "../lib/format";
import { deviceStatusPill } from "../lib/status";

interface PortfolioPanelProps {
  portfolio: PortfolioSummary;
  devices: EnrollableDevice[];
  canEdit: boolean;
  onChanged: (message: string) => void;
  onDeleted: (name: string) => void;
}

export function PortfolioPanel({
  portfolio,
  devices,
  canEdit,
  onChanged,
  onDeleted,
}: PortfolioPanelProps) {
  const [nameInput, setNameInput] = useState(portfolio.portfolio_name);
  const [renaming, setRenaming] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [shareInput, setShareInput] = useState("80");
  const [busySerial, setBusySerial] = useState<string | null>(null);
  const [moveTarget, setMoveTarget] = useState<EnrollableDevice | null>(null);
  const [removeTarget, setRemoveTarget] = useState<EnrollableDevice | null>(null);

  const [historySerial, setHistorySerial] = useState<string | null>(null);
  const [historyRows, setHistoryRows] = useState<EnrollmentHistoryEntry[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const [error, setError] = useState<string | null>(null);

  // Sync rename input when switching between portfolios
  const [lastId, setLastId] = useState(portfolio.portfolio_id);
  if (portfolio.portfolio_id !== lastId) {
    setLastId(portfolio.portfolio_id);
    setNameInput(portfolio.portfolio_name);
    setError(null);
  }

  const enrolledHere = devices.filter((d) => d.portfolio_id === portfolio.portfolio_id);
  const availableDevices = devices.filter((d) => d.portfolio_id !== portfolio.portfolio_id);

  const parseShare = () => {
    const val = Number(shareInput);
    if (Number.isNaN(val) || val < 0 || val > 100) {
      setError("Revenue share must be between 0 and 100%.");
      return null;
    }
    return val;
  };

  const handleRename = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = nameInput.trim();
    if (!trimmed) {
      setError("Portfolio name is required.");
      return;
    }
    setError(null);
    setRenaming(true);
    try {
      await operatorApi.renamePortfolio(portfolio.portfolio_id, trimmed);
      onChanged(`Renamed portfolio to "${trimmed}".`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not rename portfolio");
    } finally {
      setRenaming(false);
    }
  };

  const handleDelete = async () => {
    setError(null);
    setDeleting(true);
    try {
      await operatorApi.deletePortfolio(portfolio.portfolio_id);
      setConfirmDelete(false);
      onDeleted(portfolio.portfolio_name);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not delete portfolio");
      setConfirmDelete(false);
    } finally {
      setDeleting(false);
    }
  };

  const handleEnrollOrMove = async (device: EnrollableDevice) => {
    const share = parseShare();
    if (share === null) return;
    if (device.portfolio_id !== null) {
      setMoveTarget(device);
      return;
    }
    setError(null);
    setBusySerial(device.serial_number);
    try {
      await operatorApi.enrollDevice(device.serial_number, portfolio.portfolio_id, share);
      onChanged(`Enrolled ${device.serial_number} in ${portfolio.portfolio_name} at ${share}%.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not enroll device");
    } finally {
      setBusySerial(null);
    }
  };

  const confirmMove = async () => {
    if (!moveTarget) return;
    const share = parseShare();
    if (share === null) {
      setMoveTarget(null);
      return;
    }
    setError(null);
    setBusySerial(moveTarget.serial_number);
    try {
      await operatorApi.moveDevice(moveTarget.serial_number, portfolio.portfolio_id, share);
      const movedSerial = moveTarget.serial_number;
      setMoveTarget(null);
      onChanged(`Moved ${movedSerial} to ${portfolio.portfolio_name} at ${share}%.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not move device");
      setMoveTarget(null);
    } finally {
      setBusySerial(null);
    }
  };

  const confirmRemove = async () => {
    if (!removeTarget || !removeTarget.enrollment_id) return;
    setError(null);
    setBusySerial(removeTarget.serial_number);
    try {
      await operatorApi.endEnrollment(removeTarget.enrollment_id);
      const serial = removeTarget.serial_number;
      setRemoveTarget(null);
      onChanged(`Ended ${serial}'s enrollment in ${portfolio.portfolio_name}.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not remove device");
      setRemoveTarget(null);
    } finally {
      setBusySerial(null);
    }
  };

  const openHistory = async (serial: string) => {
    setHistorySerial(serial);
    setHistoryLoading(true);
    setHistoryRows([]);
    try {
      const rows = await operatorApi.enrollmentHistory(serial);
      setHistoryRows(rows);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load enrollment history");
    } finally {
      setHistoryLoading(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {error && <Banner tone="err">{error}</Banner>}

      <Card>
        <CardHeader
          title={portfolio.portfolio_name}
          sub={`Created ${formatDate(portfolio.created_date)} · Managed by ${portfolio.operator_name}`}
        />

        <dl className="grid grid-cols-2 gap-3 rounded-xl bg-field p-3 text-sm">
          <div>
            <dt className="text-[13px] text-muted">Online devices</dt>
            <dd className="tabular font-semibold">
              {portfolio.online_devices} of {portfolio.enrolled_devices} enrolled
            </dd>
          </div>
          <div>
            <dt className="text-[13px] text-muted">Exportable capacity</dt>
            <dd className="tabular font-semibold">{formatKw(portfolio.total_capacity_kw)}</dd>
          </div>
        </dl>

        {canEdit && (
          <form onSubmit={handleRename} className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1">
              <TextField
                label="Portfolio name"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                maxLength={60}
              />
            </div>
            <Button
              type="submit"
              variant="secondary"
              loading={renaming}
              disabled={nameInput.trim() === portfolio.portfolio_name}
            >
              Rename
            </Button>
          </form>
        )}

        {canEdit && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
            <p className="text-[13px] leading-[18px] text-muted">
              {portfolio.can_delete
                ? "This portfolio has never been used and can be deleted."
                : "Used portfolios are kept for audit history and can't be deleted."}
            </p>
            <Button
              variant="danger"
              disabled={!portfolio.can_delete}
              onClick={() => setConfirmDelete(true)}
            >
              Delete portfolio
            </Button>
          </div>
        )}
      </Card>

      <Card>
        <CardHeader
          title={`Enrolled devices (${enrolledHere.length})`}
          sub="Devices currently assigned to this portfolio"
        />
        {enrolledHere.length === 0 ? (
          <EmptyState
            icon="devices"
            title="No devices enrolled"
            text="Enroll an approved device below to give this portfolio capacity."
          />
        ) : (
          <ul className="divide-y divide-border">
            {enrolledHere.map((d) => {
              const statusInfo = deviceStatusPill(d.status);
              return (
                <li
                  key={d.serial_number}
                  className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">
                        {d.manufacturer} {d.model}
                      </span>
                      <Pill tone={statusInfo.tone}>{statusInfo.label}</Pill>
                    </div>
                    <p className="text-[13px] leading-[18px] text-muted">
                      {d.owner_name} · {DEVICE_TYPE_LABELS[d.device_type]} ·{" "}
                      <span className="tabular">{formatKw(d.rated_power_kw)}</span> ·{" "}
                      <span className="tabular">{d.revenue_share_pct ?? 0}% share</span>
                    </p>
                    <p className="font-mono text-[12px] text-muted">{d.serial_number}</p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <Button variant="quiet" onClick={() => openHistory(d.serial_number)}>
                      History
                    </Button>
                    {canEdit && (
                      <Button
                        variant="secondary"
                        loading={busySerial === d.serial_number}
                        onClick={() => setRemoveTarget(d)}
                      >
                        Remove
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {canEdit && (
        <Card>
          <CardHeader
            title="Enroll or move a device"
            sub="Only approved, non-retired devices can join a portfolio"
          />
          <div className="max-w-xs">
            <TextField
              label="Owner revenue share (%)"
              type="number"
              inputMode="decimal"
              min={0}
              max={100}
              step="0.5"
              value={shareInput}
              onChange={(e) => setShareInput(e.target.value)}
              hint="Percentage paid to the owner; GridPool keeps the rest."
            />
          </div>

          {availableDevices.length === 0 ? (
            <EmptyState
              icon="check"
              title="No other approved devices"
              text="Every approved device is already in this portfolio."
            />
          ) : (
            <ul className="divide-y divide-border">
              {availableDevices.map((d) => (
                <li
                  key={d.serial_number}
                  className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="font-medium">
                      {d.manufacturer} {d.model}
                    </p>
                    <p className="text-[13px] leading-[18px] text-muted">
                      {d.owner_name} ·{" "}
                      {d.portfolio_name ? `In ${d.portfolio_name}` : "Not enrolled"} ·{" "}
                      <span className="tabular">{formatKw(d.rated_power_kw)}</span>
                    </p>
                    <p className="font-mono text-[12px] text-muted">{d.serial_number}</p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <Button variant="quiet" onClick={() => openHistory(d.serial_number)}>
                      History
                    </Button>
                    <Button
                      variant="secondary"
                      loading={busySerial === d.serial_number}
                      onClick={() => handleEnrollOrMove(d)}
                    >
                      {d.portfolio_name ? "Move here" : "Enroll"}
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      <ConfirmSheet
        open={confirmDelete}
        title={`Delete ${portfolio.portfolio_name}?`}
        message="This removes the unused portfolio permanently."
        confirmLabel="Delete portfolio"
        danger
        busy={deleting}
        onConfirm={handleDelete}
        onClose={() => setConfirmDelete(false)}
      />

      <ConfirmSheet
        open={moveTarget !== null}
        title="Move device to this portfolio?"
        message={
          moveTarget ? (
            <>
              <span className="font-mono">{moveTarget.serial_number}</span> is currently in{" "}
              <span className="font-medium text-text">{moveTarget.portfolio_name}</span>. Moving it
              will close that enrollment and keep the old record in history, then enroll it in{" "}
              <span className="font-medium text-text">{portfolio.portfolio_name}</span> at{" "}
              {shareInput}%.
            </>
          ) : null
        }
        confirmLabel="Move device"
        busy={moveTarget !== null && busySerial === moveTarget.serial_number}
        onConfirm={confirmMove}
        onClose={() => setMoveTarget(null)}
      />

      <ConfirmSheet
        open={removeTarget !== null}
        title="Remove device from portfolio?"
        message={
          removeTarget ? (
            <>
              This closes <span className="font-mono">{removeTarget.serial_number}</span>'s active
              enrollment in{" "}
              <span className="font-medium text-text">{portfolio.portfolio_name}</span>. Past
              readings and payments stay intact.
            </>
          ) : null
        }
        confirmLabel="Remove device"
        danger
        busy={removeTarget !== null && busySerial === removeTarget.serial_number}
        onConfirm={confirmRemove}
        onClose={() => setRemoveTarget(null)}
      />

      <Sheet
        open={historySerial !== null}
        onClose={() => setHistorySerial(null)}
        title={`Enrollment history · ${historySerial ?? ""}`}
      >
        {historyLoading ? (
          <p className="text-sm text-muted">Loading history...</p>
        ) : historyRows.length === 0 ? (
          <p className="text-sm text-muted">This device has never been enrolled in a portfolio.</p>
        ) : (
          <ul className="divide-y divide-border">
            {historyRows.map((row) => (
              <li key={row.enrollment_id} className="flex items-start justify-between gap-3 py-3">
                <div>
                  <p className="font-medium">{row.portfolio_name}</p>
                  <p className="text-[13px] text-muted">
                    {formatDateTime(row.enrolled_at)} to{" "}
                    {row.ended_at ? formatDateTime(row.ended_at) : "Present"}
                  </p>
                </div>
                <div className="text-right">
                  <p className="tabular font-medium">{row.revenue_share_pct}%</p>
                  {row.ended_at === null && <Pill tone="ok">Active</Pill>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Sheet>
    </div>
  );
}

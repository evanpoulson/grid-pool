import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ApiError, ownerApi, type Device } from "../../api/client";
import { DeviceDetail, deviceName } from "../../components/DeviceDetail";
import { Banner } from "../../components/ui/Banner";
import { Button, ButtonLink } from "../../components/ui/Button";
import { DataTable, type Column } from "../../components/ui/DataTable";
import { EmptyState, Skeleton } from "../../components/ui/EmptyState";
import { PageHeader } from "../../components/ui/PageHeader";
import { Pill } from "../../components/ui/Pill";
import { Segmented } from "../../components/ui/Segmented";
import { DEVICE_TYPE_LABELS, formatKw } from "../../lib/format";
import { devicePill, deviceStatusPill, verificationPill } from "../../lib/status";

type Filter = "all" | "Online" | "Offline" | "Pending" | "Rejected" | "Retired";

function typeSummary(device: Device) {
  const type = DEVICE_TYPE_LABELS[device.device_type];
  if (device.device_type === "battery") {
    const soc = device.state_of_charge != null ? ` · ${device.state_of_charge}% charged` : "";
    return `${type} · ${device.energy_capacity_kwh} kWh${soc} · ${formatKw(device.rated_power_kw)}`;
  }
  if (device.device_type === "solar_array") {
    return `${type} · ${device.panel_count} panels · ${formatKw(device.peak_output_kw ?? 0)} peak`;
  }
  return `${type} · ${formatKw(device.max_charge_kw ?? 0)}${device.is_bidirectional ? " · bidirectional" : ""}`;
}

export function DevicesPage() {
  const navigate = useNavigate();
  const [devices, setDevices] = useState<Device[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [selected, setSelected] = useState<string | null>(null);
  const [toggling, setToggling] = useState<string | null>(null);

  useEffect(() => {
    ownerApi
      .devices()
      .then(setDevices)
      .catch((err) => setError(err instanceof ApiError ? err.message : "Could not load your devices"))
      .finally(() => setLoading(false));
  }, []);

  const replaceDevice = (updated: Device) => {
    setDevices((list) => list.map((d) => (d.serial_number === updated.serial_number ? updated : d)));
  };

  const handleToggle = async (device: Device) => {
    setError(null);
    setToggling(device.serial_number);
    try {
      replaceDevice(
        await ownerApi.setDeviceStatus(device.serial_number, device.status === "online" ? "offline" : "online")
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not change the device status");
    } finally {
      setToggling(null);
    }
  };

  // phones open the detail as its own page, bigger screens show the panel next to the table
  const openDevice = (device: Device) => {
    if (window.matchMedia("(min-width: 768px)").matches) {
      setSelected(device.serial_number === selected ? null : device.serial_number);
    } else {
      navigate(`/owner/devices/${encodeURIComponent(device.serial_number)}`);
    }
  };

  const visible = filter === "all" ? devices : devices.filter((d) => devicePill(d).label === filter);
  const rejected = devices.filter((d) => d.status !== "retired" && d.verification_status === "rejected");
  const siteCount = new Set(devices.map((d) => d.site_id)).size;
  const selectedDevice = devices.find((d) => d.serial_number === selected) ?? null;

  const columns: Column<Device>[] = [
    {
      key: "device",
      header: "Device",
      mobile: "title",
      render: (d) => deviceName(d),
      sub: (d) => <span className="font-mono">{d.serial_number}</span>,
    },
    { key: "type", header: "Type", mobile: "meta", wideOnly: true, render: (d) => typeSummary(d) },
    { key: "site", header: "Site", mobile: "meta", render: (d) => d.site_street },
    {
      key: "status",
      header: "Status",
      mobile: "hide",
      render: (d) => {
        const pill = deviceStatusPill(d.status);
        return <Pill tone={pill.tone}>{pill.label}</Pill>;
      },
    },
    {
      key: "verification",
      header: "Verification",
      mobile: "hide",
      render: (d) => {
        const pill = verificationPill(d.verification_status);
        return <Pill tone={pill.tone}>{pill.label}</Pill>;
      },
    },
    {
      key: "priority",
      header: "Status",
      mobile: "status",
      phoneOnly: true,
      render: (d) => {
        const pill = devicePill(d);
        return <Pill tone={pill.tone}>{pill.label}</Pill>;
      },
    },
    {
      key: "portfolio",
      header: "Portfolio",
      mobile: "hide",
      wideOnly: true,
      render: (d) =>
        d.status === "retired" ? "—" : (d.portfolio_name ?? <span className="text-muted">Not enrolled</span>),
    },
    {
      key: "action",
      header: "",
      mobile: "action",
      render: (d) =>
        d.status === "retired" ? (
          <span className="hidden text-muted md:inline">—</span>
        ) : (
          <Button
            variant="secondary"
            full
            className="md:w-auto"
            disabled={d.verification_status !== "approved"}
            loading={toggling === d.serial_number}
            title={d.verification_status !== "approved" ? "Waiting for an operator to approve it" : undefined}
            onClick={(e) => {
              e.stopPropagation();
              void handleToggle(d);
            }}
          >
            {d.status === "online" ? "Turn off" : "Turn on"}
          </Button>
        ),
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Devices"
        sub={
          loading
            ? " "
            : `${devices.length} ${devices.length === 1 ? "device" : "devices"} across ${siteCount} ${
                siteCount === 1 ? "site" : "sites"
              }`
        }
        actions={
          <ButtonLink to="/owner/devices/new" icon="plus">
            Register device
          </ButtonLink>
        }
      />

      {rejected.map((d) => (
        <Banner key={d.serial_number} tone="err">
          <span className="font-medium">{deviceName(d)} was rejected.</span>{" "}
          {d.verification_notes ? `The operator said: “${d.verification_notes}”` : ""}
        </Banner>
      ))}
      {error && <Banner tone="err">{error}</Banner>}

      <Segmented
        label="Filter devices"
        value={filter}
        onChange={setFilter}
        options={[
          { value: "all", label: "All" },
          { value: "Online", label: "Online" },
          { value: "Offline", label: "Offline" },
          { value: "Pending", label: "Pending" },
          { value: "Rejected", label: "Rejected" },
          { value: "Retired", label: "Retired" },
        ]}
      />

      {loading ? (
        <Skeleton className="h-64 rounded-card" />
      ) : (
        <div className={`grid items-start gap-4 ${selectedDevice ? "xl:grid-cols-[minmax(0,1fr)_400px]" : ""}`}>
          <DataTable
            caption="Your devices"
            columns={
              // with the panel open there's only room for the key columns
              selectedDevice ? columns.filter((c) => !["type", "site", "portfolio"].includes(c.key)) : columns
            }
            rows={visible}
            rowKey={(d) => d.serial_number}
            onRowClick={openDevice}
            isSelected={(d) => d.serial_number === selected}
            empty={
              <EmptyState
                icon="devices"
                title={devices.length === 0 ? "No devices yet" : "Nothing matches this filter"}
                text={
                  devices.length === 0
                    ? "Register a battery, solar array or EV charger to get started."
                    : "Try another filter."
                }
                action={
                  devices.length === 0 ? (
                    <ButtonLink to="/owner/devices/new" icon="plus">
                      Register device
                    </ButtonLink>
                  ) : undefined
                }
              />
            }
          />
          {selectedDevice && (
            <div className="hidden md:block">
              <div className="mb-3 flex justify-end">
                <Button variant="quiet" icon="x" onClick={() => setSelected(null)}>
                  Close
                </Button>
              </div>
              <DeviceDetail device={selectedDevice} onChange={replaceDevice} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

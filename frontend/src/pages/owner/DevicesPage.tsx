import { useEffect, useState, type FormEvent } from "react";
import {
  ApiError,
  ownerApi,
  type Device,
  type DeviceType,
  type NewDevicePayload,
  type Reading,
  type Site,
} from "../../api/client";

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

function formatTime(value: string) {
  return new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

function ReadingsList({ serial }: { serial: string }) {
  const [readings, setReadings] = useState<Reading[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    ownerApi
      .deviceReadings(serial)
      .then(setReadings)
      .catch((err) => setError(err instanceof ApiError ? err.message : "Could not load readings"));
  }, [serial]);

  if (error) return <p className="mt-2 text-xs text-red-700">{error}</p>;
  if (readings === null) return <p className="mt-2 text-xs text-slate-500">Loading readings...</p>;
  if (readings.length === 0) {
    return (
      <p className="mt-2 text-xs text-slate-500">
        No readings yet. They show up after the device is dispatched in a market interval.
      </p>
    );
  }

  return (
    <div className="mt-2 overflow-x-auto">
      <table className="w-full text-left text-xs">
        <thead className="text-slate-500">
          <tr>
            <th className="py-1 pr-4 font-medium">Interval</th>
            <th className="py-1 pr-4 font-medium">Reading time</th>
            <th className="py-1 pr-4 text-right font-medium">Power (kW)</th>
            <th className="py-1 text-right font-medium">Energy (kWh)</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 text-slate-700">
          {readings.map((r) => (
            <tr key={r.reading_time}>
              <td className="py-1 pr-4">
                #{r.interval_id} · {formatTime(r.interval_start)}
              </td>
              <td className="py-1 pr-4">{formatTime(r.reading_time)}</td>
              <td className="py-1 pr-4 text-right">{r.power_kw}</td>
              <td className={`py-1 text-right ${r.energy_kwh < 0 ? "text-red-700" : ""}`}>
                {r.energy_kwh}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-1 text-xs text-slate-500">
        Positive values are energy sent to the grid, negative values are energy the device drew.
      </p>
    </div>
  );
}

const inputClass = "mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm";
const labelClass = "block text-sm font-medium text-slate-700";

function RegisterDeviceForm({ onRegistered }: { onRegistered: (device: Device) => void }) {
  const [sites, setSites] = useState<Site[]>([]);
  const [deviceType, setDeviceType] = useState<DeviceType>("battery");
  const [serial, setSerial] = useState("");
  const [manufacturer, setManufacturer] = useState("");
  const [model, setModel] = useState("");
  const [ratedPower, setRatedPower] = useState("");
  const [installDate, setInstallDate] = useState("");
  const [siteId, setSiteId] = useState("");

  const [capacity, setCapacity] = useState("");
  const [stateOfCharge, setStateOfCharge] = useState("");
  const [panelCount, setPanelCount] = useState("");
  const [peakOutput, setPeakOutput] = useState("");
  const [maxCharge, setMaxCharge] = useState("");
  const [bidirectional, setBidirectional] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    ownerApi.sites().then((data) => {
      setSites(data);
      if (data.length > 0) setSiteId(String(data[0].site_id));
    });
  }, []);

  const cleanSerial = serial.replace(/\s+/g, "").toUpperCase();

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const payload: NewDevicePayload = {
      device_type: deviceType,
      serial_number: serial,
      manufacturer,
      model,
      rated_power_kw: Number(ratedPower),
      install_date: installDate,
      site_id: Number(siteId),
    };
    if (deviceType === "battery") {
      payload.energy_capacity_kwh = Number(capacity);
      if (stateOfCharge !== "") payload.state_of_charge = Number(stateOfCharge);
    } else if (deviceType === "solar_array") {
      payload.panel_count = Number(panelCount);
      payload.peak_output_kw = Number(peakOutput);
    } else {
      payload.max_charge_kw = Number(maxCharge);
      payload.is_bidirectional = bidirectional;
    }

    setSaving(true);
    try {
      const device = await ownerApi.registerDevice(payload);
      onRegistered(device);
      setSerial("");
      setManufacturer("");
      setModel("");
      setRatedPower("");
      setCapacity("");
      setStateOfCharge("");
      setPanelCount("");
      setPeakOutput("");
      setMaxCharge("");
      setBidirectional(false);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not register device");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="text-base font-semibold text-slate-900">Register a device</h2>
      <p className="mt-1 text-sm text-slate-600">
        New devices start offline until an operator checks the serial against the nameplate.
      </p>

      {error && (
        <div role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-4 space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="device-type" className={labelClass}>
              Device type
            </label>
            <select
              id="device-type"
              value={deviceType}
              onChange={(e) => setDeviceType(e.target.value as DeviceType)}
              className={`${inputClass} bg-white`}
            >
              <option value="battery">Battery</option>
              <option value="solar_array">Solar array</option>
              <option value="ev_charger">EV charger</option>
            </select>
          </div>
          <div>
            <label htmlFor="device-site" className={labelClass}>
              Site
            </label>
            <select
              id="device-site"
              required
              value={siteId}
              onChange={(e) => setSiteId(e.target.value)}
              className={`${inputClass} bg-white`}
            >
              {sites.map((site) => (
                <option key={site.site_id} value={site.site_id}>
                  {site.street}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="device-serial" className={labelClass}>
            Serial number
          </label>
          <input
            id="device-serial"
            required
            placeholder="TSL-PW3-004417"
            value={serial}
            onChange={(e) => setSerial(e.target.value)}
            className={`${inputClass} font-mono`}
          />
          {cleanSerial && cleanSerial !== serial && (
            <p className="mt-1 text-xs text-slate-500">
              Saved as <span className="font-mono">{cleanSerial}</span>
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="device-manufacturer" className={labelClass}>
              Manufacturer
            </label>
            <input
              id="device-manufacturer"
              required
              value={manufacturer}
              onChange={(e) => setManufacturer(e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="device-model" className={labelClass}>
              Model
            </label>
            <input
              id="device-model"
              required
              value={model}
              onChange={(e) => setModel(e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="device-power" className={labelClass}>
              Rated power (kW)
            </label>
            <input
              id="device-power"
              type="number"
              step="0.01"
              min="0.01"
              required
              value={ratedPower}
              onChange={(e) => setRatedPower(e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="device-install" className={labelClass}>
              Install date
            </label>
            <input
              id="device-install"
              type="date"
              required
              value={installDate}
              onChange={(e) => setInstallDate(e.target.value)}
              className={inputClass}
            />
          </div>
        </div>

        {deviceType === "battery" && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="battery-capacity" className={labelClass}>
                Energy capacity (kWh)
              </label>
              <input
                id="battery-capacity"
                type="number"
                step="0.01"
                min="0.01"
                required
                value={capacity}
                onChange={(e) => setCapacity(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="battery-soc" className={labelClass}>
                State of charge % (optional)
              </label>
              <input
                id="battery-soc"
                type="number"
                min="0"
                max="100"
                value={stateOfCharge}
                onChange={(e) => setStateOfCharge(e.target.value)}
                className={inputClass}
              />
            </div>
          </div>
        )}

        {deviceType === "solar_array" && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="solar-panels" className={labelClass}>
                Panel count
              </label>
              <input
                id="solar-panels"
                type="number"
                min="1"
                required
                value={panelCount}
                onChange={(e) => setPanelCount(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="solar-peak" className={labelClass}>
                Peak output (kW)
              </label>
              <input
                id="solar-peak"
                type="number"
                step="0.01"
                min="0.01"
                required
                value={peakOutput}
                onChange={(e) => setPeakOutput(e.target.value)}
                className={inputClass}
              />
            </div>
          </div>
        )}

        {deviceType === "ev_charger" && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="ev-max" className={labelClass}>
                Max charge rate (kW)
              </label>
              <input
                id="ev-max"
                type="number"
                step="0.01"
                min="0.01"
                required
                value={maxCharge}
                onChange={(e) => setMaxCharge(e.target.value)}
                className={inputClass}
              />
            </div>
            <label className="flex items-center gap-2 self-end pb-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={bidirectional}
                onChange={(e) => setBidirectional(e.target.checked)}
              />
              Bidirectional (can send power back to the grid)
            </label>
          </div>
        )}

        <button
          type="submit"
          disabled={saving}
          className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
        >
          {saving ? "Registering..." : "Register device"}
        </button>
      </form>
    </section>
  );
}

export function DevicesPage() {
  const [devices, setDevices] = useState<Device[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [openReadings, setOpenReadings] = useState<string | null>(null);

  useEffect(() => {
    ownerApi
      .devices()
      .then(setDevices)
      .catch((err) => setError(err instanceof ApiError ? err.message : "Could not load devices"))
      .finally(() => setLoading(false));
  }, []);

  const replaceDevice = (updated: Device) => {
    setDevices(devices.map((d) => (d.serial_number === updated.serial_number ? updated : d)));
  };

  const handleToggleStatus = async (device: Device) => {
    setError(null);
    try {
      const next = device.status === "online" ? "offline" : "online";
      replaceDevice(await ownerApi.setDeviceStatus(device.serial_number, next));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not change device status");
    }
  };

  const handleRetire = async (device: Device) => {
    const confirmed = window.confirm(
      `Retire ${device.serial_number}? It will leave its portfolio and can't be switched back on. Its readings and payment history are kept.`
    );
    if (!confirmed) return;
    setError(null);
    try {
      replaceDevice(await ownerApi.retireDevice(device.serial_number));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not retire device");
    }
  };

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
              <li
                key={device.serial_number}
                className={`py-4 text-sm ${device.status === "retired" ? "opacity-60" : ""}`}
              >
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
                <button
                  type="button"
                  onClick={() =>
                    setOpenReadings(
                      openReadings === device.serial_number ? null : device.serial_number
                    )
                  }
                  className="mt-2 text-xs font-medium text-slate-600 hover:underline"
                >
                  {openReadings === device.serial_number ? "Hide readings" : "Show readings"}
                </button>
                {openReadings === device.serial_number && (
                  <ReadingsList serial={device.serial_number} />
                )}
                {device.status !== "retired" && (
                  <div className="mt-2 flex gap-3">
                    <button
                      type="button"
                      onClick={() => handleToggleStatus(device)}
                      className="text-xs font-medium text-emerald-700 hover:underline"
                    >
                      {device.status === "online" ? "Switch offline" : "Switch online"}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRetire(device)}
                      className="text-xs font-medium text-red-600 hover:underline"
                    >
                      Retire
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <RegisterDeviceForm onRegistered={(device) => setDevices([...devices, device])} />
    </div>
  );
}

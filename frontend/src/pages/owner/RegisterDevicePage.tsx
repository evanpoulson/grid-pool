import { useEffect, useRef, useState, type FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ApiError, ownerApi, type DeviceType, type NewDevicePayload, type Site } from "../../api/client";
import { Banner } from "../../components/ui/Banner";
import { Button, ButtonLink } from "../../components/ui/Button";
import { Card, CardHeader } from "../../components/ui/Card";
import { SelectField, TextField } from "../../components/ui/Field";
import { Icon, type IconName } from "../../components/ui/Icon";
import { PageHeader } from "../../components/ui/PageHeader";

const TYPES: { value: DeviceType; label: string; icon: IconName; hint: string }[] = [
  { value: "battery", label: "Battery", icon: "battery", hint: "Home battery like a Powerwall" },
  { value: "solar_array", label: "Solar array", icon: "solar", hint: "Rooftop or ground panels" },
  { value: "ev_charger", label: "EV charger", icon: "ev", hint: "Level 2 home charger" },
];

// same rule the API uses: 6 to 30 letters, numbers or dashes, with at least one number
function checkSerial(serial: string) {
  if (!/^[A-Z0-9-]{6,30}$/.test(serial) || !/\d/.test(serial)) {
    return "Use 6 to 30 letters, numbers or dashes with at least one number, like TSL-PW3-004417";
  }
  return undefined;
}

function checkDate(input: HTMLInputElement) {
  const v = input.validity;
  if (v.badInput) return "That isn't a real date";
  if (v.rangeOverflow) return "Install date can't be in the future";
  if (v.rangeUnderflow) return "Install date should be 1990 or later";
  return undefined;
}

// placeholder examples that change with the device type (real models from the seed data)
const EXAMPLES: Record<DeviceType, { manufacturer: string; model: string; serial: string; power: string }> = {
  battery: { manufacturer: "Tesla", model: "Powerwall 3", serial: "TSL-PW3-004417", power: "11.5" },
  solar_array: { manufacturer: "Canadian Solar", model: "HiKu6 array", serial: "CSI-HK6-118820", power: "6.4" },
  ev_charger: { manufacturer: "ChargePoint", model: "Home Flex", serial: "CPT-HF-660174", power: "11.5" },
};

export function RegisterDevicePage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [sites, setSites] = useState<Site[]>([]);

  const [deviceType, setDeviceType] = useState<DeviceType>("battery");
  const [serial, setSerial] = useState("");
  const [manufacturer, setManufacturer] = useState("");
  const [model, setModel] = useState("");
  const [ratedPower, setRatedPower] = useState("");
  const [installDate, setInstallDate] = useState("");
  const [dateError, setDateError] = useState<string | undefined>();
  const [serialTouched, setSerialTouched] = useState(false);
  const [siteId, setSiteId] = useState("");
  const [capacity, setCapacity] = useState("");
  const [stateOfCharge, setStateOfCharge] = useState("");
  const [panelCount, setPanelCount] = useState("");
  const [peakOutput, setPeakOutput] = useState("");
  const [maxCharge, setMaxCharge] = useState("");
  const [bidirectional, setBidirectional] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const errorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    ownerApi.sites().then((data) => {
      setSites(data);
      // "Add device here" on the sites page passes the site along
      const fromLink = data.find((s) => String(s.site_id) === params.get("site"));
      setSiteId(String((fromLink ?? data[0])?.site_id ?? ""));
    });
  }, [params]);

  const cleanSerial = serial.replace(/\s+/g, "").toUpperCase();
  const today = new Date().toLocaleDateString("en-CA");
  // only complain once they've left the field or tried to submit
  const serialError = serialTouched && serial ? checkSerial(cleanSerial) : undefined;
  const example = EXAMPLES[deviceType];

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (checkSerial(cleanSerial)) {
      setSerialTouched(true);
      document.getElementById("device-serial")?.focus();
      return;
    }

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
      await ownerApi.registerDevice(payload);
      navigate("/owner/devices");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not register the device");
      errorRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-6 pb-20 md:pb-0">
      <div>
        <ButtonLink to="/owner/devices" variant="quiet" icon="chevronLeft" className="-ml-3">
          Devices
        </ButtonLink>
      </div>
      <PageHeader title="Register a device" />

      <div ref={errorRef}>{error && <Banner tone="err">{error}</Banner>}</div>

      <form id="register-device-form" onSubmit={handleSubmit} className="flex max-w-[760px] flex-col gap-4">
        <fieldset>
          <legend className="mb-3 text-sm font-medium">What are you adding?</legend>
          <div role="radiogroup" aria-label="Device type" className="grid gap-3 sm:grid-cols-3">
            {TYPES.map((type) => {
              const selected = deviceType === type.value;
              return (
                <button
                  key={type.value}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setDeviceType(type.value)}
                  className={`flex min-h-11 items-center gap-3 rounded-card border bg-surface p-4 text-left transition duration-150 sm:flex-col sm:items-start ${
                    selected ? "border-2 border-accent" : "border-border hover:bg-field/50"
                  }`}
                >
                  <span
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                      selected ? "bg-accent text-on-accent" : "bg-field text-muted"
                    }`}
                  >
                    <Icon name={type.icon} />
                  </span>
                  <span>
                    <span className="block font-semibold">{type.label}</span>
                    <span className="block text-[13px] leading-[18px] text-muted">{type.hint}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </fieldset>

        <Card>
          <CardHeader title="Device details" />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label="Manufacturer"
              required
              placeholder={example.manufacturer}
              value={manufacturer}
              onChange={(e) => setManufacturer(e.target.value)}
            />
            <TextField
              label="Model"
              required
              placeholder={example.model}
              value={model}
              onChange={(e) => setModel(e.target.value)}
            />
          </div>
          <TextField
            id="device-serial"
            label="Serial number"
            required
            autoCapitalize="characters"
            autoComplete="off"
            placeholder={example.serial}
            className="font-mono"
            hint={cleanSerial && cleanSerial !== serial ? `Saved as ${cleanSerial}` : "Exactly as it's printed on the nameplate"}
            error={serialError}
            value={serial}
            onChange={(e) => setSerial(e.target.value)}
            onBlur={() => setSerialTouched(true)}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField label="Site" required value={siteId} onChange={(e) => setSiteId(e.target.value)}>
              {sites.map((site) => (
                <option key={site.site_id} value={site.site_id}>
                  {site.street}, {site.city}
                </option>
              ))}
            </SelectField>
            <TextField
              label="Install date"
              type="date"
              required
              // a max date keeps the year box to 4 digits so typing moves on to the month
              min="1990-01-01"
              max={today}
              hint="Between 1990 and today"
              error={dateError}
              value={installDate}
              onChange={(e) => {
                setInstallDate(e.target.value);
                setDateError(checkDate(e.target));
              }}
              // the browser leaves the value empty for half-typed dates, so check again on the way out
              onBlur={(e) => setDateError(checkDate(e.target))}
            />
          </div>
          <TextField
            label="Rated power (kW)"
            type="number"
            inputMode="decimal"
            step="0.01"
            min="0.01"
            required
            placeholder={example.power}
            value={ratedPower}
            onChange={(e) => setRatedPower(e.target.value)}
          />
        </Card>

        <Card>
          <CardHeader title={TYPES.find((t) => t.value === deviceType)?.label ?? ""} />
          {deviceType === "battery" && (
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                label="Capacity (kWh)"
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0.01"
                required
                placeholder="13.5"
                value={capacity}
                onChange={(e) => setCapacity(e.target.value)}
              />
              <TextField
                label="Current charge % (optional)"
                type="number"
                inputMode="numeric"
                min="0"
                max="100"
                placeholder="80"
                value={stateOfCharge}
                onChange={(e) => setStateOfCharge(e.target.value)}
              />
            </div>
          )}
          {deviceType === "solar_array" && (
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                label="Panel count"
                type="number"
                inputMode="numeric"
                min="1"
                required
                placeholder="16"
                value={panelCount}
                onChange={(e) => setPanelCount(e.target.value)}
              />
              <TextField
                label="Peak output (kW)"
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0.01"
                required
                placeholder="6.4"
                value={peakOutput}
                onChange={(e) => setPeakOutput(e.target.value)}
              />
            </div>
          )}
          {deviceType === "ev_charger" && (
            <div className="flex flex-col gap-4">
              <TextField
                label="Max charge rate (kW)"
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0.01"
                required
                placeholder="11.5"
                value={maxCharge}
                onChange={(e) => setMaxCharge(e.target.value)}
              />
              <label className="flex min-h-11 cursor-pointer items-center justify-between gap-4">
                <span>
                  <span className="block font-medium">Bidirectional</span>
                  <span className="block text-[13px] leading-[18px] text-muted">
                    Can send power back to the grid
                  </span>
                </span>
                <span className="relative inline-flex">
                  <input
                    type="checkbox"
                    role="switch"
                    checked={bidirectional}
                    onChange={(e) => setBidirectional(e.target.checked)}
                    className="peer sr-only"
                  />
                  <span className="h-[31px] w-[51px] rounded-full bg-field-border transition peer-checked:bg-accent peer-focus-visible:outline-2 peer-focus-visible:outline-accent" />
                  <span className="absolute left-0.5 top-0.5 h-[27px] w-[27px] rounded-full bg-white transition peer-checked:translate-x-5" />
                </span>
              </label>
            </div>
          )}
        </Card>

        <Banner tone="info">
          New devices start offline. An operator checks the details before the device can join a portfolio.
        </Banner>

        <div className="fixed inset-x-0 bottom-[calc(49px+env(safe-area-inset-bottom))] z-20 border-t border-border bg-surface px-4 py-3 md:static md:border-0 md:bg-transparent md:p-0">
          <Button type="submit" full loading={saving} className="md:w-auto">
            Register device
          </Button>
        </div>
      </form>
    </div>
  );
}

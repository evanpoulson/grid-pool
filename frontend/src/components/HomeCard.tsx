import { Link } from "react-router-dom";
import type { Device, Dispatch, Site } from "../api/client";
import { formatKw } from "../lib/format";
import { devicePill, type PillInfo } from "../lib/status";
import { HomeScene, type SceneDevice } from "./HomeScene";
import { ButtonLink } from "./ui/Button";
import { Pill } from "./ui/Pill";

interface HomeCardProps {
  sites: Site[];
  siteId: number | null;
  onSiteChange: (siteId: number) => void;
  devices: Device[];
  // dispatch rows for the interval that's running right now (status "active")
  activeDispatches: Dispatch[];
}

const isActive = (d: Device) => d.status === "online" && d.verification_status === "approved";

// one device of each type gets drawn; prefer one that's working
function pick(devices: Device[], type: Device["device_type"]) {
  const ofType = devices.filter((d) => d.device_type === type);
  return ofType.find(isActive) ?? ofType[0];
}

function readoutPill(device: Device, dispatch: Dispatch | undefined): PillInfo {
  if (dispatch && isActive(device)) {
    if (dispatch.command === "curtail") return { tone: "neutral", label: "Paused" };
    if (dispatch.command === "discharge") return { tone: "info", label: `Discharging ${formatKw(dispatch.target_kw)}` };
    return { tone: "info", label: `Charging ${formatKw(dispatch.target_kw)}` };
  }
  return devicePill(device);
}

export function HomeCard({ sites, siteId, onSiteChange, devices, activeDispatches }: HomeCardProps) {
  const siteDevices = devices.filter((d) => d.site_id === siteId && d.status !== "retired");
  const solar = pick(siteDevices, "solar_array");
  const battery = pick(siteDevices, "battery");
  const ev = pick(siteDevices, "ev_charger");
  const drawn = [solar, battery, ev].filter((d): d is Device => d !== undefined);

  const dispatchFor = (d?: Device) => activeDispatches.find((x) => d && x.serial_number === d.serial_number);
  // only devices actually dispatched in the running interval get a flow line
  const sceneDevice = (d?: Device): SceneDevice | undefined =>
    d && { active: isActive(d), flowing: isActive(d) && dispatchFor(d)?.command === "discharge" };

  const evDispatch = dispatchFor(ev);
  const anyActive = drawn.some(isActive);
  const sending = drawn.some((d) => sceneDevice(d)?.flowing);
  const rejected = drawn.find((d) => d.verification_status === "rejected");

  let headline: string;
  let detail: string | null = null;
  if (drawn.length === 0) {
    headline = "No devices yet";
    detail = "Add a battery, solar array or EV charger and it shows up here.";
  } else if (sending) {
    headline = "Sending to the grid";
    detail = "GridPool has dispatched your devices for this interval.";
  } else if (drawn.every((d) => d.verification_status === "pending")) {
    headline = "Waiting for verification";
    detail = "An operator checks new devices against their nameplate before they can join a portfolio.";
  } else if (rejected && !anyActive) {
    headline = "A device needs attention";
    detail = rejected.verification_notes ? `Operator note: "${rejected.verification_notes}"` : null;
  } else if (!anyActive) {
    headline = "Your devices are off";
    detail = "Switch them back on from Devices.";
  } else {
    headline = "Idle";
    detail = "Ready for the next dispatch.";
  }

  const sentences = drawn.map((d) => {
    const pill = readoutPill(d, dispatchFor(d));
    const soc = d.device_type === "battery" && d.state_of_charge != null ? `, ${d.state_of_charge}% charged` : "";
    return `${d.manufacturer} ${d.model}${soc}: ${pill.label.toLowerCase()}`;
  });
  const sceneLabel = drawn.length === 0 ? "A home with no devices yet" : `${headline}. ${sentences.join(". ")}.`;

  return (
    <section className="flex flex-col gap-5 rounded-hero border border-border bg-surface p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[19px] font-semibold leading-6 tracking-[-0.01em]">Your home</h2>
        {sites.length > 1 && (
          <select
            aria-label="Site"
            value={siteId ?? ""}
            onChange={(e) => onSiteChange(Number(e.target.value))}
            className="h-11 max-w-full rounded-[10px] border border-field-border bg-field-bg px-3 text-[15px]"
          >
            {sites.map((s) => (
              <option key={s.site_id} value={s.site_id}>
                {s.street}, {s.city}
              </option>
            ))}
          </select>
        )}
      </div>

      <div className="flex flex-col gap-5 lg:flex-row lg:items-center">
        <div
          className={`rounded-[14px] p-3 lg:w-[58%] lg:max-w-[560px] ${
            anyActive ? "bg-accent-soft" : "bg-field"
          }`}
        >
          <HomeScene
            solar={sceneDevice(solar)}
            battery={battery && { ...sceneDevice(battery)!, soc: battery.state_of_charge }}
            ev={ev && { ...sceneDevice(ev)!, curtailed: isActive(ev) && evDispatch?.command === "curtail" }}
            label={sceneLabel}
          />
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <div>
            <p className="text-[19px] font-semibold leading-6">{headline}</p>
            {detail && <p className="mt-1 text-muted">{detail}</p>}
          </div>

          {drawn.length === 0 ? (
            <div>
              <ButtonLink to="/owner/devices/new" icon="plus">
                Add your first device
              </ButtonLink>
            </div>
          ) : (
            <ul className="flex flex-col">
              {drawn.map((d) => {
                const pill = readoutPill(d, dispatchFor(d));
                return (
                  <li key={d.serial_number} className="flex items-center justify-between gap-3 border-t border-border py-0.5">
                    <Link
                      to={`/owner/devices/${encodeURIComponent(d.serial_number)}`}
                      className="flex min-h-11 min-w-0 flex-col justify-center hover:underline"
                    >
                      <span className="block truncate font-medium">
                        {d.manufacturer} {d.model}
                      </span>
                      {d.device_type === "battery" && d.state_of_charge != null && (
                        <span className="block text-[13px] leading-[18px] text-muted">
                          {d.state_of_charge}% charged
                        </span>
                      )}
                    </Link>
                    <Pill tone={pill.tone}>{pill.label}</Pill>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}

// number and date formats from design.md section 7

const money = new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD", currencyDisplay: "narrowSymbol" });

export function formatMoney(value: number) {
  return money.format(value);
}

export function formatKw(value: number) {
  return `${value.toFixed(1)} kW`;
}

export function formatKwh(value: number) {
  return `${value.toFixed(1)} kWh`;
}

export function formatPrice(value: number) {
  return `$${value.toFixed(2)}/MWh`;
}

// Dec 9, 7:10 PM
export function formatDateTime(value: string) {
  return new Date(value).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

// Dec 9, 2026 (dates without a time, read as local so they don't shift a day)
export function formatDate(value: string) {
  const [y, m, d] = value.slice(0, 10).split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

// Dec 9, 5:00 to 6:00 PM
export function formatInterval(start: string, end: string) {
  const s = new Date(start);
  const e = new Date(end);
  const day = s.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const time = (d: Date, withPeriod: boolean) =>
    d
      .toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })
      .replace(withPeriod ? "" : / ?[AP]M$/, "");
  const samePeriod = s.getHours() < 12 === e.getHours() < 12;
  return `${day}, ${time(s, !samePeriod)} to ${time(e, true)}`;
}

export const PAYOUT_LABELS = {
  e_transfer: "e-Transfer",
  direct_deposit: "Direct deposit",
  cheque: "Cheque",
} as const;

export const DEVICE_TYPE_LABELS = {
  battery: "Battery",
  solar_array: "Solar array",
  ev_charger: "EV charger",
} as const;

export interface UserProfile {
  user_id: number;
  email: string;
  first_name: string;
  last_name: string;
  role: "owner" | "operator";
  access_level?: "view_only" | "full" | null;
  job_title?: string | null;
  payout_method?: "direct_deposit" | "e_transfer" | "cheque" | null;
  phones: string[];
}

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export const SESSION_EXPIRED = "gridpool:session-expired";

// FastAPI's 422 messages don't say which field they're about, so add it
function validationMessage(error: { loc?: (string | number)[]; msg: string }) {
  const field = error.loc?.[error.loc.length - 1];
  const msg = error.msg.replace(/^Value error, /, "");
  if (typeof field !== "string" || field === "body") return msg;
  const label = field.replace(/_kw$/, " (kW)").replace(/_kwh$/, " (kWh)").replace(/_/g, " ");
  return `${label.charAt(0).toUpperCase()}${label.slice(1)}: ${msg.charAt(0).toLowerCase()}${msg.slice(1)}`;
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  let res: Response;
  try {
    res = await fetch(path, {
      ...init,
      headers,
      credentials: "include",
    });
  } catch {
    throw new ApiError(0, "Can't reach the GridPool server. Check that the backend is running and try again.");
  }

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    let gotJson = false;
    try {
      const data = await res.json();
      if (typeof data?.detail === "string") {
        message = data.detail;
      } else if (Array.isArray(data?.detail) && data.detail[0]?.msg) {
        message = validationMessage(data.detail[0]);
      }
      gotJson = true;
    } catch {
      // keep default status message
    }
    // the Vite proxy answers with a bare 5xx when the backend isn't running
    if (res.status >= 500 && !gotJson) {
      message = "Can't reach the GridPool server. Check that the backend is running and try again.";
    }
    // a session that ran out mid-use (login and signup handle their own 401s)
    if (res.status === 401 && !path.startsWith("/api/auth/") && path !== "/api/me") {
      window.dispatchEvent(new Event(SESSION_EXPIRED));
    }
    throw new ApiError(res.status, message);
  }

  if (res.status === 204) {
    return undefined as T;
  }
  return res.json() as Promise<T>;
}

export interface OwnerSignupPayload {
  email: string;
  password: string;
  first_name: string;
  last_name: string;
  payout_method: "direct_deposit" | "e_transfer" | "cheque";
  phone_number?: string;
  site: {
    site_type: "residential" | "commercial";
    street: string;
    city: string;
    postal_code: string;
  };
}

export const authApi = {
  me: () => apiFetch<UserProfile>("/api/me"),
  loginOwner: (email: string, password: string) =>
    apiFetch<{ user: UserProfile }>("/api/auth/owner/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  loginOperator: (email: string, password: string) =>
    apiFetch<{ user: UserProfile }>("/api/auth/operator/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  signupOwner: (payload: OwnerSignupPayload) =>
    apiFetch<{ user: UserProfile; site_id: number }>("/api/auth/owner/signup", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  logout: () => apiFetch<{ ok: boolean }>("/api/auth/logout", { method: "POST" }),
  updateProfile: (payload: { email?: string; first_name?: string; last_name?: string }) =>
    apiFetch<UserProfile>("/api/me", {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  addPhone: (phone_number: string) =>
    apiFetch<{ phones: string[] }>("/api/me/phones", {
      method: "POST",
      body: JSON.stringify({ phone_number }),
    }),
  deletePhone: (phone_number: string) =>
    apiFetch<{ phones: string[] }>(`/api/me/phones/${encodeURIComponent(phone_number)}`, {
      method: "DELETE",
    }),
  deactivate: () => apiFetch<{ ok: boolean }>("/api/me/deactivate", { method: "POST" }),
};

export type PayoutMethod = "direct_deposit" | "e_transfer" | "cheque";

export interface Site {
  site_id: number;
  site_type: "residential" | "commercial";
  street: string;
  city: string;
  postal_code: string;
  device_count: number;
}

export interface NewSitePayload {
  site_type: "residential" | "commercial";
  street: string;
  city: string;
  postal_code: string;
}

export const ownerApi = {
  sites: () => apiFetch<Site[]>("/api/owner/sites"),
  addSite: (payload: NewSitePayload) =>
    apiFetch<Site>("/api/owner/sites", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  deleteSite: (siteId: number) =>
    apiFetch<{ ok: boolean }>(`/api/owner/sites/${siteId}`, { method: "DELETE" }),
  devices: () => apiFetch<Device[]>("/api/owner/devices"),
  registerDevice: (payload: NewDevicePayload) =>
    apiFetch<Device>("/api/owner/devices", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  setDeviceStatus: (serial: string, status: "online" | "offline") =>
    apiFetch<Device>(`/api/owner/devices/${encodeURIComponent(serial)}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    }),
  retireDevice: (serial: string) =>
    apiFetch<Device>(`/api/owner/devices/${encodeURIComponent(serial)}/retire`, {
      method: "POST",
    }),
  deviceReadings: (serial: string) =>
    apiFetch<Reading[]>(`/api/owner/devices/${encodeURIComponent(serial)}/readings`),
  dispatches: (days?: number) =>
    apiFetch<Dispatch[]>(`/api/owner/dispatches${days ? `?days=${days}` : ""}`),
  payments: () => apiFetch<{ payments: Payment[]; totals: EarningsTotals }>("/api/owner/payments"),
  paymentTrace: (paymentId: number) => apiFetch<PaymentTrace>(`/api/owner/payments/${paymentId}/trace`),
  updatePayoutMethod: (payout_method: PayoutMethod) =>
    apiFetch<{ payout_method: PayoutMethod }>("/api/owner/payout-method", {
      method: "PATCH",
      body: JSON.stringify({ payout_method }),
    }),
};

export type DeviceType = "battery" | "solar_array" | "ev_charger";

export interface Device {
  serial_number: string;
  manufacturer: string;
  model: string;
  rated_power_kw: number;
  install_date: string;
  status: "online" | "offline" | "retired";
  site_id: number;
  site_street: string;
  device_type: DeviceType;
  energy_capacity_kwh: number | null;
  state_of_charge: number | null;
  panel_count: number | null;
  peak_output_kw: number | null;
  max_charge_kw: number | null;
  is_bidirectional: boolean | null;
  verification_status: "pending" | "approved" | "rejected";
  verification_notes: string | null;
  verified_on: string | null;
  portfolio_name: string | null;
}

export interface Reading {
  reading_time: string;
  power_kw: number;
  energy_kwh: number;
  interval_id: number;
  interval_start: string;
  interval_end: string;
}

export interface Dispatch {
  interval_id: number;
  start_time: string;
  end_time: string;
  interval_status: "upcoming" | "active" | "cleared" | "settled";
  pool_price: number | null;
  serial_number: string;
  manufacturer: string;
  model: string;
  site_street: string;
  command: "charge" | "discharge" | "curtail";
  target_kw: number;
  // null until the interval has readings
  delivered_kwh: number | null;
}

export interface Payment {
  payment_id: number;
  amount: number;
  status: "pending" | "paid" | "failed";
  paid_on: string | null;
  settlement_id: number;
  settled_on: string;
  interval_id: number;
  start_time: string;
  end_time: string;
  pool_price: number;
  portfolio_name: string;
}

export interface EarningsTotals {
  payments: number;
  paid: number;
  pending: number;
}

export interface PaymentTrace extends Payment {
  portfolio_id: number;
  devices: {
    serial_number: string;
    manufacturer: string;
    model: string;
    energy_kwh: number;
    revenue_share_pct: number;
    amount: number;
  }[];
}

export interface NewDevicePayload {
  device_type: DeviceType;
  serial_number: string;
  manufacturer: string;
  model: string;
  rated_power_kw: number;
  install_date: string;
  site_id: number;
  energy_capacity_kwh?: number;
  state_of_charge?: number;
  panel_count?: number;
  peak_output_kw?: number;
  max_charge_kw?: number;
  is_bidirectional?: boolean;
}

export interface QueueDevice {
  serial_number: string;
  manufacturer: string;
  model: string;
  rated_power_kw: number;
  install_date: string;
  status: "online" | "offline";
  site_street: string;
  site_city: string;
  owner_id: number;
  owner_name: string;
  device_type: DeviceType;
  energy_capacity_kwh: number | null;
  panel_count: number | null;
  peak_output_kw: number | null;
  max_charge_kw: number | null;
  is_bidirectional: boolean | null;
  verification_status: "pending" | "rejected";
  verification_notes: string | null;
  verified_on: string | null;
  same_model_serials: string[];
}

export interface VerificationEntry {
  verification_id: number;
  verified_on: string;
  result: "approved" | "rejected";
  notes: string | null;
  operator_name: string;
}

export const verificationApi = {
  queue: () => apiFetch<QueueDevice[]>("/api/operator/verifications/queue"),
  history: (serial: string) =>
    apiFetch<VerificationEntry[]>(
      `/api/operator/devices/${encodeURIComponent(serial)}/verifications`
    ),
  record: (serial_number: string, result: "approved" | "rejected", notes: string) =>
    apiFetch<VerificationEntry>("/api/operator/verifications", {
      method: "POST",
      body: JSON.stringify({ serial_number, result, notes }),
    }),
};

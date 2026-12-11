import type { Tone } from "../components/ui/Pill";

// one place that decides which pill to show (design.md section 3)

export interface PillInfo {
  tone: Tone;
  label: string;
}

interface DeviceLike {
  status: "online" | "offline" | "retired";
  verification_status: "pending" | "approved" | "rejected";
}

// for places that only have room for one pill: retired > rejected > pending > online/offline
export function devicePill(device: DeviceLike): PillInfo {
  if (device.status === "retired") return { tone: "neutral", label: "Retired" };
  if (device.verification_status === "rejected") return { tone: "err", label: "Rejected" };
  if (device.verification_status === "pending") return { tone: "warn", label: "Pending" };
  return device.status === "online"
    ? { tone: "ok", label: "Online" }
    : { tone: "neutral", label: "Offline" };
}

export function deviceStatusPill(status: DeviceLike["status"]): PillInfo {
  if (status === "online") return { tone: "ok", label: "Online" };
  if (status === "retired") return { tone: "neutral", label: "Retired" };
  return { tone: "neutral", label: "Offline" };
}

export function verificationPill(result: DeviceLike["verification_status"]): PillInfo {
  if (result === "approved") return { tone: "ok", label: "Approved" };
  if (result === "rejected") return { tone: "err", label: "Rejected" };
  return { tone: "warn", label: "Pending" };
}

export function paymentPill(status: "pending" | "paid" | "failed"): PillInfo {
  if (status === "paid") return { tone: "ok", label: "Paid" };
  if (status === "failed") return { tone: "err", label: "Failed" };
  return { tone: "warn", label: "Pending" };
}

export function intervalPill(status: "upcoming" | "active" | "cleared" | "settled"): PillInfo {
  if (status === "active") return { tone: "info", label: "Active" };
  if (status === "cleared") return { tone: "info", label: "Cleared" };
  if (status === "settled") return { tone: "ok", label: "Settled" };
  return { tone: "neutral", label: "Upcoming" };
}

export function commandPill(command: "charge" | "discharge" | "curtail"): PillInfo {
  if (command === "curtail") return { tone: "neutral", label: "Curtail" };
  if (command === "charge") return { tone: "info", label: "Charge" };
  return { tone: "info", label: "Discharge" };
}

export function accessPill(level: "view_only" | "full"): PillInfo {
  return level === "full" ? { tone: "ok", label: "Full access" } : { tone: "neutral", label: "View only" };
}

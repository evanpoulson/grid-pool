import type { ReactNode } from "react";
import { Icon, type IconName } from "./Icon";

type BannerTone = "info" | "warn" | "err" | "ok" | "neutral";

const STYLES: Record<BannerTone, { box: string; icon: IconName }> = {
  info: { box: "bg-info-bg text-info-text", icon: "info" },
  warn: { box: "bg-warn-bg text-warn-text", icon: "warning" },
  err: { box: "bg-err-bg text-err-text", icon: "alert" },
  ok: { box: "bg-ok-bg text-ok-text", icon: "check" },
  neutral: { box: "bg-neutral-bg text-text", icon: "info" },
};

export function Banner({ tone = "info", children }: { tone?: BannerTone; children: ReactNode }) {
  return (
    <div
      role={tone === "err" ? "alert" : "status"}
      className={`flex items-start gap-2.5 rounded-xl px-4 py-3 text-sm leading-5 ${STYLES[tone].box}`}
    >
      <Icon name={STYLES[tone].icon} size={18} className="mt-px" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

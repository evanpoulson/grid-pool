import type { ReactNode } from "react";

export type Tone = "ok" | "warn" | "err" | "info" | "neutral";

const TONES: Record<Tone, { box: string; dot: string }> = {
  ok: { box: "bg-ok-bg text-ok-text", dot: "bg-ok-dot" },
  warn: { box: "bg-warn-bg text-warn-text", dot: "bg-warn-dot" },
  err: { box: "bg-err-bg text-err-text", dot: "bg-err-dot" },
  info: { box: "bg-info-bg text-info-text", dot: "bg-info-dot" },
  neutral: { box: "bg-neutral-bg text-neutral-text", dot: "bg-neutral-text" },
};

export function Pill({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[13px] font-medium leading-[18px] ${TONES[tone].box}`}
    >
      <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${TONES[tone].dot}`} />
      {children}
    </span>
  );
}

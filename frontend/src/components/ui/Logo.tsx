export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden="true" className="shrink-0">
      <rect x="1" y="1" width="26" height="26" rx="8" className="fill-accent" />
      <path d="M15.5 6 9 15.5h5l-1.5 6.5L19 12.5h-5z" className="fill-on-accent" />
    </svg>
  );
}

export function Logo() {
  return (
    <span className="flex items-center gap-2.5">
      <LogoMark />
      <span className="text-[19px] font-semibold leading-6 tracking-[-0.01em]">GridPool</span>
    </span>
  );
}

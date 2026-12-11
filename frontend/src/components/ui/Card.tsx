import type { HTMLAttributes, ReactNode } from "react";

export function Card({ className = "", children, ...rest }: HTMLAttributes<HTMLElement>) {
  return (
    <section
      className={`flex flex-col gap-4 rounded-card border border-border bg-surface p-4 md:p-6 ${className}`}
      {...rest}
    >
      {children}
    </section>
  );
}

interface CardHeaderProps {
  title: ReactNode;
  sub?: ReactNode;
  action?: ReactNode;
}

export function CardHeader({ title, sub, action }: CardHeaderProps) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <h2 className="text-[19px] font-semibold leading-6 tracking-[-0.01em]">{title}</h2>
        {sub && <p className="mt-0.5 text-[13px] leading-[18px] text-muted">{sub}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

interface StatTileProps {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  loading?: boolean;
}

export function StatTile({ label, value, sub, loading = false }: StatTileProps) {
  return (
    <div className="flex flex-col gap-1 rounded-card border border-border bg-surface p-4 md:p-5">
      <span className="text-[13px] leading-[18px] text-muted">{label}</span>
      {loading ? (
        <span className="gp-skeleton my-1 h-7 w-24 rounded-lg bg-field" />
      ) : (
        <span className="tabular text-2xl font-semibold leading-7 tracking-[-0.01em] md:text-[28px] md:leading-8">
          {value}
        </span>
      )}
      {sub && <span className="text-[13px] leading-[18px] text-muted">{sub}</span>}
    </div>
  );
}

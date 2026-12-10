import type { ReactNode } from "react";

interface PageHeaderProps {
  title: string;
  eyebrow?: ReactNode;
  sub?: ReactNode;
  actions?: ReactNode;
}

// on phones the actions drop under the title and stretch to full width
export function PageHeader({ title, eyebrow, sub, actions }: PageHeaderProps) {
  return (
    <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0">
        {eyebrow && <p className="text-[13px] leading-[18px] text-muted">{eyebrow}</p>}
        <h1 className="text-[28px] font-bold leading-[34px] tracking-[-0.02em] md:text-[34px] md:leading-10">
          {title}
        </h1>
        {sub && <p className="mt-1 text-muted">{sub}</p>}
      </div>
      {actions && (
        <div className="flex gap-2 [&>*]:flex-1 md:shrink-0 md:[&>*]:flex-none">{actions}</div>
      )}
    </header>
  );
}

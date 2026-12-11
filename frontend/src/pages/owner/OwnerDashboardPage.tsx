export function OwnerDashboardPage() {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-[28px] font-bold leading-[34px] tracking-[-0.02em] md:text-[34px] md:leading-10">Owner Overview</h1>
      <div className="rounded-card border border-dashed border-field-border bg-surface p-6 text-muted">
        Track A stub: show earnings summary from <code>OWNER_EARNINGS</code>, recent dispatch
        instructions, and device status overview.
      </div>
    </div>
  );
}

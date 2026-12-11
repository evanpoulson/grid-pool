export function ReportsPage() {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-[28px] font-bold leading-[34px] tracking-[-0.02em] md:text-[34px] md:leading-10">Fleet & Revenue Reports</h1>
      <div className="rounded-card border border-dashed border-field-border bg-surface p-6 text-muted">
        Track B stub: fleet capacity (<code>PORTFOLIO_CAPACITY</code>), portfolio dispatch history
        (offered vs. delivered), and settlement revenue vs. owner payouts vs. GridPool fee.
      </div>
    </div>
  );
}

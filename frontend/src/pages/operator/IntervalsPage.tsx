export function IntervalsPage() {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-[28px] font-bold leading-[34px] tracking-[-0.02em] md:text-[34px] md:leading-10">Dispatch Intervals</h1>
      <div className="rounded-card border border-dashed border-field-border bg-surface p-6 text-muted">
        Track B stub: open intervals, run <code>prepare_offer</code>, edit offer price, run{" "}
        <code>dispatch_portfolio</code>, simulate interval readings, enter pool price, and run{" "}
        <code>settle_interval</code>.
      </div>
    </div>
  );
}

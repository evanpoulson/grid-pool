export function OperatorPaymentsPage() {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-[28px] font-bold leading-[34px] tracking-[-0.02em] md:text-[34px] md:leading-10">Owner Payouts</h1>
      <div className="rounded-card border border-dashed border-field-border bg-surface p-6 text-muted">
        Track B stub: list pending and paid owner payments and mark pending payments as paid (
        <code>/api/operator/payments</code>).
      </div>
    </div>
  );
}

export function OperatorPaymentsPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-slate-900">Owner Payouts</h1>
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-600">
        Track B stub: list pending and paid owner payments and mark pending payments as paid (
        <code>/api/operator/payments</code>).
      </div>
    </div>
  );
}

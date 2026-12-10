export function PaymentsPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-slate-900">Payments & Earnings</h1>
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-600">
        Track A stub: list pending/paid payments, update payout method, and trace any payment back
        to its readings and pool price (<code>/api/owner/payments</code>).
      </div>
    </div>
  );
}

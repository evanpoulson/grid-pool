import { useState, type FormEvent } from "react";
import { ApiError, ownerApi, type PayoutMethod } from "../../api/client";
import { useAuth } from "../../context/AuthContext";

export function PaymentsPage() {
  const { user, setUser } = useAuth();
  const [payoutMethod, setPayoutMethod] = useState<PayoutMethod>(
    user?.payout_method ?? "e_transfer"
  );
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!user) return null;

  const handleSavePayout = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    try {
      const res = await ownerApi.updatePayoutMethod(payoutMethod);
      setUser({ ...user, payout_method: res.payout_method });
      setMessage("Payout method updated.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not update payout method");
    }
  };

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-slate-900">Payments & Earnings</h1>

      {message && (
        <div className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{message}</div>
      )}
      {error && (
        <div role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-base font-semibold text-slate-900">Payout method</h2>
        <p className="mt-1 text-sm text-slate-600">How GridPool sends you your share of earnings.</p>
        <form onSubmit={handleSavePayout} className="mt-3 flex flex-col gap-2 sm:flex-row">
          <select
            aria-label="Payout method"
            value={payoutMethod}
            onChange={(e) => setPayoutMethod(e.target.value as PayoutMethod)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm sm:w-56"
          >
            <option value="e_transfer">e-Transfer</option>
            <option value="direct_deposit">Direct Deposit</option>
            <option value="cheque">Cheque</option>
          </select>
          <button
            type="submit"
            disabled={payoutMethod === user.payout_method}
            className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            Save
          </button>
        </form>
      </section>

      <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-600">
        Track A stub: list pending/paid payments and trace any payment back to its readings and
        pool price (<code>/api/owner/payments</code>).
      </div>
    </div>
  );
}

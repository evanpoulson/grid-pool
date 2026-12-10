import { Link, Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export function LandingPage() {
  const { user, loading } = useAuth();

  if (!loading && user) {
    return <Navigate to={user.role === "owner" ? "/owner" : "/operator"} replace />;
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-4 py-10">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
          Alberta Virtual Power Plant
        </p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900">GridPool</h1>
        <p className="mt-2 text-sm text-slate-600">
          Pool home batteries, solar arrays, and EV chargers into wholesale market offers, dispatch
          them per interval, and track every payout back to device readings.
        </p>

        <div className="mt-6 grid gap-3">
          <Link
            to="/login/owner"
            className="block w-full rounded-xl bg-emerald-600 px-4 py-3 text-center text-sm font-semibold text-white hover:bg-emerald-700"
          >
            Owner Log In
          </Link>
          <Link
            to="/signup/owner"
            className="block w-full rounded-xl border border-emerald-600 px-4 py-3 text-center text-sm font-semibold text-emerald-700 hover:bg-emerald-50"
          >
            Sign Up as an Owner
          </Link>
          <Link
            to="/login/operator"
            className="block w-full rounded-xl border border-slate-300 px-4 py-3 text-center text-sm font-semibold text-slate-700 hover:bg-slate-100"
          >
            Operator Log In
          </Link>
        </div>

        <details className="mt-6 rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
          <summary className="cursor-pointer font-medium text-slate-800">
            Seeded demo accounts (password: password123)
          </summary>
          <ul className="mt-2 space-y-1">
            <li>
              <span className="font-medium">Operator (full):</span> priya.sandhu@example.com
            </li>
            <li>
              <span className="font-medium">Operator (view-only):</span> hannah.becker@example.com
            </li>
            <li>
              <span className="font-medium">Owner:</span> mei.tanaka@example.com
            </li>
            <li>
              <span className="font-medium">Owner:</span> daniel.okafor@example.com
            </li>
          </ul>
        </details>
      </div>
    </main>
  );
}

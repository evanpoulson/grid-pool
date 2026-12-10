import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ApiError } from "../api/client";
import { useAuth } from "../context/AuthContext";

export function OwnerSignupPage() {
  const { signupOwner } = useAuth();
  const navigate = useNavigate();

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [payoutMethod, setPayoutMethod] = useState<"direct_deposit" | "e_transfer" | "cheque">(
    "e_transfer"
  );
  const [siteType, setSiteType] = useState<"residential" | "commercial">("residential");
  const [street, setStreet] = useState("");
  const [city, setCity] = useState("Calgary");
  const [postalCode, setPostalCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await signupOwner({
        first_name: firstName,
        last_name: lastName,
        email,
        password,
        payout_method: payoutMethod,
        phone_number: phoneNumber || undefined,
        site: {
          site_type: siteType,
          street,
          city,
          postal_code: postalCode,
        },
      });
      navigate("/owner");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not create account");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="mx-auto max-w-lg px-4 py-8">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <Link to="/" className="text-xs font-medium text-slate-500 hover:text-slate-800">
          Back to GridPool
        </Link>
        <h1 className="mt-2 text-2xl font-bold text-slate-900">Owner Sign Up</h1>
        <p className="mt-1 text-sm text-slate-600">
          Your account and first site are registered together.
        </p>

        {error && (
          <div role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="first-name" className="block text-sm font-medium text-slate-700">
                First name
              </label>
              <input
                id="first-name"
                required
                autoComplete="given-name"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="last-name" className="block text-sm font-medium text-slate-700">
                Last name
              </label>
              <input
                id="last-name"
                required
                autoComplete="family-name"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label htmlFor="signup-email" className="block text-sm font-medium text-slate-700">
              Email
            </label>
            <input
              id="signup-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="signup-password" className="block text-sm font-medium text-slate-700">
              Password (min 6 chars)
            </label>
            <input
              id="signup-password"
              type="password"
              minLength={6}
              required
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="signup-phone" className="block text-sm font-medium text-slate-700">
                Phone (optional)
              </label>
              <input
                id="signup-phone"
                type="tel"
                autoComplete="tel"
                placeholder="403-555-0199"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="payout-method" className="block text-sm font-medium text-slate-700">
                Payout method
              </label>
              <select
                id="payout-method"
                value={payoutMethod}
                onChange={(e) =>
                  setPayoutMethod(e.target.value as "direct_deposit" | "e_transfer" | "cheque")
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="e_transfer">e-Transfer</option>
                <option value="direct_deposit">Direct Deposit</option>
                <option value="cheque">Cheque</option>
              </select>
            </div>
          </div>

          <fieldset className="space-y-3 rounded-xl border border-slate-200 p-4">
            <legend className="px-1 text-sm font-semibold text-slate-800">First Site</legend>

            <div>
              <label htmlFor="site-type" className="block text-sm font-medium text-slate-700">
                Site type
              </label>
              <select
                id="site-type"
                value={siteType}
                onChange={(e) => setSiteType(e.target.value as "residential" | "commercial")}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="residential">Residential</option>
                <option value="commercial">Commercial</option>
              </select>
            </div>

            <div>
              <label htmlFor="site-street" className="block text-sm font-medium text-slate-700">
                Street address
              </label>
              <input
                id="site-street"
                required
                autoComplete="street-address"
                placeholder="702 Juniper Bend NE"
                value={street}
                onChange={(e) => setStreet(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="site-city" className="block text-sm font-medium text-slate-700">
                  City
                </label>
                <input
                  id="site-city"
                  required
                  autoComplete="address-level2"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="site-postal" className="block text-sm font-medium text-slate-700">
                  Postal code
                </label>
                <input
                  id="site-postal"
                  required
                  autoComplete="postal-code"
                  placeholder="T3J 1K8"
                  value={postalCode}
                  onChange={(e) => setPostalCode(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase"
                />
              </div>
            </div>
          </fieldset>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            {submitting ? "Creating account..." : "Create Owner Account"}
          </button>
        </form>
      </div>
    </main>
  );
}

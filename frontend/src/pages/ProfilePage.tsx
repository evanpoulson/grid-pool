import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { ApiError, authApi } from "../api/client";
import { useAuth } from "../context/AuthContext";

export function ProfilePage() {
  const { user, setUser } = useAuth();
  const navigate = useNavigate();

  const [firstName, setFirstName] = useState(user?.first_name ?? "");
  const [lastName, setLastName] = useState(user?.last_name ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [newPhone, setNewPhone] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!user) return null;

  const handleProfileSave = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    try {
      const updated = await authApi.updateProfile({
        first_name: firstName,
        last_name: lastName,
        email,
      });
      setUser(updated);
      setMessage("Profile saved.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not update profile");
    }
  };

  const handleAddPhone = async (e: FormEvent) => {
    e.preventDefault();
    if (!newPhone.trim()) return;
    setError(null);
    try {
      const res = await authApi.addPhone(newPhone.trim());
      setUser({ ...user, phones: res.phones });
      setNewPhone("");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not add phone number");
    }
  };

  const handleRemovePhone = async (phone: string) => {
    setError(null);
    try {
      const res = await authApi.deletePhone(phone);
      setUser({ ...user, phones: res.phones });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not remove phone number");
    }
  };

  const handleDeactivate = async () => {
    const confirmed = window.confirm(
      "Deactivate your account? Your history stays in the database, and any active owner devices will be retired."
    );
    if (!confirmed) return;

    try {
      await authApi.deactivate();
      setUser(null);
      navigate("/");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not deactivate account");
    }
  };

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <h1 className="text-2xl font-bold text-slate-900">Profile & Account</h1>

      {message && (
        <div className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{message}</div>
      )}
      {error && (
        <div role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-base font-semibold text-slate-900">Contact details</h2>
        <form onSubmit={handleProfileSave} className="mt-4 space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="profile-first" className="block text-sm font-medium text-slate-700">
                First name
              </label>
              <input
                id="profile-first"
                required
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="profile-last" className="block text-sm font-medium text-slate-700">
                Last name
              </label>
              <input
                id="profile-last"
                required
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label htmlFor="profile-email" className="block text-sm font-medium text-slate-700">
              Email
            </label>
            <input
              id="profile-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <button
            type="submit"
            className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            Save changes
          </button>
        </form>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-base font-semibold text-slate-900">Phone numbers</h2>
        <ul className="mt-3 divide-y divide-slate-100">
          {user.phones.length === 0 ? (
            <li className="py-2 text-sm text-slate-500">No phone numbers added yet.</li>
          ) : (
            user.phones.map((phone) => (
              <li key={phone} className="flex items-center justify-between py-2 text-sm">
                <span>{phone}</span>
                <button
                  type="button"
                  onClick={() => handleRemovePhone(phone)}
                  className="text-xs font-medium text-red-600 hover:underline"
                >
                  Remove
                </button>
              </li>
            ))
          )}
        </ul>

        <form onSubmit={handleAddPhone} className="mt-3 flex gap-2">
          <input
            type="tel"
            aria-label="New phone number"
            placeholder="403-555-0199"
            value={newPhone}
            onChange={(e) => setNewPhone(e.target.value)}
            className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
          >
            Add
          </button>
        </form>
      </section>

      <section className="rounded-2xl border border-red-200 bg-white p-5">
        <h2 className="text-base font-semibold text-red-700">Deactivate account</h2>
        <p className="mt-1 text-sm text-slate-600">
          Your account is turned off rather than deleted so payment and telemetry history stays
          intact.
        </p>
        <button
          type="button"
          onClick={handleDeactivate}
          className="mt-3 rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
        >
          Deactivate account
        </button>
      </section>
    </div>
  );
}

import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { ApiError, authApi, ownerApi, type PayoutMethod } from "../api/client";
import { Banner } from "../components/ui/Banner";
import { Button } from "../components/ui/Button";
import { Card, CardHeader } from "../components/ui/Card";
import { TextField } from "../components/ui/Field";
import { PageHeader } from "../components/ui/PageHeader";
import { Segmented } from "../components/ui/Segmented";
import { Sheet } from "../components/ui/Sheet";
import { useAuth } from "../context/AuthContext";

export function ProfilePage() {
  const { user, setUser } = useAuth();
  const navigate = useNavigate();

  const [firstName, setFirstName] = useState(user?.first_name ?? "");
  const [lastName, setLastName] = useState(user?.last_name ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [newPhone, setNewPhone] = useState("");
  const [payoutMethod, setPayoutMethod] = useState<PayoutMethod>(user?.payout_method ?? "e_transfer");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState<"details" | "phone" | "payout" | null>(null);

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [deactivating, setDeactivating] = useState(false);

  if (!user) return null;

  const run = async (what: "details" | "phone" | "payout", action: () => Promise<void>, fallback: string) => {
    setError(null);
    setMessage(null);
    setSaving(what);
    try {
      await action();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : fallback);
    } finally {
      setSaving(null);
    }
  };

  const handleProfileSave = (e: FormEvent) => {
    e.preventDefault();
    void run(
      "details",
      async () => {
        const updated = await authApi.updateProfile({ first_name: firstName, last_name: lastName, email });
        setUser(updated);
        setMessage("Your details are saved.");
      },
      "Could not save your details"
    );
  };

  const handleAddPhone = (e: FormEvent) => {
    e.preventDefault();
    if (!newPhone.trim()) return;
    void run(
      "phone",
      async () => {
        const res = await authApi.addPhone(newPhone.trim());
        setUser({ ...user, phones: res.phones });
        setNewPhone("");
      },
      "Could not add that phone number"
    );
  };

  const handleRemovePhone = (phone: string) => {
    void run(
      "phone",
      async () => {
        const res = await authApi.deletePhone(phone);
        setUser({ ...user, phones: res.phones });
      },
      "Could not remove that phone number"
    );
  };

  const handleSavePayout = () => {
    void run(
      "payout",
      async () => {
        const res = await ownerApi.updatePayoutMethod(payoutMethod);
        setUser({ ...user, payout_method: res.payout_method });
        setMessage("Payout method saved.");
      },
      "Could not save your payout method"
    );
  };

  const handleDeactivate = async () => {
    setDeactivating(true);
    try {
      await authApi.deactivate();
      setUser(null);
      navigate("/");
    } catch (err) {
      setConfirmOpen(false);
      setError(err instanceof ApiError ? err.message : "Could not deactivate your account");
    } finally {
      setDeactivating(false);
    }
  };

  const isOwner = user.role === "owner";

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Profile" sub={`${user.first_name} ${user.last_name} · ${user.email}`} />

      {message && <Banner tone="ok">{message}</Banner>}
      {error && <Banner tone="err">{error}</Banner>}

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Your details" />
          <form onSubmit={handleProfileSave} className="flex flex-col gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                label="First name"
                required
                autoComplete="given-name"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
              />
              <TextField
                label="Last name"
                required
                autoComplete="family-name"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
              />
            </div>
            <TextField
              label="Email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <div>
              <Button type="submit" loading={saving === "details"}>
                Save changes
              </Button>
            </div>
          </form>
        </Card>

        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader title="Phone numbers" />
            {user.phones.length === 0 ? (
              <p className="text-muted">No phone numbers yet.</p>
            ) : (
              <ul className="-my-1 flex flex-col">
                {user.phones.map((phone) => (
                  <li
                    key={phone}
                    className="flex items-center justify-between border-b border-border py-1 last:border-0"
                  >
                    <span className="tabular">{phone}</span>
                    <Button variant="quiet" onClick={() => handleRemovePhone(phone)}>
                      Remove
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            <form onSubmit={handleAddPhone} className="flex items-end gap-2">
              <div className="flex-1">
                <TextField
                  label="Add a phone number"
                  type="tel"
                  autoComplete="tel"
                  placeholder="403-555-0199"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                />
              </div>
              <Button type="submit" variant="secondary" loading={saving === "phone"}>
                Add
              </Button>
            </form>
          </Card>

          {isOwner && (
            <Card>
              <CardHeader title="Payout method" sub="How GridPool sends you your share of earnings." />
              <Segmented
                label="Payout method"
                value={payoutMethod}
                onChange={setPayoutMethod}
                options={[
                  { value: "e_transfer", label: "e-Transfer" },
                  { value: "direct_deposit", label: "Direct deposit" },
                  { value: "cheque", label: "Cheque" },
                ]}
              />
              <div>
                <Button
                  onClick={handleSavePayout}
                  loading={saving === "payout"}
                  disabled={payoutMethod === user.payout_method}
                >
                  Save payout method
                </Button>
              </div>
            </Card>
          )}
        </div>
      </div>

      <Card className="border-err-text/30">
        <CardHeader title="Danger zone" />
        <p className="text-muted">
          {isOwner
            ? "All your devices are retired and removed from portfolios. History and payments are kept."
            : "You won't be able to sign in again. Your past verifications and actions are kept."}
        </p>
        <div>
          <Button variant="danger" onClick={() => setConfirmOpen(true)}>
            Deactivate account
          </Button>
        </div>
      </Card>

      <Sheet
        open={confirmOpen}
        onClose={() => {
          setConfirmOpen(false);
          setConfirmText("");
        }}
        title="Deactivate your account?"
      >
        <div className="flex flex-col gap-4">
          <p className="text-muted">
            This can't be undone from the app. Type <span className="font-semibold text-text">DEACTIVATE</span>{" "}
            to confirm.
          </p>
          <TextField
            label="Confirmation"
            autoComplete="off"
            autoCapitalize="characters"
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
          />
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button
              variant="secondary"
              onClick={() => {
                setConfirmOpen(false);
                setConfirmText("");
              }}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={deactivating}
              disabled={confirmText !== "DEACTIVATE"}
              onClick={handleDeactivate}
            >
              Deactivate account
            </Button>
          </div>
        </div>
      </Sheet>
    </div>
  );
}

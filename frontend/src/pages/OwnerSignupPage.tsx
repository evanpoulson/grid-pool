import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ApiError, type PayoutMethod } from "../api/client";
import { ThemeToggle } from "../components/ThemeToggle";
import { Banner } from "../components/ui/Banner";
import { Button } from "../components/ui/Button";
import { TextField } from "../components/ui/Field";
import { Logo } from "../components/ui/Logo";
import { Segmented } from "../components/ui/Segmented";
import { useAuth } from "../context/AuthContext";

function Section({ number, title, children }: { number: number; title: string; children: ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-4">
      <legend className="mb-4 flex items-center gap-2.5 text-[19px] font-semibold leading-6">
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-accent-soft text-sm text-link">
          {number}
        </span>
        {title}
      </legend>
      {children}
    </fieldset>
  );
}

export function OwnerSignupPage() {
  const { signupOwner } = useAuth();
  const navigate = useNavigate();

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [payoutMethod, setPayoutMethod] = useState<PayoutMethod>("e_transfer");
  const [siteType, setSiteType] = useState<"residential" | "commercial">("residential");
  const [street, setStreet] = useState("");
  const [city, setCity] = useState("Calgary");
  const [postalCode, setPostalCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const errorRef = useRef<HTMLDivElement>(null);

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
      setError(err instanceof ApiError ? err.message : "Could not create your account. Try again.");
      errorRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen">
      <header className="mx-auto flex w-full max-w-[1240px] items-center justify-between px-4 py-4 md:px-8">
        <Link to="/">
          <Logo />
        </Link>
        <ThemeToggle />
      </header>

      <main className="mx-auto max-w-[640px] px-4 pb-28 pt-2 md:pb-16">
        <div className="md:rounded-[20px] md:border md:border-border md:bg-surface md:p-9">
          <h1 className="text-[28px] font-bold leading-[34px] tracking-[-0.02em] md:text-[34px] md:leading-10">
            Create your owner account
          </h1>
          <p className="mt-1 text-muted">Your account and your first site are set up together.</p>

          <div ref={errorRef} className="mt-5">
            {error && <Banner tone="err">{error}</Banner>}
          </div>

          <form id="signup-form" onSubmit={handleSubmit} className="mt-2 flex flex-col gap-8">
            <Section number={1} title="About you">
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
              <TextField
                label="Password"
                type="password"
                required
                minLength={6}
                autoComplete="new-password"
                hint="6+ characters"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <TextField
                label="Phone (optional)"
                type="tel"
                autoComplete="tel"
                placeholder="403-555-0199"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
              />
            </Section>

            <Section number={2} title="How should we pay you?">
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
              <p className="-mt-1 text-[13px] leading-[18px] text-muted">
                You can change this later in Profile.
              </p>
            </Section>

            <Section number={3} title="Your first site">
              <Segmented
                label="Site type"
                value={siteType}
                onChange={setSiteType}
                options={[
                  { value: "residential", label: "Residential" },
                  { value: "commercial", label: "Commercial" },
                ]}
              />
              <TextField
                label="Street address"
                required
                autoComplete="street-address"
                placeholder="702 Juniper Bend NE"
                value={street}
                onChange={(e) => setStreet(e.target.value)}
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField
                  label="City"
                  required
                  autoComplete="address-level2"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                />
                <TextField
                  label="Postal code"
                  required
                  autoComplete="postal-code"
                  autoCapitalize="characters"
                  placeholder="T3J 1K8"
                  value={postalCode}
                  onChange={(e) => setPostalCode(e.target.value)}
                />
              </div>
            </Section>

            {/* phones get a sticky submit bar at the bottom instead */}
            <div className="hidden md:block">
              <Button type="submit" full loading={submitting}>
                Create account
              </Button>
            </div>
          </form>

          <p className="mt-6 text-center text-muted">
            Already have an account?{" "}
            <Link to="/login/owner" className="font-medium text-link hover:underline">
              Sign in
            </Link>
          </p>
        </div>
      </main>

      <div className="fixed inset-x-0 bottom-0 border-t border-border bg-surface px-4 pb-[calc(12px+env(safe-area-inset-bottom))] pt-3 md:hidden">
        <Button type="submit" form="signup-form" full loading={submitting}>
          Create account
        </Button>
      </div>
    </div>
  );
}

import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { ApiError } from "../api/client";
import { Banner } from "./ui/Banner";
import { Button } from "./ui/Button";
import { TextField } from "./ui/Field";

interface LoginFormProps {
  title: string;
  sub: string;
  // shown when the backend turns the login down
  rejectedMessage: string;
  onLogin: (email: string, password: string) => Promise<void>;
  footer: ReactNode;
}

export function LoginForm({ title, sub, rejectedMessage, onLogin, footer }: LoginFormProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const passwordRef = useRef<HTMLInputElement>(null);
  const expired = (useLocation().state as { expired?: boolean } | null)?.expired;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await onLogin(email, password);
    } catch (err) {
      // keep the email, clear the password
      setPassword("");
      passwordRef.current?.focus();
      if (err instanceof ApiError && err.status === 401) {
        setError(rejectedMessage);
      } else {
        setError(err instanceof ApiError ? err.message : "Could not sign in. Try again in a moment.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1.5">
        <h1 className="text-[26px] font-semibold leading-8 tracking-[-0.015em]">{title}</h1>
        <p className="text-muted">{sub}</p>
      </div>

      {error && <Banner tone="err">{error}</Banner>}
      {!error && expired && <Banner tone="info">Your session ended. Sign in again to keep going.</Banner>}

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <TextField
          label="Email"
          type="email"
          required
          autoComplete="email"
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <TextField
          ref={passwordRef}
          label="Password"
          type="password"
          required
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <Button type="submit" full loading={submitting} className="mt-1">
          {submitting ? "Signing in" : "Sign in"}
        </Button>
      </form>

      <div className="h-px bg-border" />
      <div className="flex flex-col gap-2 text-center text-muted">{footer}</div>
    </div>
  );
}

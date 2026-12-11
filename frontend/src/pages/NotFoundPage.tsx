import { ButtonLink } from "../components/ui/Button";
import { EmptyState } from "../components/ui/EmptyState";
import { Logo } from "../components/ui/Logo";
import { useAuth } from "../context/AuthContext";

export function NotFoundPage() {
  const { user } = useAuth();
  const home = user ? (user.role === "owner" ? "/owner" : "/operator") : "/";

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 px-4">
      <Logo />
      <div className="w-full max-w-md rounded-card border border-border bg-surface">
        <EmptyState
          icon="sites"
          title="We couldn't find that page"
          text="The link might be old or have a typo in it."
          action={<ButtonLink to={home}>{user ? "Go to your overview" : "Go to the home page"}</ButtonLink>}
        />
      </div>
    </div>
  );
}

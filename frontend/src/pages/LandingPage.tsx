import { Link, Navigate } from "react-router-dom";
import { HomeScene } from "../components/HomeScene";
import { ThemeToggle } from "../components/ThemeToggle";
import { ButtonLink } from "../components/ui/Button";
import { Icon, type IconName } from "../components/ui/Icon";
import { Logo } from "../components/ui/Logo";
import { useAuth } from "../context/AuthContext";

const STEPS: { icon: IconName; title: string; text: string }[] = [
  {
    icon: "devices",
    title: "Register a device",
    text: "Add a battery, solar array or EV charger at one of your sites.",
  },
  {
    icon: "verify",
    title: "An operator verifies it",
    text: "We check the serial against the nameplate before it joins a portfolio.",
  },
  {
    icon: "dispatches",
    title: "GridPool dispatches it and pays you",
    text: "When the grid needs power your device helps, and each payment traces back to its readings.",
  },
];

const DEMO_ACCOUNTS = [
  ["Operator (full)", "priya.sandhu@example.com"],
  ["Operator (view only)", "hannah.becker@example.com"],
  ["Owner", "mei.tanaka@example.com"],
  ["Owner", "daniel.okafor@example.com"],
];

export function LandingPage() {
  const { user, loading } = useAuth();

  if (!loading && user) {
    return <Navigate to={user.role === "owner" ? "/owner" : "/operator"} replace />;
  }

  return (
    <div className="flex min-h-screen flex-col">
      <header className="mx-auto flex w-full max-w-[1240px] items-center justify-between gap-3 px-4 py-4 md:px-8 md:py-5">
        <Logo />
        <div className="flex items-center gap-1 md:gap-2">
          <Link
            to="/login/owner"
            className="hidden min-h-11 items-center rounded-xl px-3 font-medium text-link hover:bg-field sm:flex"
          >
            Owner sign in
          </Link>
          <Link
            to="/login/operator"
            className="hidden min-h-11 items-center rounded-xl px-3 font-medium text-muted hover:bg-field sm:flex"
          >
            Operator sign in
          </Link>
          <ThemeToggle />
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1240px] flex-1 px-4 pb-14 md:px-8">
        <div className="grid items-center gap-10 pt-4 lg:grid-cols-[1fr_1.15fr] lg:gap-12 lg:pt-10">
          <section className="flex flex-col gap-6">
            <h1 className="text-[40px] font-bold leading-[44px] tracking-[-0.02em] md:text-5xl md:leading-[52px]">
              Your home battery can earn while you sleep.
            </h1>
            <p className="max-w-[520px] text-[17px] leading-[26px] text-muted md:text-[19px] md:leading-7">
              GridPool groups home batteries, solar arrays and EV chargers into one virtual power
              plant. When the grid needs power, your devices help, and you get paid for what they
              deliver.
            </p>
            <div className="flex flex-col gap-3 sm:flex-row">
              <ButtonLink to="/signup/owner" full className="sm:w-auto">
                Create owner account
              </ButtonLink>
              <ButtonLink to="/login/owner" variant="secondary" full className="sm:w-auto">
                Sign in
              </ButtonLink>
            </div>
            <p className="text-muted sm:hidden">
              GridPool staff?{" "}
              <Link to="/login/operator" className="font-medium text-link">
                Operator sign in
              </Link>
            </p>
          </section>

          <div className="rounded-hero bg-accent-soft p-4 md:p-6">
            <HomeScene
              solar={{ active: true, flowing: true }}
              battery={{ active: true, flowing: true, soc: 78 }}
              ev={{ active: true, flowing: false, curtailed: true }}
              label="A home with rooftop solar and a battery sending power to the grid, and an EV charger paused"
            />
          </div>
        </div>

        <ol className="mt-12 grid gap-4 md:mt-16 md:grid-cols-3">
          {STEPS.map((step, i) => (
            <li key={step.title} className="flex gap-3.5 rounded-card border border-border bg-surface p-5">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-link">
                <Icon name={step.icon} />
              </span>
              <div>
                <p className="font-semibold">
                  <span className="sr-only">Step {i + 1}: </span>
                  {step.title}
                </p>
                <p className="mt-1 text-sm leading-5 text-muted">{step.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </main>

      <footer className="mx-auto w-full max-w-[1240px] px-4 pb-8 text-[13px] leading-[18px] text-muted md:px-8">
        <details>
          <summary className="cursor-pointer py-2">Demo accounts (password: password123)</summary>
          <ul className="mt-1 flex flex-col gap-1">
            {DEMO_ACCOUNTS.map(([role, email]) => (
              <li key={email}>
                {role}: <span className="text-text">{email}</span>
              </li>
            ))}
          </ul>
        </details>
        <p className="mt-3">GridPool · An Alberta virtual power plant</p>
      </footer>
    </div>
  );
}

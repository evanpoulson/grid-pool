import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ThemeToggle } from "./ThemeToggle";
import { Logo } from "./ui/Logo";

interface AuthLayoutProps {
  variant: "owner" | "operator";
  children: ReactNode;
}

// line drawing of a house, battery and the grid for the owner sign in pane
function LoginScene() {
  const v = (name: string) => `var(--color-${name})`;
  return (
    <svg
      viewBox="0 0 420 170"
      className="h-auto w-full max-w-[420px]"
      role="img"
      aria-label="A home with solar panels and a battery, connected to the grid"
    >
      <g fill="none" stroke={v("muted")} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <path d="M20 150h380" />
        <path d="M40 150V92l60-44 60 44v58" />
        <path d="M88 150v-30h24v30" />
        <path d="M178 150v-58h40v58" />
        <path d="M190 84v8M206 84v8" />
        <path d="M340 150V58M318 72h44M324 96h32M326 72l-12 78M354 72l12 78" />
      </g>
      <path d="M58 76l34-25 10 7-34 25z" fill={v("accent-soft")} stroke={v("accent")} strokeWidth={2} strokeLinejoin="round" />
      <rect x="184" y="112" width="28" height="30" rx="3" fill={v("accent")} />
      <path
        d="M160 120h18M218 120c40 0 60-48 100-48"
        fill="none"
        stroke={v("accent")}
        strokeWidth={2.5}
        strokeLinecap="round"
        strokeDasharray="2 7"
      />
    </svg>
  );
}

// two panes on desktop (pitch on the left, form card on the right), one column on phones
export function AuthLayout({ variant, children }: AuthLayoutProps) {
  return (
    <div className="flex min-h-screen">
      <aside
        className={`hidden w-[44%] max-w-[640px] flex-col justify-between p-10 lg:flex ${
          variant === "owner" ? "bg-accent-soft" : "border-r border-border bg-sidebar"
        }`}
      >
        <Link to="/" className="self-start">
          <Logo />
        </Link>
        {variant === "owner" ? (
          <div className="flex flex-col gap-8">
            <h2 className="text-5xl font-bold leading-[52px] tracking-[-0.02em]">
              Your home’s energy,
              <br />
              pooled together.
            </h2>
            <LoginScene />
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <h2 className="text-5xl font-bold leading-[52px] tracking-[-0.02em]">GridPool operations</h2>
            <p className="text-[17px] text-muted">For GridPool staff</p>
          </div>
        )}
        <span />
      </aside>

      <div className="flex flex-1 flex-col">
        <div className="flex items-center justify-between px-4 py-4 md:px-8 lg:justify-end">
          <Link to="/" className="lg:hidden">
            <Logo />
          </Link>
          <ThemeToggle />
        </div>
        <main className="flex flex-1 items-start justify-center px-4 pb-12 pt-4 md:items-center md:pt-0">
          <div className="w-full max-w-[400px] md:rounded-[20px] md:border md:border-border md:bg-surface md:p-9">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}

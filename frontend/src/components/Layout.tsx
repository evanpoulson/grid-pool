import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../lib/theme";
import { Icon, type IconName } from "./ui/Icon";
import { Logo, LogoMark } from "./ui/Logo";
import { Sheet } from "./ui/Sheet";

interface NavItem {
  to: string;
  label: string;
  icon: IconName;
}

const OWNER_NAV: NavItem[] = [
  { to: "/owner", label: "Overview", icon: "home" },
  { to: "/owner/sites", label: "Sites", icon: "sites" },
  { to: "/owner/devices", label: "Devices", icon: "devices" },
  { to: "/owner/dispatches", label: "Dispatches", icon: "dispatches" },
  { to: "/owner/payments", label: "Payments", icon: "payments" },
  { to: "/profile", label: "Profile", icon: "profile" },
];

const OPERATOR_NAV: NavItem[] = [
  { to: "/operator", label: "Overview", icon: "home" },
  { to: "/operator/verifications", label: "Verify", icon: "verify" },
  { to: "/operator/portfolios", label: "Portfolios", icon: "portfolios" },
  { to: "/operator/intervals", label: "Intervals", icon: "intervals" },
  { to: "/operator/payments", label: "Payouts", icon: "payments" },
  { to: "/operator/reports", label: "Reports", icon: "reports" },
  { to: "/operator/users", label: "Operators", icon: "operators" },
  { to: "/profile", label: "Profile", icon: "profile" },
];

// the four phone tabs before "More"; everything else goes in the More sheet
const OWNER_TABS = ["/owner", "/owner/sites", "/owner/devices", "/owner/payments"];
const OPERATOR_TABS = ["/operator", "/operator/verifications", "/operator/intervals", "/operator/payments"];

const isRoot = (to: string) => to === "/owner" || to === "/operator";

function initials(first: string, last: string) {
  return `${first[0] ?? ""}${last[0] ?? ""}`.toUpperCase();
}

export function Layout() {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const [moreOpen, setMoreOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    setMoreOpen(false);
  }, [location.pathname]);

  // the phone top bar only shows the page title once the h1 has scrolled away
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 48);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  if (!user) return <Outlet />;

  const navItems = user.role === "owner" ? OWNER_NAV : OPERATOR_NAV;
  const tabPaths = user.role === "owner" ? OWNER_TABS : OPERATOR_TABS;
  const tabs = navItems.filter((item) => tabPaths.includes(item.to));
  const moreItems = navItems.filter((item) => !tabPaths.includes(item.to));
  const moreActive = moreItems.some((item) => location.pathname.startsWith(item.to));

  const current = [...navItems]
    .sort((a, b) => b.to.length - a.to.length)
    .find((item) => (isRoot(item.to) ? location.pathname === item.to : location.pathname.startsWith(item.to)));

  const roleLine =
    user.role === "owner"
      ? "Owner"
      : `Operator · ${user.access_level === "full" ? "full access" : "view only"}`;

  const handleLogout = async () => {
    await logout();
    navigate("/");
  };

  const themeLabel = theme === "dark" ? "Light mode" : "Dark mode";

  const userBlock = (
    <div className="flex items-center gap-3 px-3 py-2">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent-soft text-[13px] font-semibold text-link">
        {initials(user.first_name, user.last_name)}
      </span>
      <div className="min-w-0">
        <p className="truncate font-medium">
          {user.first_name} {user.last_name}
        </p>
        <p className="truncate text-[13px] leading-[18px] text-muted">{roleLine}</p>
      </div>
    </div>
  );

  const navLinkClass = (isActive: boolean) =>
    `flex min-h-11 items-center gap-3 rounded-[10px] px-3 transition duration-150 ${
      isActive ? "bg-accent-soft font-semibold text-link" : "text-text hover:bg-field"
    }`;

  return (
    <div className="min-h-screen md:flex">
      {/* sidebar: full width at lg, icon rail at md */}
      <aside className="sticky top-0 hidden h-screen w-[72px] shrink-0 flex-col border-r border-border bg-sidebar px-3 py-5 md:flex lg:w-[248px] lg:px-4">
        <div className="mb-6 flex justify-center px-1 lg:justify-start lg:px-2">
          <span className="lg:hidden">
            <LogoMark />
          </span>
          <span className="hidden lg:block">
            <Logo />
          </span>
        </div>

        <nav aria-label="Primary navigation" className="flex flex-col gap-1">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={isRoot(item.to)}
              title={item.label}
              aria-label={item.label}
              className={({ isActive }) => `${navLinkClass(isActive)} justify-center lg:justify-start`}
            >
              <Icon name={item.icon} />
              <span className="hidden lg:inline">{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="flex-1" />

        <div className="flex flex-col gap-1 border-t border-border pt-3">
          <button
            type="button"
            onClick={toggleTheme}
            title={themeLabel}
            aria-label={themeLabel}
            className={`${navLinkClass(false)} justify-center lg:justify-start`}
          >
            <Icon name={theme === "dark" ? "sun" : "moon"} />
            <span className="hidden lg:inline">{themeLabel}</span>
          </button>
          <div className="hidden lg:block">{userBlock}</div>
          <button
            type="button"
            onClick={handleLogout}
            title="Sign out"
            aria-label="Sign out"
            className={`${navLinkClass(false)} justify-center text-muted lg:justify-start`}
          >
            <Icon name="signOut" />
            <span className="hidden lg:inline">Sign out</span>
          </button>
        </div>
      </aside>

      {/* phone top bar */}
      <header className="sticky top-0 z-30 flex h-[52px] items-center justify-between border-b border-border bg-sidebar px-4 md:hidden">
        <LogoMark />
        <span
          className={`truncate px-3 font-medium transition-opacity duration-150 ${
            scrolled ? "opacity-100" : "opacity-0"
          }`}
          aria-hidden={!scrolled}
        >
          {current?.label}
        </span>
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={themeLabel}
          className="-mr-2 flex h-11 w-11 items-center justify-center rounded-full text-text hover:bg-field"
        >
          <Icon name={theme === "dark" ? "sun" : "moon"} />
        </button>
      </header>

      <main className="min-w-0 flex-1 px-4 pb-[calc(49px+env(safe-area-inset-bottom)+16px)] pt-4 md:px-6 md:py-6 lg:px-10 lg:py-9">
        <div className="mx-auto max-w-[1200px]">
          <Outlet />
        </div>
      </main>

      {/* phone tab bar */}
      <nav
        aria-label="Primary navigation"
        className="fixed inset-x-0 bottom-0 z-30 flex justify-around border-t border-border bg-sidebar pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        {tabs.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={isRoot(item.to)}
            className={({ isActive }) =>
              `flex h-[49px] w-16 flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
                isActive ? "text-accent" : "text-muted"
              }`
            }
          >
            <Icon name={item.icon} size={24} />
            {item.label}
          </NavLink>
        ))}
        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          className={`flex h-[49px] w-16 flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
            moreActive ? "text-accent" : "text-muted"
          }`}
        >
          <Icon name="more" size={24} />
          More
        </button>
      </nav>

      <Sheet open={moreOpen} onClose={() => setMoreOpen(false)} title="More">
        <nav aria-label="More pages" className="flex flex-col gap-1">
          {moreItems.map((item) => (
            <NavLink key={item.to} to={item.to} className={({ isActive }) => navLinkClass(isActive)}>
              <Icon name={item.icon} />
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="mt-3 flex flex-col gap-1 border-t border-border pt-3">
          <button type="button" onClick={toggleTheme} className={navLinkClass(false)}>
            <Icon name={theme === "dark" ? "sun" : "moon"} />
            {themeLabel}
          </button>
          {userBlock}
          <button type="button" onClick={handleLogout} className={`${navLinkClass(false)} text-muted`}>
            <Icon name="signOut" />
            Sign out
          </button>
        </div>
      </Sheet>
    </div>
  );
}

import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

interface NavItem {
  to: string;
  label: string;
}

const OWNER_NAV: NavItem[] = [
  { to: "/owner", label: "Overview" },
  { to: "/owner/sites", label: "Sites" },
  { to: "/owner/devices", label: "Devices" },
  { to: "/owner/payments", label: "Payments" },
  { to: "/profile", label: "Profile" },
];

const OPERATOR_NAV: NavItem[] = [
  { to: "/operator", label: "Overview" },
  { to: "/operator/verifications", label: "Verify" },
  { to: "/operator/portfolios", label: "Portfolios" },
  { to: "/operator/intervals", label: "Intervals" },
  { to: "/operator/payments", label: "Payouts" },
  { to: "/operator/reports", label: "Reports" },
  { to: "/operator/users", label: "Operators" },
  { to: "/profile", label: "Profile" },
];

export function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  if (!user) return <Outlet />;

  const navItems = user.role === "owner" ? OWNER_NAV : OPERATOR_NAV;

  const handleLogout = async () => {
    await logout();
    navigate("/");
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="text-lg font-bold tracking-tight text-emerald-700">GridPool</span>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700 capitalize">
              {user.role}
              {user.role === "operator" && user.access_level ? ` (${user.access_level})` : ""}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden text-sm text-slate-600 sm:inline">
              {user.first_name} {user.last_name}
            </span>
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              Sign out
            </button>
          </div>
        </div>

        <nav
          aria-label="Primary navigation"
          className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4 pb-2"
        >
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === "/owner" || item.to === "/operator"}
              className={({ isActive }) =>
                `whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                  isActive
                    ? "bg-emerald-600 text-white"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
        <Outlet />
      </main>
    </div>
  );
}

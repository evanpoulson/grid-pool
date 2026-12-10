import { useTheme } from "../lib/theme";
import { Icon } from "./ui/Icon";

// round toggle used on the public pages (the app shell has its own)
export function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  const label = theme === "dark" ? "Light mode" : "Dark mode";
  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={label}
      title={label}
      className="flex h-11 w-11 items-center justify-center rounded-full border border-border bg-surface text-text hover:bg-field"
    >
      <Icon name={theme === "dark" ? "sun" : "moon"} />
    </button>
  );
}

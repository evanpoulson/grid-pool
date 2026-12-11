import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Link, type LinkProps } from "react-router-dom";
import { Icon, type IconName } from "./Icon";

export type ButtonVariant = "primary" | "secondary" | "danger" | "quiet";

const VARIANTS: Record<ButtonVariant, string> = {
  primary: "bg-accent text-on-accent hover:bg-[color-mix(in_srgb,var(--color-accent),black_6%)]",
  secondary:
    "bg-surface text-text border border-field-border hover:bg-[color-mix(in_srgb,var(--color-surface),black_6%)]",
  danger: "bg-err-bg text-err-text hover:bg-[color-mix(in_srgb,var(--color-err-bg),black_6%)]",
  quiet: "text-link hover:bg-field",
};

export function buttonClass(variant: ButtonVariant = "primary", full = false) {
  return [
    "inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-[18px] text-[15px] font-semibold leading-5",
    "transition duration-150 ease-out active:scale-[0.98]",
    "disabled:cursor-not-allowed disabled:opacity-40 disabled:active:scale-100",
    full ? "w-full" : "",
    VARIANTS[variant],
  ].join(" ");
}

function Spinner() {
  return (
    <span
      aria-hidden="true"
      className="h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent"
    />
  );
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  icon?: IconName;
  loading?: boolean;
  full?: boolean;
}

export function Button({
  variant = "primary",
  icon,
  loading = false,
  full = false,
  type = "button",
  className = "",
  disabled,
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`${buttonClass(variant, full)} ${className}`}
      {...rest}
    >
      {loading ? <Spinner /> : icon && <Icon name={icon} size={18} />}
      {children}
    </button>
  );
}

interface ButtonLinkProps extends LinkProps {
  variant?: ButtonVariant;
  icon?: IconName;
  full?: boolean;
  children: ReactNode;
}

export function ButtonLink({
  variant = "primary",
  icon,
  full = false,
  className = "",
  children,
  ...rest
}: ButtonLinkProps) {
  return (
    <Link className={`${buttonClass(variant, full)} ${className}`} {...rest}>
      {icon && <Icon name={icon} size={18} />}
      {children}
    </Link>
  );
}

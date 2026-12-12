import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/client/cn";

type Variant = "primary" | "secondary" | "ghost" | "outline" | "danger" | "secondarySoft";
type Size = "sm" | "md" | "lg" | "icon";

const variants: Record<Variant, string> = {
  primary:
    "bg-primary text-on-primary hover:bg-primary/90 focus-visible:ring-primary disabled:bg-primary/40 disabled:text-on-primary/60",
  secondary:
    "bg-surface-container-high text-on-surface border border-outline-variant hover:border-outline focus-visible:ring-primary",
  secondarySoft:
    "bg-secondary-container text-on-secondary-container border border-secondary/30 hover:bg-secondary hover:text-on-secondary focus-visible:ring-secondary",
  ghost:
    "bg-transparent text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high focus-visible:ring-outline",
  outline:
    "bg-transparent text-on-surface border border-outline-variant hover:border-outline focus-visible:ring-primary",
  danger:
    "bg-error-container text-on-error-container hover:bg-error-container/80 focus-visible:ring-error disabled:opacity-60",
};

const sizes: Record<Size, string> = {
  sm: "px-3 py-1.5 text-label-md rounded-[8px] gap-1.5",
  md: "px-4 py-2 text-label-lg rounded-md gap-2",
  lg: "px-6 py-3 text-label-lg rounded-md gap-2 min-h-12",
  icon: "w-8 h-8 rounded-[8px] justify-center",
};

export function buttonStyles(
  variant: Variant = "primary",
  size: Size = "md",
  className?: string,
) {
  return cn(
    "inline-flex items-center justify-center font-label transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-surface disabled:cursor-not-allowed disabled:opacity-60",
    variants[variant],
    sizes[size],
    className,
  );
}

export function Button({
  variant = "primary",
  size = "md",
  className,
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size }) {
  return <button type={type} className={buttonStyles(variant, size, className)} {...props} />;
}

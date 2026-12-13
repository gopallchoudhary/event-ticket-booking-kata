export type ButtonVariant = "primary" | "secondary" | "ghost";

const baseButtonClasses =
  "inline-flex min-h-[40px] items-center justify-center gap-2 rounded-md px-4 py-2 text-[14px] font-semibold leading-none transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed";

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    "bg-primary text-on-primary active:bg-primary-active disabled:bg-primary-disabled disabled:text-muted",
  secondary:
    "border border-hairline bg-canvas text-ink active:bg-surface-soft disabled:bg-primary-disabled disabled:text-muted",
  ghost: "bg-transparent text-ink active:bg-surface-soft disabled:text-muted",
};

/** Returns button classes matching the DESIGN.md button hierarchy. */
export function buttonVariants(
  variant: ButtonVariant = "primary",
  className = "",
): string {
  return `${baseButtonClasses} ${variantClasses[variant]}${className ? ` ${className}` : ""}`;
}

export const inputBaseClasses =
  "min-h-[40px] w-full rounded-md border border-hairline bg-canvas px-3 py-2 text-[14px] text-ink placeholder:text-muted-soft focus:border-ink focus:outline-none disabled:bg-surface-soft disabled:text-muted";

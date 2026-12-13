import type { HTMLAttributes, ReactNode } from "react";

export type BadgeTone =
  | "neutral"
  | "orange"
  | "pink"
  | "violet"
  | "emerald"
  | "success"
  | "warning"
  | "error"
  | "dark";

const toneClasses: Record<BadgeTone, string> = {
  neutral: "border-hairline bg-surface-soft text-body",
  orange: "border-badge-orange/50 bg-canvas text-ink",
  pink: "border-badge-pink/50 bg-canvas text-ink",
  violet: "border-badge-violet/50 bg-canvas text-ink",
  emerald: "border-badge-emerald/50 bg-canvas text-ink",
  success: "border-success/40 bg-success/10 text-ink",
  warning: "border-warning/50 bg-warning/15 text-ink",
  error: "border-error/40 bg-error/10 text-ink",
  dark: "border-ink bg-ink text-on-primary",
};

const dotClasses: Partial<Record<BadgeTone, string>> = {
  orange: "bg-badge-orange",
  pink: "bg-badge-pink",
  violet: "bg-badge-violet",
  emerald: "bg-badge-emerald",
  success: "bg-success",
  warning: "bg-warning",
  error: "bg-error",
};

export type BadgeProps = HTMLAttributes<HTMLSpanElement> & {
  tone?: BadgeTone;
  showDot?: boolean;
  children: ReactNode;
};

/** Rounded pill badge adhering to DESIGN.md category and status tokens. */
export function Badge({
  tone = "neutral",
  showDot = false,
  className = "",
  children,
  ...rest
}: BadgeProps) {
  const dotColor = dotClasses[tone];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[13px] font-medium leading-none ${toneClasses[tone]}${className ? ` ${className}` : ""}`}
      {...rest}
    >
      {showDot && dotColor ? (
        <span
          className={`h-2 w-2 rounded-full ${dotColor}`}
          aria-hidden="true"
        />
      ) : null}
      {children}
    </span>
  );
}

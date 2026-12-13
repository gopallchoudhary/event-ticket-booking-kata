import type { HTMLAttributes, ReactNode } from "react";

export type CardSurface = "default" | "featured" | "white" | "dark";
export type CardPadding = "compact" | "featured" | "band";

const surfaceClasses: Record<CardSurface, string> = {
  default:
    "rounded-lg border border-hairline bg-surface-card text-body shadow-subtle",
  featured:
    "rounded-xl border border-hairline bg-surface-card text-body shadow-elevated",
  white: "rounded-lg border border-hairline bg-canvas text-body shadow-subtle",
  dark: "rounded-lg border border-white/10 bg-surface-dark-elevated text-on-dark",
};

const paddingClasses: Record<CardPadding, string> = {
  compact: "p-6",
  featured: "p-6 md:p-8",
  band: "p-8 md:p-12",
};

export type CardProps = HTMLAttributes<HTMLDivElement> & {
  surface?: CardSurface;
  padding?: CardPadding;
  children: ReactNode;
};

/** Container surface enforcing DESIGN.md border radii, padding, and shadow tokens. */
export function Card({
  surface = "default",
  padding = "compact",
  className = "",
  children,
  ...rest
}: CardProps) {
  return (
    <div
      className={`${surfaceClasses[surface]} ${paddingClasses[padding]}${className ? ` ${className}` : ""}`}
      {...rest}
    >
      {children}
    </div>
  );
}

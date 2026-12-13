import type { ButtonHTMLAttributes } from "react";
import { type ButtonVariant, buttonVariants } from "./styles";

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
};

/** Accessible button styled with monochrome Event Tickets tokens. */
export function Button({
  variant = "primary",
  type = "button",
  className = "",
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={buttonVariants(variant, className)}
      {...rest}
    />
  );
}

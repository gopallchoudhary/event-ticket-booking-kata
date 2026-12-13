import type { InputHTMLAttributes, ReactNode } from "react";
import { inputBaseClasses } from "./styles";

export type InputFieldProps = InputHTMLAttributes<HTMLInputElement> & {
  id: string;
  label: ReactNode;
  error?: string;
  hint?: string;
};

/** Labeled 40px text input with #111111 focus border and accessible error wiring. */
export function InputField({
  id,
  label,
  error,
  hint,
  className = "",
  ...rest
}: InputFieldProps) {
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const describedBy =
    [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(" ") ||
    undefined;

  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-[14px] font-medium text-ink">
        {label}
      </label>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={`${inputBaseClasses}${error ? " border-error" : ""}${className ? ` ${className}` : ""}`}
        {...rest}
      />
      {hint ? (
        <p id={hintId} className="text-[13px] text-muted">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} role="alert" className="text-[13px] text-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}

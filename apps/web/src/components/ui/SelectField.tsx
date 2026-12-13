import type { ReactNode, SelectHTMLAttributes } from "react";
import { inputBaseClasses } from "./styles";

export type SelectFieldProps = SelectHTMLAttributes<HTMLSelectElement> & {
  id: string;
  label: ReactNode;
  error?: string;
  hint?: string;
  children: ReactNode;
};

/** Labeled 40px select control matching text-input hairline, 8px radius, and #111111 focus border. */
export function SelectField({
  id,
  label,
  error,
  hint,
  className = "",
  children,
  ...rest
}: SelectFieldProps) {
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
      <select
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={`${inputBaseClasses}${error ? " border-error" : ""}${className ? ` ${className}` : ""}`}
        {...rest}
      >
        {children}
      </select>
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

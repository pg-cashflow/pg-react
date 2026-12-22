import React, { useId } from "react";
import { cn } from "@/lib/utils";

export interface FormFieldControlProps {
  id: string;
  "aria-invalid"?: true;
  "aria-describedby"?: string;
  required?: boolean;
}

export interface FormFieldProps {
  label: string;
  id?: string;
  hint?: string;
  error?: string;
  required?: boolean;
  className?: string;
  children: (controlProps: FormFieldControlProps) => React.ReactNode;
}

/**
 * Shared accessible control class using `--border-control` (WCAG 1.4.11 >= 3:1),
 * canonical 10px control radius, 44px minimum height, and >= 16px mobile font size.
 */
export function formControlClassName(hasError?: boolean, extra?: string): string {
  return cn(
    "w-full min-h-[44px] px-3.5 py-2.5 rounded-[10px] border bg-surface text-ink placeholder:text-ink-faint text-base sm:t-body transition-colors",
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:border-focus-ring",
    "disabled:opacity-50 disabled:cursor-not-allowed",
    hasError ? "border-danger" : "border-border-control",
    extra
  );
}

/**
 * Shared accessible form field wrapper associating `<label htmlFor>`, control `id`,
 * optional helper hint, and inline `role="alert"` error via `aria-describedby`.
 *
 * NOTE: Adding this primitive establishes the shared foundation for phased
 * migration; existing form controls are migrated in subsequent approved phases.
 */
export function FormField({
  label,
  id: providedId,
  hint,
  error,
  required = false,
  className,
  children,
}: FormFieldProps) {
  const generatedId = useId();
  const id = providedId ?? generatedId;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;

  const describedBy = [hint ? hintId : null, error ? errorId : null]
    .filter(Boolean)
    .join(" ");

  const controlProps: FormFieldControlProps = {
    id,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": describedBy || undefined,
    required: required || undefined,
  };

  return (
    <div className={cn("space-y-1.5", className)}>
      <label htmlFor={id} className="block t-caption font-semibold text-ink">
        {label}
        {required && (
          <span className="text-danger ml-0.5" aria-hidden>
            *
          </span>
        )}
      </label>
      {children(controlProps)}
      {hint && !error && (
        <p id={hintId} className="t-caption text-ink-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} role="alert" className="t-caption text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

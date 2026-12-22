import React, { useId, useRef, type RefObject } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useDialogFocusTrap } from "@/lib/useDialogFocusTrap";

export type DialogSize = "sm" | "md" | "lg" | "xl";

const SIZE_MAP: Record<DialogSize, string> = {
  sm: "max-w-sm",
  md: "max-w-md",
  lg: "max-w-lg",
  xl: "max-w-2xl",
};

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  size?: DialogSize;
  busy?: boolean;
  closeLabel?: string;
  dismissLabel?: string;
  hideCloseButton?: boolean;
  initialFocusRef?: RefObject<HTMLElement | null>;
  className?: string;
}

/**
 * Shared accessible modal dialog shell reusing `useDialogFocusTrap`.
 * Provides `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, optional
 * `aria-describedby`, Escape dismissal (blocked when `busy`), Tab/Shift+Tab
 * focus trapping, and focus restoration to the triggering element on close.
 *
 * NOTE: Adding this primitive establishes the shared foundation for phased
 * migration; existing ad-hoc overlays are migrated in subsequent approved phases.
 */
export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = "md",
  busy = false,
  closeLabel = "Close dialog",
  dismissLabel = "Dismiss dialog",
  hideCloseButton = false,
  initialFocusRef,
  className,
}: DialogProps) {
  const titleId = useId();
  const descriptionId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);

  useDialogFocusTrap({
    isOpen: open,
    containerRef: dialogRef,
    initialFocusRef,
    onEscape: onClose,
    escapeDisabled: busy,
  });

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <button
        type="button"
        tabIndex={-1}
        aria-label={dismissLabel}
        onClick={() => {
          if (!busy) onClose();
        }}
        className="absolute inset-0 bg-ink/40 backdrop-blur-sm animate-in fade-in"
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        className={cn(
          "relative w-full rounded-t-[24px] sm:rounded-[14px] border border-hairline bg-surface shadow-lg flex flex-col max-h-[90vh] animate-step-in",
          SIZE_MAP[size],
          className
        )}
      >
        <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-4 border-b border-hairline shrink-0">
          <div className="min-w-0">
            <h2 id={titleId} className="t-h2 text-ink">
              {title}
            </h2>
            {description && (
              <p id={descriptionId} className="t-body-sm text-ink-muted mt-1">
                {description}
              </p>
            )}
          </div>
          {!hideCloseButton && (
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              aria-label={closeLabel}
              className="shrink-0 -mr-1 -mt-1 flex items-center justify-center h-11 w-11 rounded-[10px] text-ink-muted hover:text-ink hover:bg-surface-muted transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <X className="h-5 w-5" aria-hidden />
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>

        {footer && (
          <div className="flex items-center justify-end gap-2 px-5 py-4 border-t border-hairline bg-surface-muted/50 shrink-0 rounded-b-[14px]">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

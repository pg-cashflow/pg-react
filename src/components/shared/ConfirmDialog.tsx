import { useId, useRef } from "react";
import { cn } from "@/lib/utils";
import { useDialogFocusTrap } from "@/lib/useDialogFocusTrap";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  danger,
  busy,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const titleId = useId();
  const descriptionId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  useDialogFocusTrap({
    isOpen: open,
    containerRef: dialogRef,
    initialFocusRef: cancelRef,
    onEscape: onCancel,
    escapeDisabled: Boolean(busy),
  });

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-4">
      <button
        type="button"
        tabIndex={-1}
        className="absolute inset-0 bg-ink/40"
        aria-label="Dismiss"
        onClick={() => {
          if (!busy) onCancel();
        }}
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        className="relative w-full max-w-sm rounded-[14px] border border-hairline bg-surface p-5 shadow-lg"
      >
        <h2 id={titleId} className="t-h2 text-ink">
          {title}
        </h2>
        <p id={descriptionId} className="t-body-sm text-ink-muted mt-2">
          {description}
        </p>
        <div className="mt-5 flex gap-2 justify-end">
          <button
            ref={cancelRef}
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="h-11 px-4 rounded-[10px] border border-hairline t-body font-semibold text-ink-muted hover:bg-accent-tint disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className={cn(
              "h-11 px-4 rounded-[10px] t-body font-semibold disabled:opacity-50 disabled:cursor-not-allowed",
              danger
                ? "bg-danger text-danger-contrast hover:opacity-90"
                : "bg-accent text-accent-contrast hover:bg-accent-pressed"
            )}
          >
            {busy ? "Working…" : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

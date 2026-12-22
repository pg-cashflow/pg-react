import { useEffect, useRef, type RefObject } from "react";

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export interface UseDialogFocusTrapOptions {
  /** Whether the dialog/drawer is currently open. */
  isOpen: boolean;
  /** Container element that holds focusable controls. */
  containerRef: RefObject<HTMLElement | null>;
  /** Optional ref for the element that should receive initial focus. */
  initialFocusRef?: RefObject<HTMLElement | null>;
  /** Called when Escape is pressed (unless `escapeDisabled` is true). */
  onEscape?: () => void;
  /** Prevents Escape dismissal (e.g. while a destructive action is busy). */
  escapeDisabled?: boolean;
}

/**
 * Shared accessible focus management for modal dialogs and mobile drawers:
 * - Moves initial focus inside on open (`initialFocusRef` or first focusable)
 * - Dynamically traps Tab / Shift+Tab within the container
 * - Handles Escape dismissal when allowed
 * - Restores focus to the triggering element on close/unmount
 */
export function useDialogFocusTrap({
  isOpen,
  containerRef,
  initialFocusRef,
  onEscape,
  escapeDisabled = false,
}: UseDialogFocusTrapOptions): void {
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  const onEscapeRef = useRef(onEscape);
  const escapeDisabledRef = useRef(escapeDisabled);

  onEscapeRef.current = onEscape;
  escapeDisabledRef.current = escapeDisabled;

  useEffect(() => {
    if (!isOpen) return;

    restoreFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const getFocusable = (): HTMLElement[] => {
      const container = containerRef.current;
      if (!container) return [];
      return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
    };

    const target = initialFocusRef?.current ?? getFocusable()[0];
    target?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (!escapeDisabledRef.current && onEscapeRef.current) {
          e.preventDefault();
          onEscapeRef.current();
        }
        return;
      }

      if (e.key !== "Tab") return;
      const container = containerRef.current;
      if (!container) return;

      const focusable = getFocusable();
      if (focusable.length === 0) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;

      if (e.shiftKey) {
        if (active === first || !container.contains(active)) {
          e.preventDefault();
          last.focus();
        }
      } else if (active === last || !container.contains(active)) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      if (restoreFocusRef.current && restoreFocusRef.current.isConnected) {
        restoreFocusRef.current.focus();
      }
    };
  }, [isOpen, containerRef, initialFocusRef]);
}

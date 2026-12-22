import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, useRef, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { useDialogFocusTrap } from "./useDialogFocusTrap";

function TrapHarness({
  initialOpen = false,
  escapeDisabled = false,
  useCustomInitialFocus = false,
  onEscape = vi.fn(),
}: {
  initialOpen?: boolean;
  escapeDisabled?: boolean;
  useCustomInitialFocus?: boolean;
  onEscape?: () => void;
}) {
  const [open, setOpen] = useState(initialOpen);
  const [showExtra, setShowExtra] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const secondBtnRef = useRef<HTMLButtonElement>(null);

  useDialogFocusTrap({
    isOpen: open,
    containerRef,
    initialFocusRef: useCustomInitialFocus ? secondBtnRef : undefined,
    onEscape: () => {
      onEscape();
      setOpen(false);
    },
    escapeDisabled,
  });

  return (
    <div>
      <button id="trigger" type="button" onClick={() => setOpen(true)}>
        Trigger
      </button>
      {open && (
        <div ref={containerRef} role="dialog" aria-modal="true">
          <button id="first" type="button" onClick={() => setShowExtra(true)}>
            First
          </button>
          <button id="second" ref={secondBtnRef} type="button">
            Second
          </button>
          {showExtra && (
            <button id="extra" type="button">
              Extra
            </button>
          )}
        </div>
      )}
    </div>
  );
}

describe("useDialogFocusTrap", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it("moves initial focus to first focusable by default and restores focus on close", async () => {
    const onEscape = vi.fn();
    await act(async () => {
      root.render(<TrapHarness onEscape={onEscape} />);
    });

    const trigger = container.querySelector<HTMLButtonElement>("#trigger")!;
    trigger.focus();
    await act(async () => {
      trigger.click();
    });

    expect(document.activeElement?.id).toBe("first");

    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    });

    expect(onEscape).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(trigger);
  });

  it("supports custom initialFocusRef and dynamically added focusable elements", async () => {
    await act(async () => {
      root.render(<TrapHarness useCustomInitialFocus />);
    });

    const trigger = container.querySelector<HTMLButtonElement>("#trigger")!;
    await act(async () => {
      trigger.click();
    });
    expect(document.activeElement?.id).toBe("second");

    // Dynamically add a third button
    const first = container.querySelector<HTMLButtonElement>("#first")!;
    await act(async () => {
      first.click();
    });
    const extra = container.querySelector<HTMLButtonElement>("#extra")!;
    extra.focus();

    // Tab from newly added last button wraps to first
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true }));
    });
    expect(document.activeElement?.id).toBe("first");

    // Shift+Tab from first wraps to newly added last button
    await act(async () => {
      document.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Tab", shiftKey: true, bubbles: true, cancelable: true })
      );
    });
    expect(document.activeElement?.id).toBe("extra");
  });

  it("respects escapeDisabled when a dialog is busy/non-dismissible", async () => {
    const onEscape = vi.fn();
    await act(async () => {
      root.render(<TrapHarness initialOpen escapeDisabled onEscape={onEscape} />);
    });

    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    });

    expect(onEscape).not.toHaveBeenCalled();
    expect(container.querySelector('[role="dialog"]')).not.toBeNull();
  });
});

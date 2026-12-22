import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { ConfirmDialog } from "./ConfirmDialog";

describe("ConfirmDialog accessibility and contrast regressions", () => {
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

  it("moves initial focus inside, links aria-describedby, traps Tab/Shift+Tab, and closes on Escape", async () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();

    await act(async () => {
      root.render(
        <ConfirmDialog
          open
          title="Delete record"
          description="This action cannot be undone."
          confirmLabel="Delete"
          cancelLabel="Keep"
          danger
          onConfirm={onConfirm}
          onCancel={onCancel}
        />
      );
    });

    const dialog = container.querySelector('[role="dialog"]');
    expect(dialog).not.toBeNull();
    expect(dialog?.getAttribute("aria-modal")).toBe("true");

    const titleId = dialog?.getAttribute("aria-labelledby");
    const descId = dialog?.getAttribute("aria-describedby");
    expect(titleId).toBeTruthy();
    expect(descId).toBeTruthy();
    expect(document.getElementById(descId!)?.textContent).toBe(
      "This action cannot be undone."
    );

    const buttons = Array.from(dialog!.querySelectorAll("button"));
    expect(buttons).toHaveLength(2);
    const [cancelBtn, confirmBtn] = buttons;

    // Initial focus lands on Cancel button
    expect(document.activeElement).toBe(cancelBtn);

    // Semantic contrast tokens (never hardcoded text-white)
    expect(confirmBtn.className).toContain("text-danger-contrast");
    expect(confirmBtn.className).not.toContain("text-white");

    // Shift+Tab from first wraps to last
    await act(async () => {
      const e = new KeyboardEvent("keydown", { key: "Tab", shiftKey: true, bubbles: true, cancelable: true });
      document.dispatchEvent(e);
    });
    expect(document.activeElement).toBe(confirmBtn);

    // Tab from last wraps to first
    await act(async () => {
      const e = new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true });
      document.dispatchEvent(e);
    });
    expect(document.activeElement).toBe(cancelBtn);

    // Escape triggers onCancel
    await act(async () => {
      const e = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
      document.dispatchEvent(e);
    });
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("uses text-accent-contrast for non-danger confirm action", async () => {
    await act(async () => {
      root.render(
        <ConfirmDialog
          open
          title="Approve due"
          description="Mark as approved."
          onConfirm={vi.fn()}
          onCancel={vi.fn()}
        />
      );
    });
    const confirmBtn = Array.from(container.querySelectorAll('[role="dialog"] button'))[1];
    expect(confirmBtn.className).toContain("text-accent-contrast");
    expect(confirmBtn.className).not.toContain("text-white");
  });

  it("disables controls and blocks Escape when busy", async () => {
    const onCancel = vi.fn();
    await act(async () => {
      root.render(
        <ConfirmDialog
          open
          title="Processing"
          description="Please wait."
          busy
          onConfirm={vi.fn()}
          onCancel={onCancel}
        />
      );
    });

    const buttons = Array.from(container.querySelectorAll<HTMLButtonElement>('[role="dialog"] button'));
    expect(buttons[0].disabled).toBe(true);
    expect(buttons[1].disabled).toBe(true);
    expect(buttons[1].textContent).toBe("Working…");

    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    });
    expect(onCancel).not.toHaveBeenCalled();
  });

  it("restores focus to the triggering element on close", async () => {
    function Harness() {
      const [open, setOpen] = useState(false);
      return (
        <div>
          <button id="open-trigger" type="button" onClick={() => setOpen(true)}>
            Open dialog
          </button>
          <ConfirmDialog
            open={open}
            title="Confirm"
            description="Proceed?"
            onConfirm={() => setOpen(false)}
            onCancel={() => setOpen(false)}
          />
        </div>
      );
    }

    await act(async () => {
      root.render(<Harness />);
    });

    const trigger = container.querySelector<HTMLButtonElement>("#open-trigger")!;
    trigger.focus();
    expect(document.activeElement).toBe(trigger);

    await act(async () => {
      trigger.click();
    });
    expect(container.querySelector('[role="dialog"]')).not.toBeNull();
    expect(document.activeElement).not.toBe(trigger);

    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    });
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });
});

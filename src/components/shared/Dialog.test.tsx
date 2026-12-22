import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Dialog } from "./Dialog";

describe("Dialog primitive accessibility regressions", () => {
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

  it("renders dialog semantics, links title & description, traps Tab/Shift+Tab, and closes on Escape", async () => {
    const onClose = vi.fn();

    await act(async () => {
      root.render(
        <Dialog
          open
          onClose={onClose}
          title="Record expense"
          description="Enter the expense details below."
          closeLabel="Close expense dialog"
          footer={
            <button id="save-btn" type="button">
              Save
            </button>
          }
        >
          <input id="amount-input" type="text" aria-label="Amount" />
        </Dialog>
      );
    });

    const dialog = container.querySelector('[role="dialog"]');
    expect(dialog).not.toBeNull();
    expect(dialog?.getAttribute("aria-modal")).toBe("true");

    const titleId = dialog?.getAttribute("aria-labelledby");
    const descId = dialog?.getAttribute("aria-describedby");
    expect(titleId).toBeTruthy();
    expect(descId).toBeTruthy();
    expect(document.getElementById(titleId!)?.textContent).toBe("Record expense");
    expect(document.getElementById(descId!)?.textContent).toBe(
      "Enter the expense details below."
    );

    const closeBtn = dialog!.querySelector<HTMLButtonElement>('button[aria-label="Close expense dialog"]')!;
    const saveBtn = dialog!.querySelector<HTMLButtonElement>("#save-btn")!;
    expect(closeBtn).not.toBeNull();

    // Initial focus moves inside dialog
    expect(document.activeElement).toBe(closeBtn);

    // Shift+Tab from first element wraps to last
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", shiftKey: true, bubbles: true, cancelable: true }));
    });
    expect(document.activeElement).toBe(saveBtn);

    // Tab from last element wraps to first
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true }));
    });
    expect(document.activeElement).toBe(closeBtn);

    // Escape triggers onClose
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("omits aria-describedby when no description is provided", async () => {
    await act(async () => {
      root.render(
        <Dialog open onClose={vi.fn()} title="Simple dialog">
          <p>Body</p>
        </Dialog>
      );
    });
    const dialog = container.querySelector('[role="dialog"]');
    expect(dialog?.getAttribute("aria-describedby")).toBeNull();
  });

  it("blocks Escape and backdrop dismissal while busy", async () => {
    const onClose = vi.fn();
    await act(async () => {
      root.render(
        <Dialog open busy onClose={onClose} title="Submitting payout" dismissLabel="Dismiss">
          <p>Please wait…</p>
        </Dialog>
      );
    });

    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    });
    expect(onClose).not.toHaveBeenCalled();

    const backdrop = container.querySelector<HTMLButtonElement>('button[aria-label="Dismiss"]')!;
    await act(async () => {
      backdrop.click();
    });
    expect(onClose).not.toHaveBeenCalled();
  });

  it("restores focus to the triggering element on close", async () => {
    function Harness() {
      const [open, setOpen] = useState(false);
      return (
        <div>
          <button id="open-btn" type="button" onClick={() => setOpen(true)}>
            Open
          </button>
          <Dialog open={open} onClose={() => setOpen(false)} title="Details">
            <p>Content</p>
          </Dialog>
        </div>
      );
    }

    await act(async () => {
      root.render(<Harness />);
    });

    const trigger = container.querySelector<HTMLButtonElement>("#open-btn")!;
    trigger.focus();
    await act(async () => {
      trigger.click();
    });
    expect(container.querySelector('[role="dialog"]')).not.toBeNull();

    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    });
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });
});

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Sidebar } from "./Sidebar";

vi.mock("@/auth/context", () => ({
  useAuth: () => ({
    logout: vi.fn(),
  }),
}));

vi.mock("@/api/kyc", () => ({
  getOwnerKYCQueue: vi.fn().mockResolvedValue({ items: [] }),
}));

vi.mock("@/i18n", () => ({
  useLocale: () => ({
    t: (key: string) => key,
    locale: "en-IN",
  }),
}));

function renderWithQuery(node: React.ReactElement, root: Root) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return act(async () => {
    root.render(<QueryClientProvider client={qc}>{node}</QueryClientProvider>);
  });
}

describe("Sidebar drawer accessibility, heading hierarchy, and distinct icons", () => {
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

  it("never renders an h1 for brand text and assigns distinct icons to every nav item", async () => {
    await renderWithQuery(
      <Sidebar
        currentTab="dashboard"
        onSelectTab={vi.fn()}
        isOpen={false}
        onCloseMobile={vi.fn()}
        isPinned={false}
      />,
      root
    );

    expect(container.querySelector("h1")).toBeNull();

    const navButtons = Array.from(container.querySelectorAll("nav button"));
    expect(navButtons.length).toBeGreaterThanOrEqual(15);

    const iconSignatures = navButtons.map((btn) => {
      const svg = btn.querySelector("svg");
      return svg ? svg.innerHTML : "";
    });
    expect(iconSignatures.every((sig) => sig.length > 0)).toBe(true);
    expect(new Set(iconSignatures).size).toBe(iconSignatures.length);
  });

  it("manages initial focus, Tab/Shift+Tab trapping, backdrop click, Escape close, and focus restoration when mobile drawer opens", async () => {
    function Harness() {
      const [open, setOpen] = useState(false);
      return (
        <div>
          <button id="menu-trigger" type="button" onClick={() => setOpen(true)}>
            Open
          </button>
          <Sidebar
            currentTab="dashboard"
            onSelectTab={vi.fn()}
            isOpen={open}
            onCloseMobile={() => setOpen(false)}
            onTogglePin={vi.fn()}
          />
        </div>
      );
    }

    await renderWithQuery(<Harness />, root);

    const trigger = container.querySelector<HTMLButtonElement>("#menu-trigger")!;
    trigger.focus();
    expect(document.activeElement).toBe(trigger);

    await act(async () => {
      trigger.click();
    });

    const drawer = container.querySelector<HTMLElement>('aside[role="dialog"]');
    expect(drawer).not.toBeNull();
    expect(drawer?.getAttribute("aria-modal")).toBe("true");

    const focusable = Array.from(drawer!.querySelectorAll<HTMLElement>("button:not([disabled])"));
    expect(focusable.length).toBeGreaterThan(2);

    // Initial focus moves inside the drawer
    expect(document.activeElement).toBe(focusable[0]);

    // Shift+Tab from first wraps to last
    await act(async () => {
      document.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Tab", shiftKey: true, bubbles: true, cancelable: true })
      );
    });
    expect(document.activeElement).toBe(focusable[focusable.length - 1]);

    // Tab from last wraps to first
    await act(async () => {
      document.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true })
      );
    });
    expect(document.activeElement).toBe(focusable[0]);

    // Backdrop is a non-tabbable button that closes the drawer on click
    const backdrop = container.querySelector<HTMLButtonElement>('button[aria-label="Close navigation menu"]');
    expect(backdrop).not.toBeNull();
    expect(backdrop?.getAttribute("tabindex")).toBe("-1");

    // Escape closes and restores focus to trigger
    await act(async () => {
      document.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })
      );
    });
    expect(container.querySelector('aside[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(trigger);

    // Reopen and close via backdrop click
    await act(async () => {
      trigger.click();
    });
    const reopenBackdrop = container.querySelector<HTMLButtonElement>('button[aria-label="Close navigation menu"]')!;
    await act(async () => {
      reopenBackdrop.click();
    });
    expect(container.querySelector('aside[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });
});

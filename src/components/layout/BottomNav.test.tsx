import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { BottomNav } from "./BottomNav";

vi.mock("@/i18n", () => ({
  useLocale: () => ({
    t: (key: string) => key,
    locale: "en-IN",
  }),
}));

const OVERFLOW_TABS = [
  "joins",
  "kyc",
  "payouts",
  "attendance",
  "finance",
  "reconciliation",
  "events",
  "more",
  "payments",
  "reminders",
  "facility",
];

describe("BottomNav active states and accessibility", () => {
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

  it("exposes an accessible navigation landmark", async () => {
    await act(async () => {
      root.render(
        <BottomNav currentTab="dashboard" onSelectTab={vi.fn()} onOpenMore={vi.fn()} />
      );
    });
    const nav = container.querySelector("nav");
    expect(nav).not.toBeNull();
    expect(nav?.getAttribute("aria-label")).toBe("Mobile navigation");
  });

  it("marks direct tabs with aria-current=page", async () => {
    for (const [tab, expectedLabel] of [
      ["dashboard", "nav.home"],
      ["dues", "nav.dues"],
      ["reports", "nav.reports"],
      ["tenants", "nav.tenants"],
    ] as const) {
      await act(async () => {
        root.render(
          <BottomNav currentTab={tab} onSelectTab={vi.fn()} onOpenMore={vi.fn()} />
        );
      });
      const activeBtns = Array.from(container.querySelectorAll('button[aria-current="page"]'));
      expect(activeBtns).toHaveLength(1);
      expect(activeBtns[0].textContent).toContain(expectedLabel);
    }
  });

  it("marks the More button active for every overflow route", async () => {
    for (const tab of OVERFLOW_TABS) {
      await act(async () => {
        root.render(
          <BottomNav currentTab={tab} onSelectTab={vi.fn()} onOpenMore={vi.fn()} />
        );
      });
      const activeBtns = Array.from(container.querySelectorAll('button[aria-current="page"]'));
      expect(activeBtns, `expected More active for tab "${tab}"`).toHaveLength(1);
      expect(activeBtns[0].textContent).toContain("nav.more");
    }
  });
});

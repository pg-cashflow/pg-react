import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { TopBar } from "./TopBar";

vi.mock("@/push/subscribe", () => ({
  subscribeToPush: vi.fn(),
}));
vi.mock("@/components/common/ThemeToggle", () => ({
  ThemeToggle: () => <div data-testid="theme-toggle" />,
}));
vi.mock("@/components/common/LanguageSelector", () => ({
  LanguageToggle: () => <div data-testid="lang-toggle" />,
}));
vi.mock("@/components/notifications/NotificationCenter", () => ({
  NotificationCenter: () => <div data-testid="notif-center" />,
}));
vi.mock("@/components/search/GlobalSearch", () => ({
  GlobalSearch: () => <div data-testid="global-search" />,
}));
vi.mock("@/i18n", () => ({
  useLocale: () => ({
    t: (key: string) => key,
    locale: "en-IN",
  }),
}));

describe("TopBar heading ownership", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    window.matchMedia = vi.fn().mockReturnValue({
      matches: false,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    });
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

  it("renders title as h1 when titleAs='h1'", async () => {
    await act(async () => {
      root.render(
        <TopBar title="Dashboard" titleAs="h1" onOpenMobileMenu={vi.fn()} />
      );
    });
    const h1 = container.querySelector("h1");
    expect(h1).not.toBeNull();
    expect(h1?.textContent).toBe("Dashboard");
  });

  it("renders title as a non-heading span by default (for routes owning their own h1)", async () => {
    await act(async () => {
      root.render(
        <TopBar title="Finance" onOpenMobileMenu={vi.fn()} />
      );
    });
    expect(container.querySelector("h1")).toBeNull();
    expect(container.querySelector("h2")).toBeNull();
    expect(container.querySelector("span")?.textContent).toBe("Finance");
  });
});

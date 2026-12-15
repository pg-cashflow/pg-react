import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { PaymentReturnView } from "./return";
import { TenantPayReturnView } from "../tenant/pay-return";
import * as payApi from "@/api/pay";
import * as authContext from "@/auth/context";

const mockNavigate = vi.fn();

vi.mock("@tanstack/react-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-router")>();
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

const stableT = (key: string) => key;

vi.mock("@/i18n", () => ({
  useLocale: () => ({
    t: stableT,
    locale: "en-IN",
  }),
}));

vi.mock("@/api/tenant", () => ({
  getMyDues: vi.fn().mockResolvedValue([]),
}));

let container: HTMLDivElement | null = null;
let root: Root | null = null;

function renderWithQuery(el: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  act(() => {
    root = createRoot(container!);
    root.render(<QueryClientProvider client={qc}>{el}</QueryClientProvider>);
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  container = document.createElement("div");
  document.body.appendChild(container);
  window.history.pushState({}, "", "/payment/return?order_id=ord_exp_1");
});

afterEach(() => {
  vi.useRealTimers();
  if (root) {
    act(() => {
      root?.unmount();
    });
    root = null;
  }
  if (container) {
    container.remove();
    container = null;
  }
});

describe("PaymentReturnView & TenantPayReturnView EXPIRED handling (C3-PAY-002)", () => {
  it("PaymentReturnView stops polling immediately on EXPIRED and renders error state", async () => {
    vi.spyOn(authContext, "useAuth").mockReturnValue({ role: "owner" } as any);
    const verifySpy = vi
      .spyOn(payApi, "verifyOrderPay")
      .mockResolvedValue({ paid: false, status: "EXPIRED" });

    renderWithQuery(<PaymentReturnView />);
    await act(async () => {
      await Promise.resolve();
    });

    expect(verifySpy).toHaveBeenCalledTimes(1);
    expect(container?.textContent).toContain("payreturn.expired");

    // Advance timers well past poll intervals; no further verification requests should occur
    await act(async () => {
      vi.advanceTimersByTime(10000);
      await Promise.resolve();
    });
    expect(verifySpy).toHaveBeenCalledTimes(1);
  });

  it("TenantPayReturnView stops polling immediately on EXPIRED and renders error state", async () => {
    const verifySpy = vi
      .spyOn(payApi, "verifyTenantOrderPay")
      .mockResolvedValue({ paid: false, status: "EXPIRED" });

    renderWithQuery(<TenantPayReturnView />);
    await act(async () => {
      await Promise.resolve();
    });

    expect(verifySpy).toHaveBeenCalledTimes(1);
    expect(container?.textContent).toContain("payreturn.expired");

    await act(async () => {
      vi.advanceTimersByTime(10000);
      await Promise.resolve();
    });
    expect(verifySpy).toHaveBeenCalledTimes(1);
  });
});

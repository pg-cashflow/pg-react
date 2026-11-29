import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { LocaleProvider } from "@/i18n";
import { TenantKYCReturnView } from "@/routes/tenant/kyc-return";
import * as kycApi from "@/api/kyc";

const mockNavigate = vi.fn();

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => mockNavigate,
}));

let container: HTMLDivElement | null = null;
let root: Root | null = null;
let queryClient: QueryClient;

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers();
  queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  if (root) act(() => root?.unmount());
  if (container && document.body.contains(container)) container.remove();
  container = null;
  root = null;
  vi.useRealTimers();
});

describe("TenantKYCReturnView", () => {
  it("restarts the bounded status polling loop when the user retries", async () => {
    const statusSpy = vi.spyOn(kycApi, "getDigiLockerStatus").mockResolvedValue({
      verification: {
        id: "verification-1",
        status: "processing",
        method: "digilocker",
        created_at: "2026-11-28T10:00:00Z",
        updated_at: "2026-11-28T10:00:00Z",
      },
    } as any);

    await act(async () => {
      root?.render(
        <QueryClientProvider client={queryClient}>
          <LocaleProvider>
            <TenantKYCReturnView />
          </LocaleProvider>
        </QueryClientProvider>,
      );
    });
    await act(async () => {
      await Promise.resolve();
    });

    expect(statusSpy).toHaveBeenCalledTimes(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(61_000);
    });
    expect(container?.textContent).toContain("Still Processing");
    const callsAtTimeout = statusSpy.mock.calls.length;
    expect(callsAtTimeout).toBeGreaterThan(1);

    const retry = Array.from(container?.querySelectorAll("button") ?? []).find((button) =>
      button.textContent?.toLowerCase().includes("retry"),
    );
    expect(retry).toBeTruthy();

    await act(async () => {
      retry?.click();
      await Promise.resolve();
    });

    expect(container?.textContent).toContain("Confirming Identity...");
    expect(statusSpy).toHaveBeenCalledTimes(callsAtTimeout + 1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_500);
    });
    expect(statusSpy).toHaveBeenCalledTimes(callsAtTimeout + 2);
  });
});

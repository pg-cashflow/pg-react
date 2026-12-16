import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { LocaleProvider } from "@/i18n";
import { TenantDuesView } from "@/routes/tenant/dues";

const getMyDuesMock = vi.fn();
const getMyProfileMock = vi.fn();
const getTenantKYCStatusMock = vi.fn();

vi.mock("@/api/tenant", () => ({
  getMyDues: (...args: unknown[]) => getMyDuesMock(...args),
  getMyProfile: (...args: unknown[]) => getMyProfileMock(...args),
}));

vi.mock("@/api/kyc", () => ({
  getTenantKYCStatus: (...args: unknown[]) => getTenantKYCStatusMock(...args),
}));

vi.mock("@/lib/useOnlineStatus", () => ({
  useOnlineStatus: () => true,
}));

vi.mock("@/components/shared/TenantBatchPayPanel", () => ({
  TenantBatchPayPanel: () => <div data-testid="batch-pay-panel" />,
}));

vi.mock("@/components/shared/TenantKYCCard", () => ({
  TenantKYCCard: () => <div data-testid="kyc-modal" />,
}));

let container: HTMLDivElement | null = null;
let root: Root | null = null;

async function flush() {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
}

function renderDues() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  act(() => {
    root!.render(
      <QueryClientProvider client={qc}>
        <LocaleProvider>
          <TenantDuesView />
        </LocaleProvider>
      </QueryClientProvider>
    );
  });
}

describe("U-02 TenantDuesView KYC-aware payment CTA", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    getMyProfileMock.mockResolvedValue({ id: "t-1", status: "active" });
    getMyDuesMock.mockResolvedValue([
      {
        id: "due-1",
        due_code: "RENT-DEC",
        due_date: "2026-12-05",
        amount: 500000,
        status: "pending",
      },
    ]);
  });

  afterEach(() => {
    if (root) act(() => root?.unmount());
    if (container && document.body.contains(container)) container.remove();
    container = null;
    root = null;
  });

  it("shows Pay CTA when KYC is verified", async () => {
    getTenantKYCStatusMock.mockResolvedValue({ verification: { status: "verified" } });
    renderDues();
    await flush();
    await flush();

    const buttons = Array.from(container!.querySelectorAll("button")).map((b) => b.textContent || "");
    expect(buttons.some((txt) => /pay/i.test(txt))).toBe(true);
  });

  it("hides Pay CTA and shows review status when KYC is pending_manual_review", async () => {
    getTenantKYCStatusMock.mockResolvedValue({ verification: { status: "pending_manual_review" } });
    renderDues();
    await flush();
    await flush();

    const cardText = container!.textContent || "";
    const buttons = Array.from(container!.querySelectorAll("button")).map((b) => b.textContent || "");
    expect(buttons.some((txt) => /^pay$/i.test(txt.trim()))).toBe(false);
    expect(cardText).toMatch(/review/i);
  });

  it("hides Pay CTA and shows Verify identity CTA when unverified", async () => {
    getTenantKYCStatusMock.mockResolvedValue({ verification: null });
    renderDues();
    await flush();
    await flush();

    const buttons = Array.from(container!.querySelectorAll("button")).map((b) => b.textContent || "");
    expect(buttons.some((txt) => /^pay$/i.test(txt.trim()))).toBe(false);
    expect(buttons.some((txt) => /identity verification required/i.test(txt))).toBe(true);
  });

  it("hides Pay CTA when KYC status fetch fails (fail closed in UI)", async () => {
    getTenantKYCStatusMock.mockRejectedValue(new Error("network error"));
    renderDues();
    await flush();
    await flush();

    const buttons = Array.from(container!.querySelectorAll("button")).map((b) => b.textContent || "");
    expect(buttons.some((txt) => /^pay$/i.test(txt.trim()))).toBe(false);
  });
});

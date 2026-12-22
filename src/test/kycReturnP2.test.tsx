import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LocaleProvider } from "@/i18n";

const { getDigiLockerStatusMock, navigateMock } = vi.hoisted(() => ({
  getDigiLockerStatusMock: vi.fn(),
  navigateMock: vi.fn(),
}));

vi.mock("@tanstack/react-router", async () => {
  const actual = await vi.importActual<typeof import("@tanstack/react-router")>("@tanstack/react-router");
  return { ...actual, useNavigate: () => navigateMock };
});

vi.mock("@/api/kyc", () => ({
  getDigiLockerStatus: getDigiLockerStatusMock,
}));

import { TenantKYCReturnView } from "@/routes/tenant/kyc-return";

async function flush(): Promise<void> {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe("C3-FE-02: KYCReturnPage localizes failures and maps expiry codes", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    getDigiLockerStatusMock.mockReset();
    navigateMock.mockReset();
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

  it("maps CONSENT_EXPIRED to localized expired state", async () => {
    getDigiLockerStatusMock.mockResolvedValue({
      verification: { status: "failed", failure_reason: "CONSENT_EXPIRED" },
    });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    await act(async () => {
      root.render(
        <LocaleProvider>
          <QueryClientProvider client={qc}>
            <TenantKYCReturnView />
          </QueryClientProvider>
        </LocaleProvider>
      );
    });
    await flush();
    expect(container.textContent).toContain("Verification session expired");
    expect(container.textContent).not.toContain("CONSENT_EXPIRED");
  });

  it("never exposes raw upstream failure_reason on generic failed state", async () => {
    getDigiLockerStatusMock.mockResolvedValue({
      verification: { status: "failed", failure_reason: "INTERNAL_VENDOR_CODE_999" },
    });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    await act(async () => {
      root.render(
        <LocaleProvider>
          <QueryClientProvider client={qc}>
            <TenantKYCReturnView />
          </QueryClientProvider>
        </LocaleProvider>
      );
    });
    await flush();
    expect(container.textContent).toContain("Verification failed via DigiLocker.");
    expect(container.textContent).not.toContain("INTERNAL_VENDOR_CODE_999");
  });
});

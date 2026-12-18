import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { ManagerMfaBootstrapModal } from "./ManagerMfaBootstrapModal";
import * as gamificationApi from "@/api/gamification";

vi.mock("@/api/gamification", async () => {
  const actual = await vi.importActual<typeof import("@/api/gamification")>("@/api/gamification");
  return {
    ...actual,
    issueOwnerManagerMfaBootstrap: vi.fn(),
  };
});

async function flushPromises() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe("ManagerMfaBootstrapModal", () => {
  const manager = { id: "mgr-1", phone: "+919876543210" };
  const issueMock = vi.mocked(gamificationApi.issueOwnerManagerMfaBootstrap);
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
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

  it("issues a single-use token, displays expiry, copies on user action, and never persists to browser storage", async () => {
    issueMock.mockResolvedValueOnce({
      bootstrap_token: "boot-secret-abc-123",
      expires_at: "2026-12-18T15:00:00Z",
      manager_id: "mgr-1",
    });

    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });

    const onClose = vi.fn();
    await act(async () => {
      root.render(<ManagerMfaBootstrapModal manager={manager} propertyId="prop-1" onClose={onClose} />);
    });
    await flushPromises();

    const tokenEl = container.querySelector('[data-testid="mfa-bootstrap-token-value"]');
    expect(tokenEl).not.toBeNull();
    expect(tokenEl?.textContent).not.toContain("boot-secret-abc-123");

    const revealBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      /reveal/i.test(b.textContent || "")
    );
    expect(revealBtn).toBeDefined();
    await act(async () => {
      revealBtn!.click();
    });
    expect(container.querySelector('[data-testid="mfa-bootstrap-token-value"]')?.textContent).toBe(
      "boot-secret-abc-123"
    );

    const copyBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      /copy token/i.test(b.textContent || "")
    );
    expect(copyBtn).toBeDefined();
    await act(async () => {
      copyBtn!.click();
    });
    expect(writeText).toHaveBeenCalledWith("boot-secret-abc-123");

    expect(JSON.stringify(localStorage)).not.toContain("boot-secret-abc-123");
    expect(JSON.stringify(sessionStorage)).not.toContain("boot-secret-abc-123");

    const closeBtn = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "Close"
    );
    expect(closeBtn).toBeDefined();
    await act(async () => {
      closeBtn!.click();
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("closes and clears immediately on property switch", async () => {
    issueMock.mockResolvedValueOnce({
      bootstrap_token: "boot-secret-prop1",
      expires_at: "2026-12-18T15:00:00Z",
      manager_id: "mgr-1",
    });

    const onClose = vi.fn();
    await act(async () => {
      root.render(<ManagerMfaBootstrapModal manager={manager} propertyId="prop-1" onClose={onClose} />);
    });
    await flushPromises();
    expect(container.querySelector('[data-testid="mfa-bootstrap-token-value"]')).not.toBeNull();

    await act(async () => {
      root.render(<ManagerMfaBootstrapModal manager={manager} propertyId="prop-2" onClose={onClose} />);
    });
    expect(onClose).toHaveBeenCalled();
  });

  it("reports unknown delivery outcome on network timeout without auto-retrying and allows explicit reissue", async () => {
    issueMock.mockRejectedValueOnce(new TypeError("Failed to fetch (network timeout)"));

    await act(async () => {
      root.render(<ManagerMfaBootstrapModal manager={manager} propertyId="prop-1" onClose={vi.fn()} />);
    });
    await flushPromises();

    expect(container.textContent).toMatch(/may have been issued on the server/i);
    expect(issueMock).toHaveBeenCalledTimes(1);

    issueMock.mockResolvedValueOnce({
      bootstrap_token: "boot-reissued-xyz",
      expires_at: "2026-12-18T15:05:00Z",
      manager_id: "mgr-1",
    });

    const reissueBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      /reissue token/i.test(b.textContent || "")
    );
    expect(reissueBtn).toBeDefined();
    await act(async () => {
      reissueBtn!.click();
    });
    await flushPromises();

    expect(container.querySelector('[data-testid="mfa-bootstrap-token-value"]')).not.toBeNull();
    expect(issueMock).toHaveBeenCalledTimes(2);
  });
});

import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  PlatformRefundDeadLetterItem,
  PlatformRefundDeadLetterDetail,
  PlatformPayoutReconciliationCase,
} from "@pg/types";
import * as platformFinanceApi from "../api/platformFinance";
import * as payoutsApi from "../api/payouts";
import { PlatformFinanceView } from "../routes/platform/finance";
import { homeForRole } from "../auth/roles";

let container: HTMLDivElement;
let root: Root;

async function renderWithQuery(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  await act(async () => {
    root.render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
  });
  await vi.waitFor(async () => {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 15));
    });
  });
}

function setTextareaValue(el: HTMLTextAreaElement, value: string) {
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
}

const sampleDeadLetter: PlatformRefundDeadLetterItem = {
  command_id: 101,
  command_type: "cashfree_refund_dispatch",
  command_status: "dead_letter",
  property_id: "prop-1",
  refund_id: "rf-101",
  payment_id: "pay-101",
  x_idempotency_key: "refund:rf-101",
  amount_paise: 150000,
  refund_status: "initiated",
  last_error: "gateway timeout",
  attempt_count: 5,
  max_attempts: 5,
  fence_token: 3,
  requeue_count: 0,
  created_at: new Date().toISOString(),
  dead_lettered_at: new Date().toISOString(),
};

const sampleDetail: PlatformRefundDeadLetterDetail = {
  item: sampleDeadLetter,
  audit_history: [],
};

beforeEach(() => {
  sessionStorage.clear();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

describe("Phase 3 Platform Finance UI", () => {
  it("homeForRole routes platform_ops to /platform/finance", () => {
    expect(homeForRole("platform_ops", false)).toBe("/platform/finance");
    expect(homeForRole("owner", false)).toBe("/owner/dashboard");
    expect(homeForRole("manager", false)).toBe("/manager/kitchen");
  });

  it("renders dead-letter queue, inspects command, and shows inconclusive warning on 404 reconcile", async () => {
    vi.spyOn(platformFinanceApi, "listPlatformRefundDeadLetters").mockResolvedValue({
      items: [sampleDeadLetter],
      total_count: 1,
      has_more: false,
      limit: 50,
      offset: 0,
    });
    vi.spyOn(platformFinanceApi, "getPlatformRefundDeadLetter").mockResolvedValue(sampleDetail);
    const reconcileSpy = vi
      .spyOn(platformFinanceApi, "reconcilePlatformRefundDeadLetter")
      .mockResolvedValue({
        inconclusive: true,
        outcome: "inconclusive_needs_review",
        item: { ...sampleDeadLetter, refund_status: "needs_review" },
      });

    await renderWithQuery(<PlatformFinanceView />);
    expect(container.textContent).toContain("rf-101");

    const inspectBtn = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent === "Inspect"
    )!;
    expect(inspectBtn).toBeTruthy();
    await act(async () => {
      inspectBtn.click();
    });
    await vi.waitFor(() => {
      expect(container.textContent).toContain("refund:rf-101");
    });

    const textareas = container.querySelectorAll("textarea");
    await act(async () => {
      setTextareaValue(textareas[0], "Checking Cashfree status");
    });

    const reconcileBtn = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "Reconcile"
    )!;
    expect(reconcileBtn.disabled).toBe(false);
    await act(async () => {
      reconcileBtn.click();
    });

    await vi.waitFor(() => {
      expect(reconcileSpy).toHaveBeenCalledWith(101, {
        reason: "Checking Cashfree status",
        expected_fence_token: 3,
      });
      expect(container.textContent).toContain("HTTP 404");
    });
  });

  it("requires confirmation checkbox and reason before enabling requeue", async () => {
    vi.spyOn(platformFinanceApi, "listPlatformRefundDeadLetters").mockResolvedValue({
      items: [sampleDeadLetter],
      total_count: 1,
      has_more: false,
      limit: 50,
      offset: 0,
    });
    vi.spyOn(platformFinanceApi, "getPlatformRefundDeadLetter").mockResolvedValue(sampleDetail);
    const requeueSpy = vi
      .spyOn(platformFinanceApi, "requeuePlatformRefundDeadLetter")
      .mockResolvedValue({
        inconclusive: false,
        outcome: "requeued",
        item: { ...sampleDeadLetter, command_status: "pending", requeue_count: 1 },
      });

    await renderWithQuery(<PlatformFinanceView />);

    const inspectBtn = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent === "Inspect"
    )!;
    await act(async () => {
      inspectBtn.click();
    });
    await vi.waitFor(() => {
      expect(container.textContent).toContain("Confirm Requeue");
    });

    const textareas = container.querySelectorAll("textarea");
    const requeueBtn = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "Requeue"
    )!;
    expect(requeueBtn.disabled).toBe(true);

    await act(async () => {
      setTextareaValue(textareas[1], "Verified 404, safe single retry");
    });
    // Still disabled without confirm checkbox
    expect(requeueBtn.disabled).toBe(true);

    const checkbox = container.querySelector('input[type="checkbox"]') as HTMLInputElement;
    await act(async () => {
      checkbox.click();
    });
    expect(requeueBtn.disabled).toBe(false);

    await act(async () => {
      requeueBtn.click();
    });

    await vi.waitFor(() => {
      expect(requeueSpy).toHaveBeenCalledWith(101, {
        reason: "Verified 404, safe single retry",
        confirm: true,
        expected_fence_token: 3,
      });
    });
  });

  it("renders Reconciliation Cases tab and handles checker approve/reject", async () => {
    vi.spyOn(platformFinanceApi, "listPlatformRefundDeadLetters").mockResolvedValue({
      items: [],
      total_count: 0,
      has_more: false,
      limit: 50,
      offset: 0,
    });
    vi.spyOn(payoutsApi, "listPlatformPayoutExceptions").mockResolvedValue([]);

    const sampleCase: PlatformPayoutReconciliationCase = {
      id: "case-1",
      payout_item_id: "item-1",
      proposed_status: "settled",
      utr: "UTR12345",
      notes: "Bank statement verified",
      evidence_ref: "s3://evidence/1.pdf",
      evidence_hash: "sha256:abc",
      maker_id: "maker-user-1",
      status: "pending",
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    vi.spyOn(platformFinanceApi, "listPlatformPayoutReconciliationCases").mockResolvedValue({
      cases: [sampleCase],
      total_count: 1,
      has_more: false,
    });
    const approveSpy = vi
      .spyOn(platformFinanceApi, "approvePlatformPayoutReconciliationCase")
      .mockResolvedValue({
        case: { ...sampleCase, status: "approved", checker_id: "checker-user-2" },
      });

    await renderWithQuery(<PlatformFinanceView />);

    const reconTab = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent === "Reconciliation Cases"
    )!;
    await act(async () => {
      reconTab.click();
    });

    await vi.waitFor(() => {
      expect(container.textContent).toContain("case-1");
    });

    const inspectBtn = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent === "Inspect"
    )!;
    await act(async () => {
      inspectBtn.click();
    });

    await vi.waitFor(() => {
      expect(container.textContent).toContain("Approve Case");
    });

    const approveBtn = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "Approve Case"
    )!;
    await act(async () => {
      approveBtn.click();
    });

    await vi.waitFor(() => {
      expect(approveSpy).toHaveBeenCalledWith("case-1", undefined);
      expect(container.textContent).toContain("Reconciliation case approved.");
    });
  });
});

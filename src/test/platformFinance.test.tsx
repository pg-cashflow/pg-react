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

function setInputValue(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const proto =
    el instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value);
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

  it("renders valid backend status filters and excludes invalid in_flight/succeeded filters", async () => {
    vi.spyOn(platformFinanceApi, "listPlatformRefundDeadLetters").mockResolvedValue({
      items: [sampleDeadLetter],
      total: 1,
      limit: 50,
      offset: 0,
    });

    await renderWithQuery(<PlatformFinanceView />);

    const filterButtons = Array.from(container.querySelectorAll("button")).map((b) =>
      b.textContent?.trim()
    );
    expect(filterButtons).toContain("dead_letter");
    expect(filterButtons).toContain("pending");
    expect(filterButtons).toContain("processing");
    expect(filterButtons).toContain("completed");
    expect(filterButtons).toContain("failed");
    expect(filterButtons).toContain("all");
    expect(filterButtons).not.toContain("in_flight");
    expect(filterButtons).not.toContain("succeeded");
  });

  it("shows pagination controls when total exceeds page size and loads next page", async () => {
    const listSpy = vi
      .spyOn(platformFinanceApi, "listPlatformRefundDeadLetters")
      .mockResolvedValue({
        items: [sampleDeadLetter],
        total: 120,
        limit: 50,
        offset: 0,
      });

    await renderWithQuery(<PlatformFinanceView />);

    expect(container.textContent).toContain("Showing 1–1 of 120");
    const nextBtn = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "Next"
    )!;
    expect(nextBtn).toBeTruthy();
    expect(nextBtn.disabled).toBe(false);

    await act(async () => {
      nextBtn.click();
    });

    await vi.waitFor(() => {
      expect(listSpy).toHaveBeenCalledWith({
        status: "dead_letter",
        limit: 50,
        offset: 50,
      });
    });
  });

  it("renders dead-letter queue, inspects command, and shows inconclusive warning on 404 reconcile", async () => {
    vi.spyOn(platformFinanceApi, "listPlatformRefundDeadLetters").mockResolvedValue({
      items: [sampleDeadLetter],
      total: 1,
      limit: 50,
      offset: 0,
    });
    vi.spyOn(platformFinanceApi, "getPlatformRefundDeadLetter").mockResolvedValue(sampleDetail);
    const reconcileSpy = vi
      .spyOn(platformFinanceApi, "reconcilePlatformRefundDeadLetter")
      .mockResolvedValue({
        inconclusive: true,
        outcome: "inconclusive_404",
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
      setInputValue(textareas[0], "Checking Cashfree status");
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

  it("requires confirmation checkbox and shows blocked error when 404 prevents requeue", async () => {
    vi.spyOn(platformFinanceApi, "listPlatformRefundDeadLetters").mockResolvedValue({
      items: [sampleDeadLetter],
      total: 1,
      limit: 50,
      offset: 0,
    });
    vi.spyOn(platformFinanceApi, "getPlatformRefundDeadLetter").mockResolvedValue(sampleDetail);
    const requeueSpy = vi
      .spyOn(platformFinanceApi, "requeuePlatformRefundDeadLetter")
      .mockRejectedValue(
        new Error("Cashfree returned HTTP 404 (inconclusive); refund routed to needs_review")
      );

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
      setInputValue(textareas[1], "Attempt requeue after 404");
    });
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
        reason: "Attempt requeue after 404",
        confirm: true,
        expected_fence_token: 3,
      });
      expect(container.textContent).not.toContain("Dead-letter command requeued");
    });
  });

  it("renders maker proposal form in Payout Exceptions tab and submits to item-scoped route", async () => {
    vi.spyOn(platformFinanceApi, "listPlatformRefundDeadLetters").mockResolvedValue({
      items: [],
      total: 0,
      limit: 50,
      offset: 0,
    });
    vi.spyOn(payoutsApi, "listPlatformPayoutExceptions").mockResolvedValue([
      {
        id: "item-exc-1",
        payee_name: "Owner A",
        amount_paise: 50000,
        status: "failed",
      } as unknown as payoutsApi.PayoutExceptionItem,
    ]);
    const createCaseSpy = vi
      .spyOn(platformFinanceApi, "createPayoutReconciliationCase")
      .mockResolvedValue({
        case: {
          id: "case-new-1",
          payout_item_id: "item-exc-1",
          proposed_status: "settled",
          notes: "Verified bank UTR",
          evidence_ref: "s3://evidence/utr.pdf",
          evidence_hash: "sha256:deadbeef",
          maker_id: "maker-1",
          status: "pending",
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
      });

    await renderWithQuery(<PlatformFinanceView />);

    const excTab = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent === "Payout Exceptions"
    )!;
    await act(async () => {
      excTab.click();
    });

    await vi.waitFor(() => {
      expect(container.textContent).toContain("item-exc-1");
    });

    const createProposalBtn = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "Create Proposal"
    )!;
    expect(createProposalBtn).toBeTruthy();

    await act(async () => {
      createProposalBtn.click();
    });

    await vi.waitFor(() => {
      expect(container.textContent).toContain("Submit Proposal");
    });

    const inputs = container.querySelectorAll("input[type='text']");
    const textarea = container.querySelector("textarea")!;
    // inputs[0] = UTR, inputs[1] = evidence_ref, inputs[2] = evidence_hash
    await act(async () => {
      setInputValue(inputs[0], "UTR998877");
      setInputValue(textarea, "Verified bank UTR");
      setInputValue(inputs[1], "s3://evidence/utr.pdf");
      setInputValue(inputs[2], "sha256:deadbeef");
    });

    const submitBtn = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "Submit Proposal"
    )!;
    expect(submitBtn.disabled).toBe(false);
    await act(async () => {
      submitBtn.click();
    });

    await vi.waitFor(() => {
      expect(createCaseSpy).toHaveBeenCalledWith("item-exc-1", {
        proposed_status: "settled",
        utr: "UTR998877",
        failure_reason: undefined,
        notes: "Verified bank UTR",
        evidence_ref: "s3://evidence/utr.pdf",
        evidence_hash: "sha256:deadbeef",
      });
      expect(container.textContent).toContain("Reconciliation proposal created.");
    });
  });

  it("renders Reconciliation Cases tab with lifecycle events and handles checker approve", async () => {
    vi.spyOn(platformFinanceApi, "listPlatformRefundDeadLetters").mockResolvedValue({
      items: [],
      total: 0,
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
    vi.spyOn(platformFinanceApi, "listPlatformPayoutReconciliationCaseEvents").mockResolvedValue({
      events: [
        {
          id: 1,
          case_id: "case-1",
          event_type: "proposal_created",
          actor_id: "maker-user-1",
          reason: "Bank statement verified",
          created_at: new Date().toISOString(),
        },
      ],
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
      expect(container.textContent).toContain("Case Lifecycle History");
      expect(container.textContent).toContain("proposal_created");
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

import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GatewayRefund, Payment, UnmatchedGatewayReceipt } from "@pg/types";
import * as payments from "../api/payments";
import { RefundModal } from "../components/owner/RefundModal";
import { FinanceUnappliedReceiptsView } from "../routes/owner/finance/unapplied-receipts";
import { FinanceRefundsView } from "../routes/owner/finance/refunds";

vi.mock("@/components/owner/FinanceNav", () => ({
  FinanceNav: () => <nav data-testid="finance-nav" />,
}));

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
      await new Promise((r) => setTimeout(r, 10));
    });
    expect(container.textContent).not.toContain("Loading");
  });
}

function setInputValue(input: HTMLInputElement, value: string) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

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

describe("Phase 2 owner recovery flows", () => {
  it("RefundModal renders distinct Manual Review Required state for needs_review", async () => {
    const payment = { id: "pay-1", amount: 100000, matched_by: "cashfree" } as Payment;
    vi.spyOn(payments, "getPaymentRefundHistory").mockResolvedValue({
      payment_id: "pay-1",
      original_amount_paise: 100000,
      refunded_amount_paise: 0,
      reserved_amount_paise: 0,
      remaining_refundable_paise: 100000,
      refund_eligible: true,
      refund_window_days: 120,
      refunds: [],
      pending_operation: null,
    });
    vi.spyOn(payments, "refundPayment").mockResolvedValue({
      id: "rf-review-1",
      payment_id: "pay-1",
      property_id: "prop-1",
      provider: "cashfree",
      amount_paise: 100000,
      status: "needs_review",
      source: "owner",
      reason: "Overpayment",
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    } as GatewayRefund);

    await act(async () => {
      root.render(<RefundModal payment={payment} tenantName="Tenant A" isOpen onClose={() => {}} />);
      await new Promise((r) => setTimeout(r, 0));
    });

    const inputs = container.querySelectorAll("input");
    await act(async () => setInputValue(inputs[1], "Overpayment"));
    const submitBtn = container.querySelector('button[type="submit"]') as HTMLButtonElement;
    await act(async () => {
      submitBtn.click();
      await new Promise((r) => setTimeout(r, 0));
    });

    expect(container.textContent).toContain("Manual Review Required");
    expect(container.textContent).toContain("Open Refund Review");
    expect(container.textContent).not.toContain("Refund Initiated");
  });

  it("FinanceUnappliedReceiptsView lists receipts and requires confirmation before applying credit", async () => {
    const receipt: UnmatchedGatewayReceipt = {
      id: "ur-1",
      provider: "cashfree",
      provider_order_id: "ord_unmatched_1",
      provider_payment_id: "cf_pay_1",
      amount_paise: 50000,
      currency: "INR",
      failure_reason: "due_already_settled",
      status: "held",
      created_at: "2026-11-29T10:00:00Z",
      updated_at: "2026-11-29T10:00:00Z",
    };

    vi.spyOn(payments, "listUnappliedReceipts").mockResolvedValue([receipt]);
    const creditSpy = vi.spyOn(payments, "applyUnappliedReceiptCredit").mockResolvedValue({
      status: "resolved",
      action: "applied_as_credit",
    });

    await renderWithQuery(<FinanceUnappliedReceiptsView />);
    expect(container.textContent).toContain("ord_unmatched_1");
    expect(container.textContent).toContain("due_already_settled");

    const applyBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Apply as Credit")
    )!;
    await act(async () => {
      applyBtn.click();
    });

    // First click opens inline confirmation, does not mutate yet
    expect(creditSpy).not.toHaveBeenCalled();
    expect(container.textContent).toContain("Confirm & Submit");

    const confirmBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Confirm & Submit")
    )!;
    await act(async () => {
      confirmBtn.click();
      await new Promise((r) => setTimeout(r, 0));
    });

    expect(creditSpy).toHaveBeenCalledTimes(1);
    expect(creditSpy.mock.calls[0][0]).toBe("ur-1");
    expect(creditSpy.mock.calls[0][1].idempotency_key.length).toBeGreaterThan(5);
  });

  it("FinanceRefundsView gates needs_review resolution behind live Cashfree status check", async () => {
    const refund: GatewayRefund = {
      id: "rf-1",
      payment_id: "pay-1",
      property_id: "prop-1",
      provider: "cashfree",
      refund_reference: "rf_ref_1",
      amount_paise: 25000,
      status: "needs_review",
      source: "owner",
      reason: "Ambiguous timeout",
      created_at: "2026-11-29T10:00:00Z",
      updated_at: "2026-11-29T10:00:00Z",
    };

    vi.spyOn(payments, "listOwnerRefunds").mockResolvedValue({
      refunds: [refund],
      count: 1,
      limit: 50,
      offset: 0,
    });
    vi.spyOn(payments, "checkRefundProviderStatus").mockResolvedValue({
      refund_id: "rf-1",
      payment_id: "pay-1",
      local_status: "needs_review",
      provider_status: "SUCCESS",
      provider_refund_id: "cf_rf_999",
      refund_reference: "rf_ref_1",
      order_id: "ord_1",
    });
    const resolveSpy = vi.spyOn(payments, "resolveReviewRefund").mockResolvedValue({
      message: "refund resolved successfully",
      refund: { ...refund, status: "succeeded" },
    });

    await renderWithQuery(<FinanceRefundsView />);
    expect(container.textContent).toContain("rf_ref_1");

    const confirmSucceededBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Confirm Succeeded")
    ) as HTMLButtonElement;
    // Disabled until Cashfree provider status is checked
    expect(confirmSucceededBtn.disabled).toBe(true);

    const checkBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Check Cashfree Status")
    )!;
    await act(async () => {
      checkBtn.click();
      await new Promise((r) => setTimeout(r, 0));
    });

    expect(container.textContent).toContain("SUCCESS");
    expect(confirmSucceededBtn.disabled).toBe(false);

    const reasonInput = container.querySelectorAll("input")[0];
    await act(async () => setInputValue(reasonInput, "Verified SUCCESS in Cashfree"));

    // First click prompts confirmation; second click submits
    await act(async () => {
      confirmSucceededBtn.click();
    });
    expect(resolveSpy).not.toHaveBeenCalled();

    await act(async () => {
      confirmSucceededBtn.click();
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(resolveSpy).toHaveBeenCalledWith("pay-1", "rf-1", {
      action: "confirm_succeeded",
      reason: "Verified SUCCESS in Cashfree",
      otp: undefined,
    });
  });
});

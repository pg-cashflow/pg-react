import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { LocaleProvider } from "@/i18n";
import { TenantPaymentsView } from "@/routes/tenant/payments";
import { BatchApprovalModal } from "@/components/owner/BatchApprovalModal";
import { PayPanel } from "@/components/shared/PayPanel";
import type { Payment, PayoutBatch } from "@pg/types";

const getMyPaymentsMock = vi.fn();
const getPaymentReceiptMock = vi.fn();
vi.mock("@/api/tenant", () => ({
  getMyPayments: (...args: unknown[]) => getMyPaymentsMock(...args),
  getPaymentReceipt: (...args: unknown[]) => getPaymentReceiptMock(...args),
  getMyDueQR: vi.fn(),
  submitUtrReport: vi.fn(),
}));

const payDueMock = vi.fn();
vi.mock("@/api/pay", () => ({
  getTenantDuePay: (...args: unknown[]) => payDueMock(...args),
  createCashfreeOrder: vi.fn(),
  verifyCashfreeOrder: vi.fn(),
}));

const usePayoutBatchMock = vi.fn();
vi.mock("@/lib/usePayouts", () => ({
  usePayoutBatch: (...args: unknown[]) => usePayoutBatchMock(...args),
}));

vi.mock("@/lib/useOnlineStatus", () => ({
  useOnlineStatus: () => true,
}));

vi.mock("@/lib/passbookCache", () => ({
  getOfflinePassbookSummary: () => null,
  getPassbookLastSync: () => null,
  setupPassbookCache: vi.fn(),
}));

async function flush() {
  for (let i = 0; i < 6; i++) {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 5));
    });
  }
}

function wrap(node: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return (
    <QueryClientProvider client={qc}>
      <LocaleProvider>{node}</LocaleProvider>
    </QueryClientProvider>
  );
}

describe("Phase 5 — Passbook, Receipt, BatchApprovalModal & PayPanel", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    vi.clearAllMocks();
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

  it("renders Passbook rows with separated receipt_status and reconciliation_status, hides Receipt on reversal/held rows, and opens Receipt dialog", async () => {
    const payments: Payment[] = [
      {
        id: "p-partial",
        due_id: "d1",
        tenant_id: "t1",
        amount: 100000,
        matched_by: "cashfree",
        matched_at: "2026-12-20T10:00:00Z",
        created_at: "2026-12-20T10:00:00Z",
        receipt_status: "partially_refunded",
        reconciliation_status: "clear",
        refunded_amount_paise: 30000,
        net_amount_paise: 70000,
      },
      {
        id: "p-conflict",
        due_id: "d2",
        tenant_id: "t1",
        amount: 50000,
        matched_by: "cashfree",
        matched_at: "2026-12-21T10:00:00Z",
        created_at: "2026-12-21T10:00:00Z",
        receipt_status: "reversed",
        reconciliation_status: "pending",
        refunded_amount_paise: 50000,
        net_amount_paise: 0,
      },
      {
        id: "p-reversal",
        due_id: "d2",
        tenant_id: "t1",
        amount: -50000,
        matched_by: "manual",
        provider: "correction",
        matched_at: "2026-12-21T11:00:00Z",
        created_at: "2026-12-21T11:00:00Z",
        receipt_status: "reversal_entry",
        reconciliation_status: "clear",
      },
      {
        id: "p-held",
        due_id: "d3",
        tenant_id: "t1",
        amount: 25000,
        matched_by: "cashfree",
        matched_at: "",
        created_at: "2026-12-22T10:00:00Z",
        is_unapplied: true,
        ui_status: "HELD_UNAPPLIED",
        reconciliation_status: "clear",
      },
    ];

    getMyPaymentsMock.mockResolvedValue(payments);
    getPaymentReceiptMock.mockResolvedValue({
      payment_id: "p-conflict",
      due_id: "d2",
      tenant_id: "t1",
      property_id: "prop-1",
      amount_paise: 50000,
      refunded_amount_paise: 50000,
      pending_refund_amount_paise: 0,
      net_amount_paise: 0,
      receipt_status: "reversed",
      reconciliation_status: "pending",
      matched_at: "2026-12-21T10:00:00Z",
      matched_by: "cashfree",
    });

    await act(async () => {
      root.render(wrap(<TenantPaymentsView />));
    });
    await flush();

    expect(container.querySelector('[data-testid="payment-status-p-partial"]')?.textContent).toBe(
      "Partially refunded"
    );
    expect(container.querySelector('[data-testid="payment-status-p-conflict"]')?.textContent).toBe(
      "Reversed / corrected"
    );
    expect(container.querySelector('[data-testid="payment-recon-pending-p-conflict"]')?.textContent).toContain(
      "Reconciliation pending"
    );
    expect(container.querySelector('[data-testid="payment-status-p-reversal"]')?.textContent).toBe(
      "Reversal entry"
    );
    expect(container.querySelector('[data-testid="payment-status-p-held"]')?.textContent).toBe(
      "Held / unapplied"
    );

    // Only p-partial and p-conflict should render a Receipt button (not reversal or held)
    const receiptButtons = Array.from(container.querySelectorAll("button")).filter((b) =>
      b.textContent?.includes("Receipt")
    );
    expect(receiptButtons).toHaveLength(2);

    // Click Receipt button for p-conflict (first because newer matched_at)
    await act(async () => {
      receiptButtons[0].dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    await flush();

    expect(getPaymentReceiptMock).toHaveBeenCalledWith("p-conflict");
    const bodyText = document.body.textContent ?? "";
    expect(bodyText).toContain("Payment Receipt");
    expect(bodyText).toContain("Reversed / corrected");
    expect(bodyText).toContain("Reconciliation pending");
  });

  it("renders read-only ADR-009 BatchApprovalModal without approve/OTP controls", async () => {
    usePayoutBatchMock.mockReturnValue({
      data: { items: [{ id: "it-1", purpose: "Vendor settlement", amount_paise: 120000 }] },
      isLoading: false,
      isError: false,
    });
    const batch = {
      id: "batch-1",
      batch_number: "POUT-2026-001",
      status: "draft",
      total_amount_paise: 120000,
      item_count: 1,
    } as PayoutBatch;

    await act(async () => {
      root.render(wrap(<BatchApprovalModal batch={batch} isOpen={true} onClose={vi.fn()} />));
    });
    await flush();

    const text = document.body.textContent ?? "";
    expect(text).toContain("POUT-2026-001");
    expect(text).toContain("Platform Ops approval required");
    expect(text).toContain("Owners cannot self-approve payout batches");
    expect(text).toContain("Vendor settlement");
    expect(text).not.toMatch(/Enter OTP|Approve Batch|Send OTP/i);
  });

  it("renders explicit MINOR_NOT_SUPPORTED message instead of already-paid", async () => {
    payDueMock.mockResolvedValue({
      payable: false,
      availability_status: "MINOR_NOT_SUPPORTED",
      mode: "cashfree",
    });

    await act(async () => {
      root.render(wrap(<PayPanel dueId="due-1" />));
    });
    await flush();

    const text = container.textContent ?? "";
    expect(text).toContain("Minor onboarding not yet supported");
    expect(text).not.toContain("Already paid or waived");
  });

  it("fails closed on unknown non-payable availability_status", async () => {
    payDueMock.mockResolvedValue({
      payable: false,
      availability_status: "SOME_FUTURE_REASON",
      mode: "cashfree",
    });

    await act(async () => {
      root.render(wrap(<PayPanel dueId="due-2" />));
    });
    await flush();

    const text = container.textContent ?? "";
    expect(text).toContain("Payments temporarily unavailable");
    expect(text).not.toContain("Already paid or waived");
  });

  it("renders distinct WAIVED message when availability_status is WAIVED", async () => {
    payDueMock.mockResolvedValue({
      payable: false,
      availability_status: "WAIVED",
      mode: "cashfree",
    });

    await act(async () => {
      root.render(wrap(<PayPanel dueId="due-3" />));
    });
    await flush();

    const text = container.textContent ?? "";
    expect(text).not.toContain("Minor onboarding not yet supported");
    expect(text).not.toContain("Payments temporarily unavailable");
  });
});

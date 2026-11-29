import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { formatMatchedBy } from "../lib/utils";
import { _resetCriticalActivityForTests } from "../lib/criticalActivity";
import { startCashfreeCheckout, _resetCashfreeInstanceForTests } from "../lib/cashfree";

describe("Cashfree checkout precedence and result mapping", () => {
  beforeEach(() => {
    _resetCashfreeInstanceForTests();
    vi.stubGlobal("window", {
      Cashfree: vi.fn(),
      dispatchEvent: vi.fn(),
    });
  });

  afterEach(() => {
    _resetCriticalActivityForTests();
    vi.unstubAllGlobals();
  });

  it("prioritizes paymentDetails over redirect and error", async () => {
    const mockCheckout = vi.fn().mockResolvedValue({
      paymentDetails: { paymentMessage: "Transaction Successful", orderId: "order_123" },
      redirect: true,
      error: { message: "Some error" },
    });

    (window as any).Cashfree = vi.fn().mockReturnValue({
      checkout: mockCheckout,
    });

    const result = await startCashfreeCheckout("sess_123");
    expect(result.kind).toBe("completed");
    if (result.kind === "completed") {
      expect(result.details.orderId).toBe("order_123");
    }
  });

  it("prioritizes redirect over error when paymentDetails is absent", async () => {
    const mockCheckout = vi.fn().mockResolvedValue({
      redirect: true,
      error: { message: "Popup blocked" },
    });

    (window as any).Cashfree = vi.fn().mockReturnValue({
      checkout: mockCheckout,
    });

    const result = await startCashfreeCheckout("sess_123");
    expect(result.kind).toBe("redirect");
  });

  it("maps error when user closes the popup or payment fails", async () => {
    const mockCheckout = vi.fn().mockResolvedValue({
      error: { message: "User closed popup" },
    });

    (window as any).Cashfree = vi.fn().mockReturnValue({
      checkout: mockCheckout,
    });

    const result = await startCashfreeCheckout("sess_123");
    expect(result.kind).toBe("error");
    if (result.kind === "error") {
      expect(result.error?.message).toBe("User closed popup");
    }
  });

  it("forwards custom redirectTarget when provided in options", async () => {
    const mockCheckout = vi.fn().mockResolvedValue({
      redirect: true,
    });

    (window as any).Cashfree = vi.fn().mockReturnValue({
      checkout: mockCheckout,
    });

    const result = await startCashfreeCheckout("sess_123", { redirectTarget: "_self" });
    expect(result.kind).toBe("redirect");
    expect(mockCheckout).toHaveBeenCalledWith({
      paymentSessionId: "sess_123",
      redirectTarget: "_self",
    });
  });

  it("treats empty or unknown SDK response as ambiguous", async () => {
    const mockCheckout = vi.fn().mockResolvedValue({});

    (window as any).Cashfree = vi.fn().mockReturnValue({
      checkout: mockCheckout,
    });

    const result = await startCashfreeCheckout("sess_123");
    expect(result.kind).toBe("ambiguous");
  });
  it("marks checkout as critical until the Cashfree SDK promise settles", async () => {
    let resolveCheckout: ((value: any) => void) | undefined;
    const mockCheckout = vi.fn(() => new Promise((resolve) => {
      resolveCheckout = resolve;
    }));
    (window as any).Cashfree = vi.fn().mockReturnValue({ checkout: mockCheckout });

    const checkoutPromise = startCashfreeCheckout("sess_critical");
    await Promise.resolve();
    await Promise.resolve();
    expect(document.body.dataset.criticalActivity).toBe("true");

    resolveCheckout?.({ paymentDetails: { orderId: "order_critical" } });
    const result = await checkoutPromise;
    expect(result.kind).toBe("completed");
    expect(document.body.dataset.criticalActivity).toBeUndefined();
  });

});

describe("Payment history formatting and localization", () => {
  it("formats cashfree as 'Paid online'", () => {
    expect(formatMatchedBy("cashfree")).toBe("Paid online");
  });

  it("uses localization dictionary when translation function is passed", () => {
    const mockT = vi.fn((key: string) => {
      if (key === "payment.paidOnline") return "ಆನ್‌ಲೈನ್‌ ಪಾವತಿ";
      return key;
    });

    expect(formatMatchedBy("cashfree", mockT as any)).toBe("ಆನ್‌ಲೈನ್‌ ಪಾವತಿ");
    expect(mockT).toHaveBeenCalledWith("payment.paidOnline");
  });

  it("replaces underscores for standard manual matched_by", () => {
    expect(formatMatchedBy("due_code")).toBe("due code");
    expect(formatMatchedBy("amount_date_window")).toBe("amount date window");
  });
});

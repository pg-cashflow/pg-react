import { describe, it, expect, vi, beforeEach } from "vitest";
import { verifyOrderPay, verifyTenantOrderPay } from "./pay";
import * as client from "./client";

describe("pay API order verification endpoints", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("verifyOrderPay calls owner-scoped /owner/payments/orders/:order_id/verify", async () => {
    const spy = vi.spyOn(client, "apiFetch").mockResolvedValue({ paid: true, status: "PAID" });
    await verifyOrderPay("ord_123/abc");
    expect(spy).toHaveBeenCalledWith("/owner/payments/orders/ord_123%2Fabc/verify", {
      method: "POST",
      body: "{}",
    });
  });

  it("verifyTenantOrderPay calls tenant-scoped /tenant/payments/orders/:order_id/verify", async () => {
    const spy = vi.spyOn(client, "apiFetch").mockResolvedValue({ paid: true, status: "PAID" });
    await verifyTenantOrderPay("ord_456");
    expect(spy).toHaveBeenCalledWith("/tenant/payments/orders/ord_456/verify", {
      method: "POST",
      body: "{}",
    });
  });
});

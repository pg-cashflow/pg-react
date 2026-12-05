import { describe, expect, it, vi, beforeEach } from "vitest";
import * as payoutsApi from "@/api/payouts";

const mockApiFetch = vi.fn();

vi.mock("@/api/client", () => ({
  apiFetch: (...args: unknown[]) => mockApiFetch(...args),
  apiFetchBlob: vi.fn(),
  unwrapList: (d: Record<string, unknown>, k: string) => (d[k] as unknown[]) ?? [],
}));

beforeEach(() => {
  mockApiFetch.mockReset();
});

describe("C9-04 Unified departure settlement APIs", () => {
  it("calls existing backend departure create, settle, and cash-disburse endpoints", async () => {
    mockApiFetch
      .mockResolvedValueOnce({ departure: { id: "dep-1", status: "initiated" } })
      .mockResolvedValueOnce({
        departure: { id: "dep-1", status: "settled" },
        net_refund_paise: 500000,
      })
      .mockResolvedValueOnce({ departure: { id: "dep-1", status: "disbursed" } });

    const created = await (payoutsApi as Record<string, Function>).createTenantDeparture("ten-1", {
      planned_vacate_date: "2026-12-31",
    });
    expect(created.departure.id).toBe("dep-1");
    expect(mockApiFetch).toHaveBeenNthCalledWith(
      1,
      "/owner/tenants/ten-1/departures",
      expect.objectContaining({ method: "POST" })
    );

    const settled = await (payoutsApi as Record<string, Function>).settleDeparture("dep-1", {
      actual_vacate_date: "2026-12-31",
      settlement_mode: "offline_cash",
    });
    expect(settled.net_refund_paise).toBe(500000);
    expect(mockApiFetch).toHaveBeenNthCalledWith(
      2,
      "/owner/departures/dep-1/settle",
      expect.objectContaining({ method: "POST" })
    );

    const disbursed = await payoutsApi.disburseDepartureCash("dep-1", {
      receipt_ref: "CASH-RCPT-01",
      otp: "123456",
    });
    expect(disbursed.departure.status).toBe("disbursed");
    expect(mockApiFetch).toHaveBeenNthCalledWith(
      3,
      "/owner/departures/dep-1/disburse-cash",
      expect.objectContaining({ method: "POST" })
    );
  });
});

import { describe, expect, it } from "vitest";
import { getBusinessCalendarDate } from "@/lib/utils";

describe("C9-02 Kitchen business timezone calendar date", () => {
  it("resolves UTC 19:00 on Dec 3 as Dec 4 in Asia/Kolkata", () => {
    const utcLateEvening = new Date("2026-12-03T19:00:00Z"); // 00:30 IST on 2026-12-04
    expect(getBusinessCalendarDate(utcLateEvening, 0, "Asia/Kolkata")).toBe("2026-12-04");
  });

  it("applies dayOffset in the business timezone", () => {
    const utcLateEvening = new Date("2026-12-03T19:00:00Z");
    expect(getBusinessCalendarDate(utcLateEvening, -1, "Asia/Kolkata")).toBe("2026-12-03");
    expect(getBusinessCalendarDate(utcLateEvening, 1, "Asia/Kolkata")).toBe("2026-12-05");
  });
});

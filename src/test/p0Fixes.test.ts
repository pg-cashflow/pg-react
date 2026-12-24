import { describe, expect, it } from "vitest";
import { resolveSearchResultPath } from "@/components/search/GlobalSearch";
import { navItemsForRole } from "@/lib/navIndex";
import type { SearchResult } from "@/api/search";

describe("P0 #4A — GlobalSearch deterministic route resolution & navIndex", () => {
  const base = (type: SearchResult["type"], id = "id-1", path?: string): SearchResult => ({
    type,
    id,
    title: "Test Item",
    subtitle: "Sub",
    path,
  });

  it("maps every owner API search result type without server path (never /undefined)", () => {
    expect(resolveSearchResultPath("owner", base("tenant"))).toBe("/owner/tenants");
    expect(resolveSearchResultPath("owner", base("due"))).toBe("/owner/dues");
    expect(resolveSearchResultPath("owner", base("payment"))).toBe("/owner/payments");
    expect(resolveSearchResultPath("owner", base("payment_report"))).toBe("/owner/reports");
    expect(resolveSearchResultPath("owner", base("join_request"))).toBe("/owner/joins");
    expect(resolveSearchResultPath("owner", base("event"))).toBe("/owner/events");
    expect(resolveSearchResultPath("owner", base("document"))).toBe("/owner/kyc");
    expect(resolveSearchResultPath("owner", base("inspection"))).toBe("/owner/facility");
    expect(resolveSearchResultPath("owner", base("hazard"))).toBe("/owner/facility");
    expect(resolveSearchResultPath("owner", base("violation"))).toBe("/owner/facility");
  });

  it("maps manager and tenant search results deterministically without silent unrelated fallbacks", () => {
    expect(resolveSearchResultPath("manager", base("inspection", "insp-42"))).toBe("/manager/inspections/insp-42");
    expect(resolveSearchResultPath("manager", base("hazard"))).toBe("/manager/hazards");
    expect(resolveSearchResultPath("manager", base("violation"))).toBe("/manager/violations");
    expect(resolveSearchResultPath("manager", base("tenant"))).toBeNull();
    expect(resolveSearchResultPath("tenant", base("due"))).toBe("/tenant/dues");
    expect(resolveSearchResultPath("tenant", base("payment"))).toBe("/tenant/payments");
    expect(resolveSearchResultPath("tenant", base("join_request"))).toBeNull();
    expect(resolveSearchResultPath("platform_ops", base("payment"))).toBe("/platform/finance");
  });

  it("rejects external, protocol-relative, backslash, and control-char paths inside resolver", () => {
    expect(resolveSearchResultPath("owner", base("tenant", "1", "https://evil.example"))).toBe("/owner/tenants");
    expect(resolveSearchResultPath("owner", base("tenant", "1", "//evil.example"))).toBe("/owner/tenants");
    expect(resolveSearchResultPath("owner", base("tenant", "1", "/\\evil.example"))).toBe("/owner/tenants");
    expect(resolveSearchResultPath("owner", base("tenant", "1", "/owner\n/evil"))).toBe("/owner/tenants");
  });

  it("includes owner payouts, attendance, and platform finance in navIndex", () => {
    const ownerPaths = navItemsForRole("owner").map((i) => i.path);
    expect(ownerPaths).toContain("/owner/payouts");
    expect(ownerPaths).toContain("/owner/attendance");
    expect(navItemsForRole("platform_ops").map((i) => i.path)).toContain("/platform/finance");
  });
});

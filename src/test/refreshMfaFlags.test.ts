import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { User } from "@pg/types";
import { executeRefresh, getLastRefreshMfaFlags, stopProactiveRefresh } from "@/api/client";
import { refreshSession } from "@/api/auth";
import { setStoredUser } from "@/auth/storage";
import { handleSyncMessage, onRefreshSyncMessage, setAccessToken, type RefreshSyncMessage } from "@/auth/tokenStore";

describe("C2-FE-01: token-bound refreshSession and cross-tab MFA flag preservation", () => {
  const user: User = {
    id: "mgr-10",
    role: "manager",
    phone: "+919876543220",
    property_id: "prop-1",
    tenant_id: null,
  };

  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    setAccessToken(null, false);
    setStoredUser(user);
    stopProactiveRefresh();
  });

  afterEach(() => {
    stopProactiveRefresh();
    vi.restoreAllMocks();
  });

  it("preserves mfa_required and mfa_verified from /auth/refresh response through refreshSession()", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          token: "tok-refresh-1",
          user,
          mfa_required: false,
          mfa_verified: true,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );

    const res = await refreshSession();
    expect(res.token).toBe("tok-refresh-1");
    expect(res.mfa_required).toBe(false);
    expect(res.mfa_verified).toBe(true);
    expect(getLastRefreshMfaFlags("tok-refresh-1")).toEqual({ mfa_required: false, mfa_verified: true });
    expect(getLastRefreshMfaFlags("tok-other")).toBeNull();
  });

  it("never applies token A's MFA flags to token B when refresh A is superseded by a new token", async () => {
    // Seed cached flags from refresh A
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          token: "tok-A",
          user,
          mfa_required: false,
          mfa_verified: true,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );
    await executeRefresh(null);
    expect(getLastRefreshMfaFlags("tok-A")).toEqual({ mfa_required: false, mfa_verified: true });

    // Start refresh B that resolves slowly, while token C is installed concurrently
    let resolveFetch!: (val: Response) => void;
    vi.spyOn(globalThis, "fetch").mockReturnValueOnce(
      new Promise<Response>((resolve) => {
        resolveFetch = resolve;
      })
    );
    const pendingRefresh = executeRefresh("tok-A");

    // Token C replaces A while refresh B is in flight (revision advances)
    setAccessToken("tok-C", false);
    expect(getLastRefreshMfaFlags("tok-A")).toBeNull();
    expect(getLastRefreshMfaFlags("tok-C")).toBeNull();

    // Refresh B resolves late with stale flags — must NOT attach to tok-C
    resolveFetch(
      new Response(
        JSON.stringify({
          token: "tok-B",
          user,
          mfa_required: false,
          mfa_verified: true,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );
    const returned = await pendingRefresh;
    expect(returned).toBe("tok-C");
    expect(getLastRefreshMfaFlags("tok-A")).toBeNull();
    expect(getLastRefreshMfaFlags("tok-B")).toBeNull();
    expect(getLastRefreshMfaFlags("tok-C")).toBeNull();
  });

  it("clears cached MFA flags on early return when currentToken already changed", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({ token: "tok-A", user, mfa_required: false, mfa_verified: true }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );
    await executeRefresh(null);
    expect(getLastRefreshMfaFlags("tok-A")).toEqual({ mfa_required: false, mfa_verified: true });

    // Another token replaces tok-A before executeRefresh("tok-old") runs
    setAccessToken("tok-new", false);
    const returned = await executeRefresh("tok-old");
    expect(returned).toBe("tok-new");
    expect(getLastRefreshMfaFlags("tok-A")).toBeNull();
    expect(getLastRefreshMfaFlags("tok-new")).toBeNull();
  });

  it("clears cached MFA flags on logout (setAccessToken(null))", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({ token: "tok-ok", user, mfa_required: false, mfa_verified: true }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );
    await executeRefresh(null);
    expect(getLastRefreshMfaFlags("tok-ok")).toEqual({ mfa_required: false, mfa_verified: true });

    setAccessToken(null, false);
    expect(getLastRefreshMfaFlags("tok-ok")).toBeNull();
    expect(getLastRefreshMfaFlags(null)).toBeNull();
  });

  it("clears cached MFA flags when refresh fails", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({ token: "tok-ok", user, mfa_required: false, mfa_verified: true }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );
    await executeRefresh(null);
    expect(getLastRefreshMfaFlags("tok-ok")).toEqual({ mfa_required: false, mfa_verified: true });

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ error: "unauthorized" }), {
        status: 401,
        headers: { "Content-Type": "application/json" }
      })
    );
    await executeRefresh("tok-ok");
    expect(getLastRefreshMfaFlags("tok-ok")).toBeNull();
  });

  it("forwards boolean MFA flags in cross-tab REFRESH_COMPLETED sync messages", () => {
    const received: RefreshSyncMessage[] = [];
    const unsubscribe = onRefreshSyncMessage((msg) => {
      received.push(msg);
    });
    try {
      handleSyncMessage({
        data: {
          type: "REFRESH_COMPLETED",
          token: "tok-sync-1",
          user,
          failedToken: null,
          mfa_required: true,
          mfa_verified: false,
        },
      });
      expect(received).toHaveLength(1);
      expect(received[0]).toMatchObject({
        type: "REFRESH_COMPLETED",
        token: "tok-sync-1",
        mfa_required: true,
        mfa_verified: false,
      });
    } finally {
      unsubscribe();
    }
  });
});

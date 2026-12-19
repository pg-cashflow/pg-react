import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  scheduleProactiveRefresh,
  stopProactiveRefresh,
  executeRefresh,
  getLastRefreshError,
  requestTokenRefresh,
  apiFetch,
  apiFetchBlob,
  apiUpload,
} from "./client";
import { getAccessToken, handleSyncMessage, setAccessToken } from "../auth/tokenStore";
import { getStoredUser, setStoredUser } from "../auth/storage";

describe("api/client proactive refresh", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    stopProactiveRefresh();
    setAccessToken(null);
    setStoredUser(null);
    delete (navigator as unknown as { locks?: unknown }).locks;
  });

  afterEach(() => {
    stopProactiveRefresh();
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.restoreAllMocks();
    delete (navigator as unknown as { locks?: unknown }).locks;
  });

  it("proactive refresh fires at minute 12 and rotates token into tokenStore", async () => {
    setAccessToken("old-access-token");
    setStoredUser({ id: "u1", role: "owner", phone: "+910000000000" });

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        token: "fresh-access-token-12m",
        user: { id: "u1", role: "owner", phone: "+910000000000" },
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    scheduleProactiveRefresh(); // 12 minutes

    // Minute 11: should not have refreshed yet
    vi.advanceTimersByTime(11 * 60 * 1000);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(getAccessToken()).toBe("old-access-token");

    // Advance to minute 12: fires
    await vi.advanceTimersByTimeAsync(1 * 60 * 1000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(getAccessToken()).toBe("fresh-access-token-12m");
    expect(getStoredUser()?.id).toBe("u1");

    // Re-arms for next cycle: advance another 12 minutes
    await vi.advanceTimersByTimeAsync(12 * 60 * 1000);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("proactive refresh routes through navigator.locks to prevent cross-tab refresh race", async () => {
    const lockRequestSpy = vi.fn().mockImplementation((_name, cb) => cb());
    Object.defineProperty(navigator, "locks", {
      value: { request: lockRequestSpy },
      configurable: true,
      writable: true,
    });

    setAccessToken("token-to-rotate");
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        token: "new-token-locked",
        user: { id: "u1", role: "owner", phone: "+910000000000" },
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    scheduleProactiveRefresh(1000);
    await vi.advanceTimersByTimeAsync(1000);

    expect(lockRequestSpy).toHaveBeenCalledWith("pg_token_refresh", expect.any(Function));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(getAccessToken()).toBe("new-token-locked");
  });

  it("reactive refresh re-arms proactive refresh timer (Bug 3 fix)", async () => {
    setAccessToken("stale-token");
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        token: "reactive-refreshed-token",
        user: { id: "u1", role: "owner", phone: "+910000000000" },
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    // Call reactive refresh directly
    const res = await requestTokenRefresh("stale-token");
    expect(res).toBe("reactive-refreshed-token");
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Proactive refresh should now be armed for minute 12
    await vi.advanceTimersByTimeAsync(12 * 60 * 1000);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("apiFetch 401 dispatches pg:unauthorized exactly once when refresh fails (Bug 4 fix)", async () => {
    setAccessToken("bad-token");
    const unauthorizedSpy = vi.fn();
    window.addEventListener("pg:unauthorized", unauthorizedSpy);

    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url.includes("/auth/refresh")) {
        return Promise.resolve({
          ok: false,
          status: 401,
          json: async () => ({ error: "AUTH_ACCESS_REVOKED" }),
        });
      }
      return Promise.resolve({
        ok: false,
        status: 401,
        json: async () => ({ error: "Unauthorized" }),
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(apiFetch("/owner/properties")).rejects.toThrow("Session expired or unauthorized");

    // Exactly one pg:unauthorized event should have been dispatched
    expect(unauthorizedSpy).toHaveBeenCalledTimes(1);

    window.removeEventListener("pg:unauthorized", unauthorizedSpy);
  });

  it("apiFetch throws the 503 error when refresh fails with 503 instead of false session expiration", async () => {
    setAccessToken("current-token");
    setStoredUser({ id: "u1", role: "tenant", phone: "+919000000000" });
    const unauthorizedSpy = vi.fn();
    window.addEventListener("pg:unauthorized", unauthorizedSpy);

    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url.includes("/auth/refresh")) {
        return Promise.resolve({
          ok: false,
          status: 503,
          json: async () => ({ error: "Database unavailable", message: "Database unavailable" }),
        });
      }
      return Promise.resolve({
        ok: false,
        status: 401,
        json: async () => ({ error: "Unauthorized" }),
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(apiFetch("/tenant/dues")).rejects.toMatchObject({
      status: 503,
      message: "Database unavailable",
    });

    // Session should remain preserved
    expect(unauthorizedSpy).not.toHaveBeenCalled();
    expect(getStoredUser()).not.toBeNull();

    window.removeEventListener("pg:unauthorized", unauthorizedSpy);
  });


  it("executeRefresh handles revoked session (AUTH_ACCESS_REVOKED) without retry loop", async () => {
    setAccessToken("expiring-token");
    setStoredUser({ id: "u1", role: "tenant", phone: "+919000000000" });

    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
      json: async () => ({ error: "AUTH_ACCESS_REVOKED" }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const unauthorizedSpy = vi.fn();
    window.addEventListener("pg:unauthorized", unauthorizedSpy);

    const result = await executeRefresh("expiring-token");
    expect(result).toBeNull();
    expect(getAccessToken()).toBeNull();
    expect(getStoredUser()).toBeNull();
    expect(unauthorizedSpy).toHaveBeenCalledTimes(1);

    window.removeEventListener("pg:unauthorized", unauthorizedSpy);
  });

  it("stopProactiveRefresh cancels any scheduled timer", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    scheduleProactiveRefresh(5000);
    stopProactiveRefresh();

    await vi.advanceTimersByTimeAsync(10000);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("does not restore a token after logout during refresh", async () => {
    setAccessToken("old-token");
    let respond!: (value: unknown) => void;
    vi.stubGlobal("fetch", vi.fn(() => new Promise((resolve) => { respond = resolve; })));
    const pending = executeRefresh("old-token");
    setAccessToken(null);
    setStoredUser(null);
    respond({ ok: true, json: async () => ({ token: "late-token", user: { id: "old-user", role: "owner" } }) });
    expect(await pending).toBeNull();
    expect(getAccessToken()).toBeNull();
    expect(getStoredUser()).toBeNull();
  });

  it("does not clear a newer session when an older refresh is rejected", async () => {
    setAccessToken("old-token");
    let respond!: (value: unknown) => void;
    vi.stubGlobal("fetch", vi.fn(() => new Promise((resolve) => { respond = resolve; })));
    const pending = executeRefresh("old-token");
    setAccessToken("new-login-token");
    respond({ ok: false, status: 401, json: async () => ({ error: "old session revoked" }) });
    expect(await pending).toBe("new-login-token");
    expect(getAccessToken()).toBe("new-login-token");
  });

  it("converts SyntaxError into clean ApiError when server returns non-JSON body", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => {
        throw new SyntaxError("Unexpected token '<', \"<!doctype \"... is not valid JSON");
      },
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(apiFetch("/test-path")).rejects.toThrow(
      "Server returned an invalid response (expected JSON, received HTML or malformed body). Ensure pg-go is running with the latest routes."
    );
  });

  it("apiFetch retried 401 does not clear session or dispatch pg:unauthorized if token refresh succeeded", async () => {
    setAccessToken("valid-token");
    setStoredUser({ id: "u1", role: "tenant", phone: "+919000000000" });
    const unauthorizedSpy = vi.fn();
    window.addEventListener("pg:unauthorized", unauthorizedSpy);

    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url.includes("/auth/refresh")) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({ token: "new-valid-token", user: { id: "u1", role: "tenant", phone: "+919000000000" } }),
        });
      }
      return Promise.resolve({
        ok: false,
        status: 401,
        json: async () => ({ error: "Scoped unauthorized on this resource", code: "auth.scopedUnauthorized" }),
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(apiFetch("/restricted-endpoint")).rejects.toThrow();

    // pg:unauthorized should NOT have been dispatched
    expect(unauthorizedSpy).not.toHaveBeenCalled();
    // Access token should still exist (refreshed token)
    expect(getAccessToken()).toBe("new-valid-token");
    expect(getStoredUser()).not.toBeNull();

    window.removeEventListener("pg:unauthorized", unauthorizedSpy);
  });

  it("apiFetch handles step-up 401 without clearing session or triggering refresh", async () => {
    setAccessToken("owner-token");
    setStoredUser({ id: "owner-1", role: "owner", phone: "+919000000000" });
    const unauthorizedSpy = vi.fn();
    window.addEventListener("pg:unauthorized", unauthorizedSpy);

    const fetchMock = vi.fn().mockImplementation((url) => {
      if (url.includes("/auth/refresh")) {
        throw new Error("Refresh should not be called on step-up challenge");
      }
      return Promise.resolve({
        ok: false,
        status: 401,
        clone: () => ({
          json: async () => ({
            error: "step-up authentication required: valid otp must be provided",
            code: "auth.stepUpRequired",
          }),
        }),
        json: async () => ({
          error: "step-up authentication required: valid otp must be provided",
          code: "auth.stepUpRequired",
        }),
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      apiFetch("/owner/refunds", {
        method: "POST",
        body: JSON.stringify({ amount_paise: 5000 }),
      })
    ).rejects.toMatchObject({
      status: 401,
      code: "auth.stepUpRequired",
      message: "step-up authentication required: valid otp must be provided",
    });

    expect(unauthorizedSpy).not.toHaveBeenCalled();
    expect(getAccessToken()).toBe("owner-token");
    expect(getStoredUser()).not.toBeNull();

    window.removeEventListener("pg:unauthorized", unauthorizedSpy);
  });

  it("apiFetch replays idempotent writes after token refresh", async () => {
    setAccessToken("expired-token");
    setStoredUser({ id: "owner-1", role: "owner", phone: "+919000000000" });

    let callCount = 0;
    const fetchMock = vi.fn().mockImplementation((url, init) => {
      if (url.includes("/auth/refresh")) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({ token: "new-token-after-refresh", user: { id: "owner-1", role: "owner" } }),
        });
      }
      callCount++;
      if (callCount === 1) {
        return Promise.resolve({
          ok: false,
          status: 401,
          clone: () => ({ json: async () => ({ error: "Token expired", code: "auth.invalidToken" }) }),
          json: async () => ({ error: "Token expired", code: "auth.invalidToken" }),
        });
      }
      const auth = init && init.headers ? init.headers["Authorization"] : "";
      expect(auth).toBe("Bearer new-token-after-refresh");
      return Promise.resolve({
        ok: true,
        status: 200,
        json: async () => ({ success: true, refund_id: "ref-123" }),
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await apiFetch("/owner/refunds", {
      method: "POST",
      headers: { "Idempotency-Key": "idemp-key-xyz" },
      body: JSON.stringify({ amount_paise: 1000 }),
    });

    expect(result).toEqual({ success: true, refund_id: "ref-123" });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(getAccessToken()).toBe("new-token-after-refresh");
  });

  it("normalizes Headers instance and tuple array headers without dropping custom headers", async () => {
    setAccessToken("initial-token");
    setStoredUser({ id: "user-1", role: "tenant", phone: "+919000000000" });
    let capturedHeadersInstance: any;
    let capturedTupleHeaders: any;

    const fetchMock = vi.fn().mockImplementation((_url: string, init?: RequestInit) => {
      if (!capturedHeadersInstance) {
        capturedHeadersInstance = init?.headers;
      } else {
        capturedTupleHeaders = init?.headers;
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        json: async () => ({ ok: true }),
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    // Call 1: With a Headers instance
    const h = new Headers();
    h.set("Idempotency-Key", "headers-instance-key-1");
    h.set("X-Custom-Trace", "trace-123");
    await apiFetch("/test/headers-instance", { method: "POST", headers: h, body: "{}" });

    // Call 2: With a tuple array
    const tuples: [string, string][] = [
      ["Idempotency-Key", "tuple-key-2"],
      ["X-Custom-Tuple", "tuple-456"],
    ];
    await apiFetch("/test/tuples", { method: "POST", headers: tuples, body: "{}" });

    expect(capturedHeadersInstance["idempotency-key"]).toBe("headers-instance-key-1");
    expect(capturedHeadersInstance["x-custom-trace"]).toBe("trace-123");
    expect(capturedHeadersInstance["Authorization"]).toBe("Bearer initial-token");

    expect(capturedTupleHeaders["Idempotency-Key"]).toBe("tuple-key-2");
    expect(capturedTupleHeaders["X-Custom-Tuple"]).toBe("tuple-456");
    expect(capturedTupleHeaders["Authorization"]).toBe("Bearer initial-token");
  });
});


describe("api/client non-JSON error bodies", () => {
  beforeEach(() => {
    setAccessToken("tok");
    setStoredUser({ id: "u1", role: "tenant", phone: "+910000000000" });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    setAccessToken(null);
    setStoredUser(null);
  });

  it("turns an HTML 502 from the edge into a friendly ApiError, not a raw TypeError", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response("<html><body>Bad gateway</body></html>", {
          status: 502,
          headers: { "content-type": "text/html" },
        })
      )
    );
    await expect(apiFetch("/tenant/dues")).rejects.toMatchObject({
      name: "ApiError",
      status: 502,
      message: expect.stringMatching(/temporarily unavailable/i),
    });
  });

  it("keeps a short plain-text error body as the message", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("upstream timeout", { status: 504 }))
    );
    await expect(apiFetch("/tenant/dues")).rejects.toMatchObject({
      name: "ApiError",
      status: 504,
      message: "upstream timeout",
    });
  });

  it("still surfaces JSON error code and message unchanged", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: "nope", code: "request.invalidBody" }), {
          status: 400,
          headers: { "content-type": "application/json" },
        })
      )
    );
    await expect(apiFetch("/tenant/dues")).rejects.toMatchObject({
      status: 400,
      code: "request.invalidBody",
      message: "nope",
    });
  });

  it("coordinates refresh via localStorage lease fallback when navigator.locks is unavailable", async () => {
    const origLocks = navigator.locks;
    Object.defineProperty(navigator, "locks", {
      value: undefined,
      configurable: true,
    });
    let sawLeaseDuringFetch = false;
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async () => {
        sawLeaseDuringFetch = localStorage.getItem("pg_token_refresh_lock") !== null;
        return new Response(JSON.stringify({ token: "leased-token", user: { id: "u1", role: "tenant" } }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      })
    );

    try {
      const tok = await requestTokenRefresh("tok");
      expect(tok).toBe("leased-token");
      expect(sawLeaseDuringFetch).toBe(true);
      expect(localStorage.getItem("pg_token_refresh_lock")).toBeNull();
    } finally {
      Object.defineProperty(navigator, "locks", {
        value: origLocks,
        configurable: true,
      });
    }
  });
});

describe("api/client cross-tab refresh coordination", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    stopProactiveRefresh();
    setAccessToken(null, false);
    setStoredUser(null);
    localStorage.clear();
    sessionStorage.clear();
    delete (navigator as unknown as { locks?: unknown }).locks;
  });

  afterEach(() => {
    stopProactiveRefresh();
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.restoreAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    delete (navigator as unknown as { locks?: unknown }).locks;
  });

  it("consumes leader BroadcastChannel REFRESH_COMPLETED without calling /auth/refresh or storing token in storage", async () => {
    setAccessToken("stale-token", false);
    setStoredUser({ id: "u1", role: "owner", phone: "+910000000000" });
    localStorage.setItem(
      "pg_token_refresh_lock",
      JSON.stringify({ owner: "other-tab", expiresAt: Date.now() + 10_000 })
    );
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const pending = requestTokenRefresh("stale-token");
    await vi.advanceTimersByTimeAsync(20);

    // Leader tab finishes refresh and broadcasts result
    handleSyncMessage({
      data: {
        type: "REFRESH_COMPLETED",
        token: "leader-new-token",
        user: { id: "u1", role: "owner", phone: "+910000000000" },
        failedToken: "stale-token",
      },
    });

    await vi.advanceTimersByTimeAsync(60);
    const tok = await pending;
    expect(tok).toBe("leader-new-token");
    expect(getAccessToken()).toBe("leader-new-token");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(JSON.stringify(localStorage)).not.toContain("leader-new-token");
    expect(JSON.stringify(sessionStorage)).not.toContain("leader-new-token");
    localStorage.removeItem("pg_token_refresh_lock");
  });

  it("does not trigger competing refresh when another tab holds an active lease until timeout", async () => {
    setAccessToken("stale-token", false);
    localStorage.setItem(
      "pg_token_refresh_lock",
      JSON.stringify({ owner: "active-leader", expiresAt: Date.now() + 10_000 })
    );
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const pending = requestTokenRefresh("stale-token");
    await vi.advanceTimersByTimeAsync(5_100);

    const tok = await pending;
    expect(tok).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(getLastRefreshError()?.message).toContain("timed out");
    localStorage.removeItem("pg_token_refresh_lock");
  });

  it("recovers after an expired leader lease", async () => {
    setAccessToken("stale-token", false);
    localStorage.setItem(
      "pg_token_refresh_lock",
      JSON.stringify({ owner: "crashed-leader", expiresAt: Date.now() - 1_000 })
    );
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ token: "recovered-token", user: { id: "u1", role: "owner" } }), {
        status: 200,
        headers: { "content-type": "application/json" },
      })
    );
    vi.stubGlobal("fetch", fetchMock);

    const tok = await requestTokenRefresh("stale-token");
    expect(tok).toBe("recovered-token");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem("pg_token_refresh_lock")).toBeNull();
  });

  it("ignores stale or mismatched-account BroadcastChannel refresh results and propagates REFRESH_FAILED", async () => {
    setAccessToken("stale-token", false);
    setStoredUser({ id: "u1", role: "owner", phone: "+910000000000" });
    localStorage.setItem(
      "pg_token_refresh_lock",
      JSON.stringify({ owner: "other-tab", expiresAt: Date.now() + 10_000 })
    );
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const pending = requestTokenRefresh("stale-token");
    await vi.advanceTimersByTimeAsync(20);

    // Mismatched failedToken -> ignored
    handleSyncMessage({
      data: {
        type: "REFRESH_COMPLETED",
        token: "wrong-generation-token",
        user: { id: "u1", role: "owner" },
        failedToken: "different-token",
      },
    });
    // Mismatched user account -> ignored
    handleSyncMessage({
      data: {
        type: "REFRESH_COMPLETED",
        token: "other-account-token",
        user: { id: "u2", role: "owner" },
        failedToken: "stale-token",
      },
    });
    expect(getAccessToken()).toBe("stale-token");

    // Matching REFRESH_FAILED -> propagates cleanly without fetch
    handleSyncMessage({
      data: {
        type: "REFRESH_FAILED",
        failedToken: "stale-token",
        status: 401,
        message: "session revoked",
        code: "auth.accessRevoked",
      },
    });

    await vi.advanceTimersByTimeAsync(60);
    const tok = await pending;
    expect(tok).toBeNull();
    expect(getAccessToken()).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(getLastRefreshError()?.status).toBe(401);
    localStorage.removeItem("pg_token_refresh_lock");
  });

  it("aborts waiting refresh on logout (SESSION_ENDED) and ignores subsequent REFRESH_COMPLETED", async () => {
    setAccessToken("stale-token", false);
    setStoredUser({ id: "u1", role: "owner", phone: "+910000000000" });
    localStorage.setItem(
      "pg_token_refresh_lock",
      JSON.stringify({ owner: "other-tab", expiresAt: Date.now() + 10_000 })
    );
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const pending = requestTokenRefresh("stale-token");
    await vi.advanceTimersByTimeAsync(20);

    // Another tab logs out while this tab is waiting
    handleSyncMessage({ data: { type: "SESSION_ENDED" } });
    // Even if a late REFRESH_COMPLETED arrives, it must be ignored
    handleSyncMessage({
      data: {
        type: "REFRESH_COMPLETED",
        token: "post-logout-token",
        user: { id: "u1", role: "owner" },
        failedToken: "stale-token",
      },
    });

    await vi.advanceTimersByTimeAsync(60);
    const tok = await pending;
    expect(tok).toBeNull();
    expect(getAccessToken()).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    localStorage.removeItem("pg_token_refresh_lock");
  });
});

describe("C2-FE-01 terminal 401 auth.accessRevoked handling", () => {
  beforeEach(() => {
    stopProactiveRefresh();
    setAccessToken("active-token", false);
    setStoredUser({ id: "u1", role: "owner", phone: "+910000000000" });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("apiFetch terminates session on 401 auth.accessRevoked without calling refresh", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
      clone() {
        return {
          json: async () => ({ error: "access revoked", code: "auth.accessRevoked" }),
        };
      },
      json: async () => ({ error: "access revoked", code: "auth.accessRevoked" }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const events: CustomEvent[] = [];
    const listener = (e: Event) => events.push(e as CustomEvent);
    window.addEventListener("pg:unauthorized", listener);

    await expect(apiFetch("/api/owner/dashboard")).rejects.toMatchObject({
      status: 401,
      code: "auth.accessRevoked",
    });

    window.removeEventListener("pg:unauthorized", listener);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(getAccessToken()).toBeNull();
    expect(events).toHaveLength(1);
    expect(events[0].detail?.reason).toBe("access_revoked");
  });

  it("apiFetchBlob terminates session on 401 auth.accessRevoked without calling refresh", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
      clone() {
        return {
          json: async () => ({ error: "access revoked", code: "auth.accessRevoked" }),
        };
      },
      json: async () => ({ error: "access revoked", code: "auth.accessRevoked" }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const events: CustomEvent[] = [];
    const listener = (e: Event) => events.push(e as CustomEvent);
    window.addEventListener("pg:unauthorized", listener);

    await expect(apiFetchBlob("/api/owner/receipts/1/pdf")).rejects.toMatchObject({
      status: 401,
      code: "auth.accessRevoked",
    });

    window.removeEventListener("pg:unauthorized", listener);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(getAccessToken()).toBeNull();
    expect(events).toHaveLength(1);
    expect(events[0].detail?.reason).toBe("access_revoked");
  });

  it("apiUpload terminates session on 401 auth.accessRevoked without background refresh", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    class MockXHR {
      status = 401;
      responseText = JSON.stringify({ error: "access revoked", code: "auth.accessRevoked" });
      timeout = 0;
      withCredentials = false;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      onabort: (() => void) | null = null;
      ontimeout: (() => void) | null = null;
      upload = { onprogress: null as ((e: ProgressEvent) => void) | null };
      open() {}
      setRequestHeader() {}
      send() {
        queueMicrotask(() => this.onload?.());
      }
      abort() {}
    }
    vi.stubGlobal("XMLHttpRequest", MockXHR);

    const events: CustomEvent[] = [];
    const listener = (e: Event) => events.push(e as CustomEvent);
    window.addEventListener("pg:unauthorized", listener);

    const fd = new FormData();
    fd.append("file", new Blob(["abc"], { type: "text/plain" }), "test.txt");
    await expect(apiUpload("/api/tenant/kyc/upload", fd)).rejects.toMatchObject({
      status: 401,
      code: "auth.accessRevoked",
    });

    window.removeEventListener("pg:unauthorized", listener);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(getAccessToken()).toBeNull();
    expect(events).toHaveLength(1);
    expect(events[0].detail?.reason).toBe("access_revoked");
  });

  it("apiFetch retains refresh flow on ordinary expired 401 without auth.accessRevoked", async () => {
    const fetchMock = vi
      .fn()
      // 1st call: expired token
      .mockResolvedValueOnce({
        ok: false,
        status: 401,
        clone() {
          return { json: async () => ({ error: "token expired", code: "auth.tokenExpired" }) };
        },
        json: async () => ({ error: "token expired", code: "auth.tokenExpired" }),
      })
      // 2nd call: /api/auth/refresh succeeds
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          token: "refreshed-token",
          user: { id: "u1", role: "owner", phone: "+910000000000" },
        }),
      })
      // 3rd call: retried GET succeeds
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ ok: true }),
      });
    vi.stubGlobal("fetch", fetchMock);

    const result = await apiFetch<{ ok: boolean }>("/api/owner/dashboard");
    expect(result).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(getAccessToken()).toBe("refreshed-token");
  });
});



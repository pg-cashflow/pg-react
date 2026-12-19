import { afterEach, describe, expect, it, vi } from "vitest";
import type { ApiError } from "./client";
import { logoutSession } from "./auth";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("logoutSession", () => {
  it("does not treat a 2xx response with ok=false as completed revocation", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ ok: false, warning: "revocation pending" }), {
          status: 202,
          headers: { "Content-Type": "application/json" },
        })
      )
    );

    await expect(logoutSession()).rejects.toMatchObject({
      name: "ApiError",
      status: 503,
    } satisfies Partial<ApiError>);
  });

  it("resolves only after the server confirms revocation", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ ok: true, revoked: true }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        })
      )
    );

    await expect(logoutSession()).resolves.toEqual({ ok: true, revoked: true });
  });
  it("sends the captured access token as a Bearer header", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true, revoked: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(logoutSession("logout-access-token")).resolves.toEqual({ ok: true, revoked: true });

    const requestInit = fetchMock.mock.calls[0]?.[1] as RequestInit | undefined;
    const headers = new Headers(requestInit?.headers);
    expect(headers.get("Authorization")).toBe("Bearer logout-access-token");
  });

  it("preserves an explicit unconfirmed revocation result", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ ok: true, revoked: false }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        })
      )
    );

    await expect(logoutSession(null)).resolves.toEqual({ ok: true, revoked: false });
  });

  it("rejects a response that omits the revocation confirmation", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        })
      )
    );

    await expect(logoutSession(null)).rejects.toMatchObject({
      name: "ApiError",
      status: 503,
    } satisfies Partial<ApiError>);
  });

});

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { logoutSessionMock, refreshSessionMock, getMfaStatusMock } = vi.hoisted(() => ({
  logoutSessionMock: vi.fn(),
  refreshSessionMock: vi.fn(),
  getMfaStatusMock: vi.fn(),
}));

vi.mock("@/api/auth", () => ({
  exchangeFirebaseToken: vi.fn(),
  refreshSession: refreshSessionMock,
  logoutSession: logoutSessionMock,
  getMfaStatus: getMfaStatusMock,
}));

vi.mock("@/api/client", () => ({
  scheduleProactiveRefresh: vi.fn(),
  stopProactiveRefresh: vi.fn(),
  ApiError: class ApiError extends Error {
    status: number;
    constructor(status: number, message: string) {
      super(message);
      this.status = status;
    }
  },
}));

vi.mock("@/lib/queryClient", () => ({
  queryClient: { clear: vi.fn() },
}));

vi.mock("@/lib/session", () => ({
  clearServiceWorkerCaches: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/lib/passbookCache", () => ({
  clearPassbookCache: vi.fn(),
}));

vi.mock("@/auth/firebasePhone", () => ({
  resetFirebasePhoneAuth: vi.fn(),
  sendFirebasePhoneOtp: vi.fn(),
  confirmFirebasePhoneOtp: vi.fn(),
}));

vi.mock("@/auth/firebaseGoogle", () => ({
  completeGoogleRedirectSignIn: vi.fn().mockResolvedValue(null),
  signInWithGoogle: vi.fn(),
}));

vi.mock("@/lib/firebase", () => ({
  firebaseAuth: {},
}));

vi.mock("firebase/auth", () => ({
  signOut: vi.fn().mockResolvedValue(undefined),
}));

import { AuthProvider, useAuth } from "./context";
import {
  getLogoutStatus,
  resetLogoutCoordinatorForTests,
} from "./logoutCoordinator";
import {
  getStoredUser,
  isPendingLogout,
  setPendingLogout,
  setStoredUser,
} from "./storage";
import { getAccessToken, setAccessToken } from "./tokenStore";

describe("AUTH-02 logout reliability", () => {
  let latestAuth: ReturnType<typeof useAuth> | null = null;
  let container: HTMLDivElement | null = null;
  let root: Root | null = null;

  function Harness() {
    latestAuth = useAuth();
    return null;
  }

  async function renderProvider() {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => {
      root!.render(
        <AuthProvider>
          <Harness />
        </AuthProvider>
      );
    });
  }

  function unmountProvider() {
    if (root) {
      act(() => {
        root!.unmount();
      });
      root = null;
    }
    if (container) {
      container.remove();
      container = null;
    }
  }

  beforeEach(() => {
    vi.useFakeTimers();
    latestAuth = null;
    logoutSessionMock.mockReset();
    refreshSessionMock.mockReset();
    getMfaStatusMock.mockReset();
    resetLogoutCoordinatorForTests();
    setAccessToken(null);
    setStoredUser(null);
    localStorage.clear();
    sessionStorage.clear();
  });

  afterEach(() => {
    unmountProvider();
    resetLogoutCoordinatorForTests();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("attempts server logout and clears UI even when localStorage is blocked", async () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("SecurityError", "SecurityError");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("SecurityError", "SecurityError");
    });
    vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => {
      throw new DOMException("SecurityError", "SecurityError");
    });

    setAccessToken("access-jwt");
    logoutSessionMock.mockResolvedValue({ ok: true, revoked: true });

    await renderProvider();

    await act(async () => {
      await vi.runAllTimersAsync();
    });

    let result: Awaited<ReturnType<NonNullable<typeof latestAuth>["logout"]>> | undefined;
    await act(async () => {
      const promise = latestAuth!.logout();
      expect(getAccessToken()).toBeNull();
      expect(isPendingLogout()).toBe(true);
      result = await promise;
    });

    expect(logoutSessionMock).toHaveBeenCalledTimes(1);
    expect(logoutSessionMock).toHaveBeenCalledWith("access-jwt");
    expect(result).toEqual({ status: "revoked", sessionCleared: true });
    expect(latestAuth!.logoutStatus).toBe("revoked");
    expect(isPendingLogout()).toBe(false);
  });

  it("clears UI and succeeds server logout when localStorage quota is exceeded", async () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("QuotaExceededError", "QuotaExceededError");
    });

    setAccessToken("access-jwt");
    logoutSessionMock.mockResolvedValue({ ok: true, revoked: true });

    await renderProvider();

    await act(async () => {
      await vi.runAllTimersAsync();
    });

    let result: Awaited<ReturnType<NonNullable<typeof latestAuth>["logout"]>> | undefined;
    await act(async () => {
      result = await latestAuth!.logout();
    });

    expect(getAccessToken()).toBeNull();
    expect(getStoredUser()).toBeNull();
    expect(logoutSessionMock).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ status: "revoked", sessionCleared: true });
  });

  it("retries on server 500 and settles to unconfirmed when retries are exhausted", async () => {
    logoutSessionMock.mockRejectedValue(new Error("HTTP 500"));

    await renderProvider();

    await act(async () => {
      await vi.runAllTimersAsync();
    });

    let resolved: Awaited<ReturnType<NonNullable<typeof latestAuth>["logout"]>> | undefined;
    act(() => {
      void latestAuth!.logout().then((res) => {
        resolved = res;
      });
    });

    expect(latestAuth!.logoutStatus).toBe("pending");

    await act(async () => {
      await vi.runAllTimersAsync();
    });

    expect(logoutSessionMock).toHaveBeenCalledTimes(5);
    expect(resolved).toEqual({ status: "unconfirmed", sessionCleared: true });
    expect(latestAuth!.logoutStatus).toBe("unconfirmed");
    expect(isPendingLogout()).toBe(true);
  });

  it("treats network timeout as unconfirmed while clearing UI immediately", async () => {
    setAccessToken("access-jwt");
    logoutSessionMock.mockRejectedValue(new TypeError("Failed to fetch"));

    await renderProvider();

    await act(async () => {
      await vi.runAllTimersAsync();
    });

    let resolved: Awaited<ReturnType<NonNullable<typeof latestAuth>["logout"]>> | undefined;
    act(() => {
      void latestAuth!.logout().then((res) => {
        resolved = res;
      });
    });

    expect(getAccessToken()).toBeNull();

    await act(async () => {
      await vi.runAllTimersAsync();
    });

    expect(resolved).toEqual({ status: "unconfirmed", sessionCleared: true });
    expect(getLogoutStatus()).toBe("unconfirmed");
  });

  it("transitions status to revoked when a retry succeeds", async () => {
    logoutSessionMock
      .mockRejectedValueOnce(new Error("temporary 503"))
      .mockResolvedValueOnce({ ok: true, revoked: true });

    await renderProvider();

    await act(async () => {
      await vi.runAllTimersAsync();
    });

    let resolved: Awaited<ReturnType<NonNullable<typeof latestAuth>["logout"]>> | undefined;
    act(() => {
      void latestAuth!.logout().then((res) => {
        resolved = res;
      });
    });

    await act(async () => {
      await vi.runAllTimersAsync();
    });

    expect(logoutSessionMock).toHaveBeenCalledTimes(2);
    expect(resolved).toEqual({ status: "revoked", sessionCleared: true });
    expect(latestAuth!.logoutStatus).toBe("revoked");
    expect(isPendingLogout()).toBe(false);
  });

  it("deduplicates concurrent logout calls into one revocation workflow", async () => {
    let resolveLogout!: (v: { ok: boolean; revoked: boolean }) => void;
    logoutSessionMock.mockImplementation(
      () =>
        new Promise<{ ok: boolean; revoked: boolean }>((resolve) => {
          resolveLogout = resolve;
        })
    );

    await renderProvider();

    await act(async () => {
      await vi.runAllTimersAsync();
    });

    let p1!: Promise<unknown>;
    let p2!: Promise<unknown>;
    act(() => {
      p1 = latestAuth!.logout();
      p2 = latestAuth!.logout();
    });

    expect(logoutSessionMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveLogout({ ok: true, revoked: true });
      const [r1, r2] = await Promise.all([p1, p2]);
      expect(r1).toEqual({ status: "revoked", sessionCleared: true });
      expect(r2).toEqual({ status: "revoked", sessionCleared: true });
    });
  });

  it("continues pending logout retries after AuthProvider unmounts", async () => {
    logoutSessionMock
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce({ ok: true, revoked: true });

    await renderProvider();

    await act(async () => {
      await vi.runAllTimersAsync();
    });

    let resolved: unknown;
    act(() => {
      void latestAuth!.logout().then((res) => {
        resolved = res;
      });
    });

    unmountProvider();

    await act(async () => {
      await vi.runAllTimersAsync();
    });

    expect(logoutSessionMock).toHaveBeenCalledTimes(2);
    expect(resolved).toEqual({ status: "revoked", sessionCleared: true });
    expect(getLogoutStatus()).toBe("revoked");
  });

  it("does not claim revoked on reload when pending-logout marker is present", async () => {
    setPendingLogout(true);
    logoutSessionMock.mockRejectedValue(new Error("still offline"));

    await renderProvider();

    // Before retries finish, status must not falsely report revoked
    expect(getLogoutStatus()).not.toBe("revoked");

    await act(async () => {
      await vi.runAllTimersAsync();
    });

    expect(logoutSessionMock).toHaveBeenCalled();
    expect(latestAuth!.logoutStatus).toBe("unconfirmed");
  });
  it("marks an explicit revoked=false response unconfirmed without retrying", async () => {
    setAccessToken("access-jwt");
    logoutSessionMock.mockResolvedValue({ ok: true, revoked: false });

    await renderProvider();
    await act(async () => {
      await vi.runAllTimersAsync();
    });

    let result: Awaited<ReturnType<NonNullable<typeof latestAuth>["logout"]>> | undefined;
    await act(async () => {
      result = await latestAuth!.logout();
    });

    expect(logoutSessionMock).toHaveBeenCalledTimes(1);
    expect(logoutSessionMock).toHaveBeenCalledWith("access-jwt");
    expect(result).toEqual({ status: "unconfirmed", sessionCleared: true });
    expect(latestAuth!.logoutStatus).toBe("unconfirmed");
    expect(isPendingLogout()).toBe(false);
  });

  it("reuses the captured Bearer token after a transient logout failure", async () => {
    setAccessToken("access-jwt");
    logoutSessionMock
      .mockRejectedValueOnce(new Error("temporary 503"))
      .mockResolvedValueOnce({ ok: true, revoked: true });

    await renderProvider();
    await act(async () => {
      await vi.runAllTimersAsync();
    });

    let result: Awaited<ReturnType<NonNullable<typeof latestAuth>["logout"]>> | undefined;
    act(() => {
      void latestAuth!.logout().then((value) => {
        result = value;
      });
    });
    await act(async () => {
      await vi.runAllTimersAsync();
    });

    expect(logoutSessionMock).toHaveBeenNthCalledWith(1, "access-jwt");
    expect(logoutSessionMock).toHaveBeenNthCalledWith(2, "access-jwt");
    expect(result).toEqual({ status: "revoked", sessionCleared: true });
  });

});

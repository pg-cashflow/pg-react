import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { User } from "@pg/types";

const { refreshSessionMock, getMfaStatusMock, scheduleProactiveRefreshMock } = vi.hoisted(() => ({
  refreshSessionMock: vi.fn(),
  getMfaStatusMock: vi.fn(),
  scheduleProactiveRefreshMock: vi.fn(),
}));

vi.mock("@/api/auth", () => ({
  exchangeFirebaseToken: vi.fn(),
  refreshSession: refreshSessionMock,
  logoutSession: vi.fn().mockResolvedValue({ ok: true, revoked: true }),
  getMfaStatus: getMfaStatusMock,
}));

vi.mock("@/api/client", () => ({
  scheduleProactiveRefresh: scheduleProactiveRefreshMock,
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
  firebaseAuth: { currentUser: null },
}));

import { AuthProvider, useAuth } from "@/auth/context";
import { setSessionHint, setStoredUser } from "@/auth/storage";
import { setAccessToken } from "@/auth/tokenStore";

function makeJwt(payload: Record<string, unknown>): string {
  const b64 = (obj: Record<string, unknown>) =>
    btoa(JSON.stringify(obj)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return `${b64({ alg: "HS256", typ: "JWT" })}.${b64(payload)}.sig`;
}

async function flushPromises(): Promise<void> {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe("C2-FE-01: manager MFA session restoration", () => {
  let container: HTMLDivElement;
  let root: Root;
  let latestAuth: ReturnType<typeof useAuth> | null;

  function Consumer() {
    latestAuth = useAuth();
    return (
      <div
        data-testid="status"
        data-session-status={latestAuth.sessionStatus}
        data-authenticated={String(latestAuth.isAuthenticated)}
        data-mfa-pending={String(latestAuth.mfaPending)}
        data-role={latestAuth.role ?? ""}
      />
    );
  }

  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    setAccessToken(null, false);
    refreshSessionMock.mockReset();
    getMfaStatusMock.mockReset();
    scheduleProactiveRefreshMock.mockReset();
    latestAuth = null;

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

  it("restores an unenrolled manager session to online when refresh returns mfa_required=false, mfa_verified=false", async () => {
    const manager: User = {
      id: "mgr-1",
      role: "manager",
      phone: "+919876543210",
      property_id: "prop-1",
      tenant_id: null,
    };
    setStoredUser(manager);
    setSessionHint({ hasSession: true, role: "manager" });

    // Backend omits false MFA claims from the manager access JWT
    const managerJwt = makeJwt({
      sub: manager.id,
      user_id: manager.id,
      role: "manager",
      property_id: manager.property_id,
    });
    refreshSessionMock.mockResolvedValue({
      token: managerJwt,
      user: manager,
      mfa_required: false,
      mfa_verified: false,
    });

    await act(async () => {
      root.render(
        <AuthProvider>
          <Consumer />
        </AuthProvider>
      );
    });
    await flushPromises();

    expect(latestAuth?.role).toBe("manager");
    expect(latestAuth?.sessionStatus).toBe("online");
    expect(latestAuth?.mfaPending).toBe(false);
    expect(latestAuth?.isAuthenticated).toBe(true);
    expect(getMfaStatusMock).not.toHaveBeenCalled();
    expect(scheduleProactiveRefreshMock).toHaveBeenCalled();
  });

  it("restores a manager session to online even when refresh omits MFA flags and JWT omits false claims", async () => {
    const manager: User = {
      id: "mgr-2",
      role: "manager",
      phone: "+919876543211",
      property_id: "prop-1",
      tenant_id: null,
    };
    setStoredUser(manager);
    setSessionHint({ hasSession: true, role: "manager" });

    const managerJwt = makeJwt({
      sub: manager.id,
      user_id: manager.id,
      role: "manager",
      property_id: manager.property_id,
    });
    refreshSessionMock.mockResolvedValue({
      token: managerJwt,
      user: manager,
    });

    await act(async () => {
      root.render(
        <AuthProvider>
          <Consumer />
        </AuthProvider>
      );
    });
    await flushPromises();

    expect(latestAuth?.sessionStatus).toBe("online");
    expect(latestAuth?.mfaPending).toBe(false);
    expect(latestAuth?.isAuthenticated).toBe(true);
  });

  it("transitions back to online when refreshMfaStatus returns required=false", async () => {
    const manager: User = {
      id: "mgr-3",
      role: "manager",
      phone: "+919876543212",
      property_id: "prop-1",
      tenant_id: null,
    };
    setStoredUser(manager);
    setSessionHint({ hasSession: true, role: "manager" });
    refreshSessionMock.mockResolvedValue({
      token: makeJwt({ sub: manager.id, user_id: manager.id, role: "manager" }),
      user: manager,
    });
    getMfaStatusMock.mockResolvedValue({
      required: false,
      enrolled: false,
      session_verified: false,
    });

    await act(async () => {
      root.render(
        <AuthProvider>
          <Consumer />
        </AuthProvider>
      );
    });
    await flushPromises();

    // Force an explicit MFA check with required=false, session_verified=false
    await act(async () => {
      await latestAuth?.refreshMfaStatus();
    });

    expect(getMfaStatusMock).toHaveBeenCalledTimes(1);
    expect(latestAuth?.mfaEnrolled).toBe(false);
    expect(latestAuth?.sessionStatus).toBe("online");
    expect(latestAuth?.mfaPending).toBe(false);
    expect(latestAuth?.isAuthenticated).toBe(true);
  });

  it("keeps owner in mfa_required when refresh returns mfa_required=true, mfa_verified=false", async () => {
    const owner: User = {
      id: "own-1",
      role: "owner",
      phone: "+919876543213",
      property_id: "prop-1",
      tenant_id: null,
    };
    setStoredUser(owner);
    setSessionHint({ hasSession: true, role: "owner" });

    const ownerJwt = makeJwt({
      sub: owner.id,
      user_id: owner.id,
      role: "owner",
      mfa_required: true,
    });
    refreshSessionMock.mockResolvedValue({
      token: ownerJwt,
      user: owner,
      mfa_required: true,
      mfa_verified: false,
    });
    getMfaStatusMock.mockResolvedValue({
      required: true,
      enrolled: true,
      session_verified: false,
    });

    await act(async () => {
      root.render(
        <AuthProvider>
          <Consumer />
        </AuthProvider>
      );
    });
    await flushPromises();

    expect(latestAuth?.sessionStatus).toBe("mfa_required");
    expect(latestAuth?.mfaPending).toBe(true);
    expect(latestAuth?.isAuthenticated).toBe(false);
    expect(getMfaStatusMock).toHaveBeenCalledTimes(1);
  });

  it("fails closed to mfa_required for platform_ops when MFA flags are omitted on refresh", async () => {
    const ops: User = {
      id: "ops-1",
      role: "platform_ops",
      phone: "+919876543214",
      property_id: null,
      tenant_id: null,
    };
    setStoredUser(ops);
    setSessionHint({ hasSession: true, role: "platform_ops" });

    const opsJwt = makeJwt({
      sub: ops.id,
      user_id: ops.id,
      role: "platform_ops",
    });
    refreshSessionMock.mockResolvedValue({
      token: opsJwt,
      user: ops,
    });
    getMfaStatusMock.mockResolvedValue({
      required: true,
      enrolled: true,
      session_verified: false,
    });

    await act(async () => {
      root.render(
        <AuthProvider>
          <Consumer />
        </AuthProvider>
      );
    });
    await flushPromises();

    expect(latestAuth?.sessionStatus).toBe("mfa_required");
    expect(latestAuth?.mfaPending).toBe(true);
    expect(latestAuth?.isAuthenticated).toBe(false);
    expect(getMfaStatusMock).toHaveBeenCalledTimes(1);
  });

  it("restores verified owner session to online when refresh returns mfa_required=false, mfa_verified=true", async () => {
    const owner: User = {
      id: "own-2",
      role: "owner",
      phone: "+919876543215",
      property_id: "prop-1",
      tenant_id: null,
    };
    setStoredUser(owner);
    setSessionHint({ hasSession: true, role: "owner" });

    const ownerJwt = makeJwt({
      sub: owner.id,
      user_id: owner.id,
      role: "owner",
      mfa_verified: true,
    });
    refreshSessionMock.mockResolvedValue({
      token: ownerJwt,
      user: owner,
      mfa_required: false,
      mfa_verified: true,
    });

    await act(async () => {
      root.render(
        <AuthProvider>
          <Consumer />
        </AuthProvider>
      );
    });
    await flushPromises();

    expect(latestAuth?.sessionStatus).toBe("online");
    expect(latestAuth?.mfaPending).toBe(false);
    expect(latestAuth?.isAuthenticated).toBe(true);
    expect(getMfaStatusMock).not.toHaveBeenCalled();
  });
});

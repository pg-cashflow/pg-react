import { afterEach, describe, expect, it } from "vitest";
import {
  getAccessToken,
  setAccessToken,
} from "./tokenStore";
import {
  isPendingLogout,
  getStoredUser,
  setPendingLogout,
  setStoredUser,
} from "./storage";

describe("auth logout and reload session state", () => {
  afterEach(() => {
    setAccessToken(null);
    setStoredUser(null);
    setPendingLogout(false);
    sessionStorage.clear();
    localStorage.clear();
  });

  it("clears in-memory token and stored user on logout and preserves pending-logout across reload", () => {
    setAccessToken("jwt-access-token");
    setStoredUser({
      id: "user-1",
      role: "manager",
      property_id: "prop-1",
    } as never);

    expect(getAccessToken()).toBe("jwt-access-token");
    expect(getStoredUser()?.id).toBe("user-1");

    // Simulate endSession(true) on logout
    setAccessToken(null);
    setStoredUser(null);
    setPendingLogout(true);

    // Simulate page reload before /auth/logout completes:
    // memory token is null, stored user is null, pendingLogout survives in localStorage.
    expect(getAccessToken()).toBeNull();
    expect(getStoredUser()).toBeNull();
    expect(isPendingLogout()).toBe(true);
  });
});

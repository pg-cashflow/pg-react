import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import React, { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { AuthProvider } from "@/auth/context";
import { LoginPage } from "@/routes/login";
import { LocaleProvider } from "@/i18n";
import { ThemeProvider } from "@/theme/context";
import { setAccessToken, getAccessToken } from "@/auth/tokenStore";
import { setStoredUser, setSessionHint } from "@/auth/storage";

const mockSendPhoneOtp = vi.fn<(phone: string) => Promise<void>>();
const mockVerifyPhoneOtp = vi.fn<(code: string) => Promise<string>>();
const mockResetFirebasePhoneAuth = vi.fn();
const mockExchangeFirebaseToken = vi.fn();

vi.mock("@/auth/firebasePhone", () => ({
  sendFirebasePhoneOtp: (phone: string) => mockSendPhoneOtp(phone),
  confirmFirebasePhoneOtp: (code: string) => mockVerifyPhoneOtp(code),
  resetFirebasePhoneAuth: () => mockResetFirebasePhoneAuth(),
}));

vi.mock("@/auth/firebaseGoogle", () => ({
  completeGoogleRedirectSignIn: async () => null,
  signInWithGoogle: async () => null,
  isEmbeddedWebView: () => false,
}));

vi.mock("@/api/auth", () => ({
  exchangeFirebaseToken: (...args: unknown[]) => mockExchangeFirebaseToken(...args),
  refreshSession: async () => {
    const { ApiError: ClientApiError } = await import("@/api/client");
    throw new ClientApiError(401, "missing refresh token");
  },
  logoutSession: vi.fn().mockResolvedValue({ ok: true, revoked: true }),
}));

vi.mock("@/components/layout/AuthLayout", () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock("@/components/common/ThemeToggle", () => ({
  ThemeToggle: () => <div data-testid="theme-toggle" />,
}));

let container: HTMLDivElement | null = null;
let root: Root | null = null;

async function flushEffects() {
  for (let i = 0; i < 6; i++) {
    await act(async () => {
      await Promise.resolve();
      await new Promise((r) => setTimeout(r, 10));
    });
  }
}

function setInputValue(input: HTMLInputElement, value: string) {
  const nativeSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  nativeSetter?.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

function renderLogin() {
  act(() => {
    root?.render(
      <LocaleProvider>
        <ThemeProvider>
          <AuthProvider>
            <LoginPage />
          </AuthProvider>
        </ThemeProvider>
      </LocaleProvider>
    );
  });
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  setAccessToken(null);
  setStoredUser(null);
  setSessionHint(false);
  mockSendPhoneOtp.mockReset();
  mockVerifyPhoneOtp.mockReset();
  mockResetFirebasePhoneAuth.mockReset();
  mockExchangeFirebaseToken.mockReset();
  window.history.replaceState({}, "", "/login");

  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => {
    root?.unmount();
  });
  container?.remove();
  container = null;
  root = null;
});

describe("C2E-05 Phone-login integration flow", () => {
  it("completes full phone OTP flow: normalizes +91 phone, sends OTP, verifies code, and exchanges token", async () => {
    mockSendPhoneOtp.mockResolvedValue(undefined);
    mockVerifyPhoneOtp.mockResolvedValue("firebase-phone-id-token");
    const fakeJwt = `eyJhbGciOiJIUzI1NiJ9.${btoa(JSON.stringify({ sub: "user-p1", role: "tenant", exp: 9999999999 }))}.sig`;
    mockExchangeFirebaseToken.mockResolvedValue({
      token: fakeJwt,
      user: {
        id: "user-p1",
        role: "tenant",
        name: "Priya",
        phone: "+919876543210",
        onboarding_completed: true,
      },
    });

    renderLogin();
    await flushEffects();

    const phoneInput = container!.querySelector('input[type="tel"]') as HTMLInputElement;
    expect(phoneInput).not.toBeNull();
    act(() => {
      setInputValue(phoneInput, "9876543210");
    });

    const submitBtn = container!.querySelector('button[type="submit"]') as HTMLButtonElement;
    await act(async () => {
      submitBtn.click();
    });
    await flushEffects();

    expect(mockSendPhoneOtp).toHaveBeenCalledWith("+919876543210");
    expect(container!.textContent).toContain("Enter 6-digit OTP");

    const otpInput = container!.querySelector('input[data-testid="otp-input-control"]') as HTMLInputElement;
    expect(otpInput).not.toBeNull();
    await act(async () => {
      setInputValue(otpInput, "123456");
    });
    await flushEffects();

    expect(mockVerifyPhoneOtp).toHaveBeenCalledWith("123456");
    expect(mockExchangeFirebaseToken).toHaveBeenCalledWith("firebase-phone-id-token", undefined);
    expect(getAccessToken()).toBe(fakeJwt);
  });

  it("shows OTP error on invalid code and resets back to phone step on Change phone number", async () => {
    mockSendPhoneOtp.mockResolvedValue(undefined);
    mockVerifyPhoneOtp.mockRejectedValue(Object.assign(new Error("Invalid code"), { code: "auth/invalid-verification-code" }));

    renderLogin();
    await flushEffects();

    const phoneInput = container!.querySelector('input[type="tel"]') as HTMLInputElement;
    act(() => {
      setInputValue(phoneInput, "9000000000");
    });
    const submitBtn = container!.querySelector('button[type="submit"]') as HTMLButtonElement;
    await act(async () => {
      submitBtn.click();
    });
    await flushEffects();

    const otpInput = container!.querySelector('input[data-testid="otp-input-control"]') as HTMLInputElement;
    expect(otpInput).not.toBeNull();
    await act(async () => {
      setInputValue(otpInput, "999999");
    });
    await flushEffects();

    expect(mockVerifyPhoneOtp).toHaveBeenCalledWith("999999");
    expect(container!.textContent).toContain("Invalid code");

    const changeBtn = Array.from(container!.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Change phone number")
    );
    expect(changeBtn).toBeTruthy();
    await act(async () => {
      changeBtn!.click();
    });
    await flushEffects();

    expect(mockResetFirebasePhoneAuth).toHaveBeenCalled();
    expect(container!.querySelector('input[type="tel"]')).not.toBeNull();
  });
});

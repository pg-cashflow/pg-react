import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import React, { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { AuthProvider } from "@/auth/context";
import { LoginPage } from "@/routes/login";
import { LocaleProvider } from "@/i18n";
import { ThemeProvider } from "@/theme/context";
import { ApiError } from "@/api/client";
import { setAccessToken } from "@/auth/tokenStore";
import { setStoredUser, setSessionHint } from "@/auth/storage";

const mockCompleteGoogleRedirectSignIn = vi.fn<() => Promise<string | null>>();
const mockSignInWithGoogle = vi.fn<() => Promise<string | null>>();
const mockExchangeFirebaseToken = vi.fn();

vi.mock("@/auth/firebaseGoogle", () => ({
  completeGoogleRedirectSignIn: () => mockCompleteGoogleRedirectSignIn(),
  signInWithGoogle: () => mockSignInWithGoogle(),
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

function renderLoginWithAuth() {
  act(() => {
    root?.render(
      <LocaleProvider>
        <ThemeProvider>
          <AuthProvider>
            <LoginPage />
          </AuthProvider>
        </ThemeProvider>
      </LocaleProvider>,
    );
  });
}

describe("F-03: Google redirect error surfacing on /login", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setAccessToken(null);
    setStoredUser(null);
    setSessionHint(null);
    localStorage.clear();
    sessionStorage.clear();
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

  it("displays localized account_not_found error when Google redirect exchange returns 404", async () => {
    mockCompleteGoogleRedirectSignIn.mockResolvedValueOnce("fb-id-token-123");
    mockExchangeFirebaseToken.mockRejectedValueOnce(
      new ApiError(404, "account not found", "auth.noAccount"),
    );

    renderLoginWithAuth();
    await flushEffects();

    expect(container?.textContent).toMatch(/No account found\. Please get an invite code from your owner\./i);
  });

  it("displays localized identity_merge_required error when Google redirect exchange returns 409", async () => {
    mockCompleteGoogleRedirectSignIn.mockResolvedValueOnce("fb-id-token-123");
    mockExchangeFirebaseToken.mockRejectedValueOnce(
      new ApiError(409, "identity merge required", "auth.identityMergeRequired"),
    );

    renderLoginWithAuth();
    await flushEffects();

    expect(container?.textContent).toMatch(/already exists for this email/i);
  });

  it("displays localized email_not_verified error when Google redirect exchange returns 403", async () => {
    mockCompleteGoogleRedirectSignIn.mockResolvedValueOnce("fb-id-token-123");
    mockExchangeFirebaseToken.mockRejectedValueOnce(
      new ApiError(403, "email not verified", "auth.emailNotVerified"),
    );

    renderLoginWithAuth();
    await flushEffects();

    expect(container?.textContent).toMatch(/Email address not verified\./i);
  });

  it("displays localized error when completeGoogleRedirectSignIn itself rejects", async () => {
    mockCompleteGoogleRedirectSignIn.mockRejectedValueOnce(
      new Error("Google sign-in failed"),
    );

    renderLoginWithAuth();
    await flushEffects();

    expect(container?.textContent).toMatch(/Google sign-in failed/i);
  });
});

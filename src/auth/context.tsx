import React, { createContext, useContext, useEffect, useState, useCallback, useMemo, useRef } from "react";
import type { User, UserRole, AuthTokenPayload } from "@pg/types";
import { getStoredUser, setStoredUser, getInviteCode, setInviteCode, isPendingLogout, setPendingLogout, getSessionHint, setSessionHint } from "./storage";
import { getAccessToken, setAccessToken, onAccessTokenChange } from "./tokenStore";
import { exchangeFirebaseToken, refreshSession, logoutSession, getMfaStatus } from "@/api/auth";
import { scheduleProactiveRefresh, stopProactiveRefresh, ApiError } from "@/api/client";
import { queryClient } from "@/lib/queryClient";
import { clearServiceWorkerCaches } from "@/lib/session";
import { clearPassbookCache } from "@/lib/passbookCache";
import { toE164IndianPhone } from "@/lib/utils";

export type SessionStatus = "online" | "mfa_required" | "degraded" | "anon";

function isPrivilegedRole(role: unknown): boolean {
  return role === "owner" || role === "manager" || role === "platform_ops";
}

interface AuthContextType {
  token: string | null;
  user: User | null;
  role: UserRole | null;
  userId: string | null;
  tenantId: string | null;
  isPendingJoin: boolean;
  isAuthenticated: boolean;
  mfaPending: boolean;
  mfaEnrolled: boolean | null;
  isLoading: boolean;
  sessionStatus: SessionStatus;
  isDegraded: boolean;
  justActivated: boolean;
  consumeActivation: () => void;
  triggerActivation: () => void;
  applySession: (rawToken: string, sessionUser: User, payload?: AuthTokenPayload, mfaFlags?: { mfa_required?: boolean; mfa_verified?: boolean }) => void;
  completeMfaElevation: (rawToken: string, sessionUser: User) => void;
  refreshMfaStatus: () => Promise<void>;
  sendPhoneOtp: (phone: string) => Promise<void>;
  confirmPhoneOtp: (otp: string) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  reExchangeFirebase: () => Promise<void>;
  redirectError: unknown | null;
  clearRedirectError: () => void;
  updateUser: (patch: Partial<User>) => void;
  logout: () => void;
  clearLocalSession: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function parseJwt(token: string): AuthTokenPayload | null {
  try {
    const base64Url = token.split(".")[1];
    if (!base64Url) return null;
    const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split("")
        .map((c) => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2))
        .join("")
    );
    return JSON.parse(jsonPayload);
  } catch (err) {
    console.error("Failed to parse JWT payload", err);
    return null;
  }
}

function isValidRole(role: unknown): role is UserRole {
  return role === "owner" || role === "tenant" || role === "manager" || role === "platform_ops";
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initialStored = getStoredUser();
  const [token, setTokenState] = useState<string | null>(() => getAccessToken());
  const [user, setUser] = useState<User | null>(() => initialStored);
  const [role, setRole] = useState<UserRole | null>(() =>
    initialStored && isValidRole(initialStored.role) ? initialStored.role : null
  );
  const [userId, setUserId] = useState<string | null>(() => initialStored?.id || null);
  const [tenantId, setTenantId] = useState<string | null>(() =>
    initialStored?.role === "tenant" ? initialStored.tenant_id || null : null
  );
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [justActivated, setJustActivated] = useState<boolean>(false);
  const [redirectError, setRedirectError] = useState<unknown | null>(null);

  const clearRedirectError = useCallback(() => {
    setRedirectError(null);
  }, []);

  const [sessionStatus, setSessionStatus] = useState<SessionStatus>(() =>
    initialStored ? "degraded" : "anon"
  );
  const [mfaEnrolled, setMfaEnrolled] = useState<boolean | null>(null);
  const sessionStatusRef = useRef<SessionStatus>(sessionStatus);
  sessionStatusRef.current = sessionStatus;
  const retryTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retryAttemptRef = useRef<number>(0);
  const logoutRetryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const logoutRetryAttemptRef = useRef<number>(0);
  const logoutRequestInFlightRef = useRef<boolean>(false);
  const logoutRetryCallbackRef = useRef<() => void>(() => {});

  const clearRetryTimer = useCallback(() => {
    if (retryTimeoutRef.current) {
      clearTimeout(retryTimeoutRef.current);
      retryTimeoutRef.current = null;
    }
  }, []);

  const sendPendingLogout = useCallback(async (): Promise<void> => {
    if (!isPendingLogout() || logoutRequestInFlightRef.current) return;

    logoutRequestInFlightRef.current = true;
    try {
      const result = await logoutSession();
      if (result?.ok !== true) {
        throw new Error("Server-side session revocation was not confirmed");
      }
      setPendingLogout(false);
      logoutRetryAttemptRef.current = 0;
      if (logoutRetryTimerRef.current) {
        clearTimeout(logoutRetryTimerRef.current);
        logoutRetryTimerRef.current = null;
      }
    } catch {
      // Keep the marker and HttpOnly cookie. Retry with bounded exponential
      // backoff so a transient API/DB outage does not strand a live refresh token.
      if (!logoutRetryTimerRef.current && isPendingLogout()) {
        const attempt = logoutRetryAttemptRef.current++;
        const delay = Math.min(60_000, 1_000 * 2 ** Math.min(attempt, 6));
        logoutRetryTimerRef.current = setTimeout(() => {
          logoutRetryTimerRef.current = null;
          logoutRetryCallbackRef.current();
        }, delay);
      }
    } finally {
      logoutRequestInFlightRef.current = false;
    }
  }, []);

  useEffect(() => {
    logoutRetryCallbackRef.current = () => {
      void sendPendingLogout();
    };
  }, [sendPendingLogout]);

  const endSession = useCallback((callServerLogout = false) => {
    stopProactiveRefresh();
    clearRetryTimer();
    retryAttemptRef.current = 0;
    queryClient.clear();
    clearPassbookCache();
    clearServiceWorkerCaches().catch(() => {});
    import("@/auth/firebasePhone").then((m) => m.resetFirebasePhoneAuth()).catch(() => {});
    import("@/lib/firebase")
      .then(({ firebaseAuth }) =>
        import("firebase/auth").then(({ signOut }) => signOut(firebaseAuth))
      )
      .catch(() => {});
    setAccessToken(null);
    setStoredUser(null);
    setTokenState(null);
    setUser(null);
    setRole(null);
    setUserId(null);
    setTenantId(null);
    setJustActivated(false);
    setMfaEnrolled(null);
    setSessionStatus("anon");
    setSessionHint(null);
    setInviteCode("");

    if (callServerLogout) {
      setPendingLogout(true);
      logoutRetryAttemptRef.current = 0;
      void sendPendingLogout();
    }
  }, [clearRetryTimer, sendPendingLogout]);

  const clearLocalSession = useCallback(() => {
    endSession(false);
  }, [endSession]);

  const logout = useCallback(() => {
    endSession(true);
  }, [endSession]);

  const refreshMfaStatus = useCallback(async () => {
    try {
      const st = await getMfaStatus();
      setMfaEnrolled(st.enrolled);
      if (st.required && !st.session_verified) {
        setSessionStatus("mfa_required");
      } else if (st.session_verified) {
        setSessionStatus("online");
      }
    } catch {
      setMfaEnrolled(null);
    }
  }, []);

  const applySession = useCallback((
    rawToken: string,
    sessionUser: User,
    payload?: AuthTokenPayload,
    mfaFlags?: { mfa_required?: boolean; mfa_verified?: boolean }
  ) => {
    clearRetryTimer();
    retryAttemptRef.current = 0;
    if (getStoredUser()?.id !== sessionUser.id) {
      queryClient.clear();
      clearPassbookCache();
    }
    const jwtPayload = payload ?? parseJwt(rawToken);
    const resolvedRole = sessionUser.role ?? jwtPayload?.role;
    const tid = sessionUser.tenant_id || jwtPayload?.tenant_id || null;
    const privileged = isPrivilegedRole(resolvedRole);
    const mfaVerified = mfaFlags?.mfa_verified ?? jwtPayload?.mfa_verified ?? !privileged;
    const mfaRequired = mfaFlags?.mfa_required ?? jwtPayload?.mfa_required ?? (privileged && !mfaVerified);

    setAccessToken(rawToken);
    setTokenState(rawToken);
    setUser(sessionUser);
    if (isValidRole(resolvedRole)) {
      setRole(resolvedRole);
      setSessionHint({ hasSession: true, role: resolvedRole });
    }
    setUserId(sessionUser.id || jwtPayload?.user_id || jwtPayload?.sub || null);
    setTenantId(resolvedRole === "tenant" ? tid : null);
    setStoredUser(sessionUser);

    if (privileged && (mfaRequired || !mfaVerified)) {
      setSessionStatus("mfa_required");
      void refreshMfaStatus();
    } else {
      setSessionStatus("online");
      scheduleProactiveRefresh();
    }
    setIsLoading(false);
  }, [clearRetryTimer, refreshMfaStatus]);

  const completeMfaElevation = useCallback((rawToken: string, sessionUser: User) => {
    const payload = parseJwt(rawToken) ?? undefined;
    setMfaEnrolled(true);
    applySession(rawToken, sessionUser, payload, { mfa_required: false, mfa_verified: true });
  }, [applySession]);

  const updateUser = useCallback((patch: Partial<User>) => {
    setUser((prev) => {
      if (!prev) return null;
      const next: User = { ...prev, ...patch };
      setStoredUser(next);
      return next;
    });
  }, []);

  const evaluateStored = useCallback(async () => {
    if (isPendingLogout()) {
      endSession(true);
      setIsLoading(false);
      return;
    }

    const stored = getStoredUser();
    const hint = getSessionHint();

    // Anonymous visitor with no prior session: render public routes immediately without waiting on refresh 401
    if (!stored && !hint?.hasSession) {
      setIsLoading(false);
      setSessionStatus("anon");
      return;
    }

    if (stored) {
      setUser(stored);
      if (isValidRole(stored.role)) {
        setRole(stored.role);
        setUserId(stored.id || null);
        setTenantId(stored.role === "tenant" ? stored.tenant_id || null : null);
        setSessionStatus("degraded");
      }
    } else if (hint?.role && isValidRole(hint.role)) {
      setRole(hint.role);
      setSessionStatus("degraded");
    }

    try {
      const res = await refreshSession();
      if (res?.token) {
        const freshPayload = parseJwt(res.token);
        if (freshPayload && isValidRole(res.user?.role ?? freshPayload.role)) {
          applySession(res.token, res.user, freshPayload);
          return;
        }
      }
    } catch (err: unknown) {
      // Differentiate transient errors from terminal auth errors
      const hasPriorSession = Boolean(stored || hint?.hasSession);
      if (err instanceof ApiError) {
        if (err.status === 0 || err.status === 429 || err.status >= 500) {
          // Transient failure (rate limit or server unavailable).
          // Retain degraded session from stored hints and retry with backoff.
          if (hasPriorSession) {
            setSessionStatus("degraded");
            setIsLoading(false);
            clearRetryTimer();
            const attempt = retryAttemptRef.current;
            retryAttemptRef.current += 1;
            const delay = Math.min(30000, 2000 * Math.pow(1.5, attempt)) + Math.random() * 500;
            retryTimeoutRef.current = setTimeout(() => {
              void evaluateStored();
            }, delay);
            return;
          }
        }
      } else if (err instanceof TypeError && /failed to fetch|networkerror|load failed/i.test(err.message)) {
        // Network offline: retain session without revoking
        if (hasPriorSession) {
          setSessionStatus("degraded");
          setIsLoading(false);
          return;
        }
      }

      // Terminal auth error (401, 403, or invalid refresh cookie):
      if (stored) {
        clearLocalSession();
      } else {
        setSessionHint(null);
        setRole(null);
        setSessionStatus("anon");
      }
    }

    setIsLoading(false);
  }, [applySession, clearLocalSession, endSession, clearRetryTimer]);

  const completeWithIdToken = useCallback(async (idToken: string) => {
    const priorUser = getStoredUser();
    const isFirstEntry = !priorUser;
    const res = await exchangeFirebaseToken(idToken, getInviteCode() || undefined);
    const payload = parseJwt(res.token);
    if (!payload || !isValidRole(res.user.role)) {
      throw new Error("Invalid session from server");
    }
    if (isFirstEntry && (res.user.role === "owner" || res.user.role === "manager")) {
      setJustActivated(true);
    }
    applySession(res.token, res.user, payload, {
      mfa_required: res.mfa_required,
      mfa_verified: res.mfa_verified,
    });
    setInviteCode("");
  }, [applySession]);

  useEffect(() => {
    void (async () => {
      if (!isPendingLogout() && !getAccessToken()) {
        try {
          const { completeGoogleRedirectSignIn } = await import("@/auth/firebaseGoogle");
          const redirectToken = await completeGoogleRedirectSignIn();
          if (redirectToken) {
            await completeWithIdToken(redirectToken);
            setIsLoading(false);
            return;
          }
        } catch (err: unknown) {
          setRedirectError(err);
          // Fall through to normal stored-session evaluation; user can retry login if needed
        }
      }
      await evaluateStored();
    })();

    const handleUnauthorized = () => clearLocalSession();
    const handleOnline = () => {
      if (isPendingLogout()) {
        if (logoutRetryTimerRef.current) {
          clearTimeout(logoutRetryTimerRef.current);
          logoutRetryTimerRef.current = null;
        }
        void sendPendingLogout();
      } else if (sessionStatusRef.current !== "online" || !getAccessToken()) {
        void evaluateStored();
      }
    };

    const handleSessionChanged = () => {
      if (sessionStatusRef.current !== "online" || !getAccessToken()) {
        void evaluateStored();
      }
    };
    const handleSessionEnded = () => {
      clearLocalSession();
    };
    window.addEventListener("pg:unauthorized", handleUnauthorized);
    window.addEventListener("online", handleOnline);
    window.addEventListener("pg:session_changed", handleSessionChanged);
    window.addEventListener("pg:session_ended", handleSessionEnded);
    return () => {
      window.removeEventListener("pg:unauthorized", handleUnauthorized);
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("pg:session_changed", handleSessionChanged);
      window.removeEventListener("pg:session_ended", handleSessionEnded);
      clearRetryTimer();
      if (logoutRetryTimerRef.current) {
        clearTimeout(logoutRetryTimerRef.current);
        logoutRetryTimerRef.current = null;
      }
    };
  }, [evaluateStored, clearLocalSession, clearRetryTimer, sendPendingLogout, completeWithIdToken]);

  useEffect(() => {
    return onAccessTokenChange((t) => {
      setTokenState(t);
    });
  }, []);

  const handleSendPhoneOtp = useCallback(async (phone: string) => {
    const { sendFirebasePhoneOtp } = await import("@/auth/firebasePhone");
    await sendFirebasePhoneOtp(toE164IndianPhone(phone));
  }, []);

  const handleConfirmPhoneOtp = useCallback(async (otp: string) => {
    const { confirmFirebasePhoneOtp } = await import("@/auth/firebasePhone");
    const idToken = await confirmFirebasePhoneOtp(otp);
    await completeWithIdToken(idToken);
  }, [completeWithIdToken]);

  const handleGoogleLogin = useCallback(async (): Promise<void> => {
    const { signInWithGoogle } = await import("@/auth/firebaseGoogle");
    const idToken = await signInWithGoogle();
    if (!idToken) {
      // Mobile/PWA redirect is in flight; completeGoogleRedirectSignIn handles return.
      return;
    }
    await completeWithIdToken(idToken);
  }, [completeWithIdToken]);

  const reExchangeFirebase = useCallback(async () => {
    const { firebaseAuth } = await import("@/lib/firebase");
    const current = firebaseAuth.currentUser;
    if (!current) {
      throw new Error("Sign in again to refresh your session");
    }
    const idToken = await current.getIdToken(true);
    await completeWithIdToken(idToken);
  }, [completeWithIdToken]);

  const consumeActivation = useCallback(() => {
    setJustActivated(false);
  }, []);

  const triggerActivation = useCallback(() => {
    setJustActivated(true);
  }, []);

  const isPendingJoin = role === "tenant" && !tenantId;
  const isDegraded = sessionStatus === "degraded";
  const mfaPending = sessionStatus === "mfa_required";
  const isAuthenticated = !isLoading && !!role && !mfaPending && (!!token || isDegraded);

  const contextValue = useMemo<AuthContextType>(
    () => ({
      token,
      user,
      role,
      userId,
      tenantId,
      isPendingJoin,
      isAuthenticated,
      mfaPending,
      mfaEnrolled,
      isLoading,
      sessionStatus,
      isDegraded,
      justActivated,
      consumeActivation,
      triggerActivation,
      applySession,
      completeMfaElevation,
      refreshMfaStatus,
      sendPhoneOtp: handleSendPhoneOtp,
      confirmPhoneOtp: handleConfirmPhoneOtp,
      loginWithGoogle: handleGoogleLogin,
      reExchangeFirebase,
      redirectError,
      clearRedirectError,
      updateUser,
      logout,
      clearLocalSession,
    }),
    [
      token,
      user,
      role,
      userId,
      tenantId,
      isPendingJoin,
      isAuthenticated,
      mfaPending,
      mfaEnrolled,
      isLoading,
      sessionStatus,
      isDegraded,
      justActivated,
      consumeActivation,
      triggerActivation,
      applySession,
      completeMfaElevation,
      refreshMfaStatus,
      handleSendPhoneOtp,
      handleConfirmPhoneOtp,
      handleGoogleLogin,
      reExchangeFirebase,
      redirectError,
      clearRedirectError,
      updateUser,
      logout,
      clearLocalSession,
    ]
  );

  return (
    <AuthContext.Provider value={contextValue}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};

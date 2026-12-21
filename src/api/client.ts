import { API_BASE } from "@/lib/constants";
import { getStoredLocale, getStoredUser, setStoredUser } from "@/auth/storage";
import {
  broadcastRefreshResult,
  getAccessToken,
  getAccessTokenRevision,
  onAccessTokenChange,
  onRefreshSyncMessage,
  setAccessToken,
  type RefreshSyncMessage,
} from "@/auth/tokenStore";

export class ApiError extends Error {
  status: number;
  code?: string;
  details?: Record<string, unknown>;

  constructor(status: number, message: string, code?: string, details?: Record<string, unknown>) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
    this.name = "ApiError";
  }
}

let activeRefreshPromise: Promise<string | null> | null = null;
let refreshTimer: ReturnType<typeof setTimeout> | null = null;

export function scheduleProactiveRefresh(delayMs = 12 * 60 * 1000): void {
  stopProactiveRefresh();
  refreshTimer = setTimeout(async () => {
    await requestTokenRefresh(getAccessToken());
  }, delayMs);
}

export function stopProactiveRefresh(): void {
  if (refreshTimer) {
    clearTimeout(refreshTimer);
    refreshTimer = null;
  }
}

export type RefreshMfaFlags = { mfa_required?: boolean; mfa_verified?: boolean };

let lastRefreshError: Error | null = null;
let lastRefreshMfaEntry: { token: string; flags: RefreshMfaFlags } | null = null;

function clearStaleRefreshMfaFlags(currentToken: string | null): void {
  if (lastRefreshMfaEntry && lastRefreshMfaEntry.token !== currentToken) {
    lastRefreshMfaEntry = null;
  }
}

onAccessTokenChange((t) => {
  clearStaleRefreshMfaFlags(t);
});

export function getLastRefreshError(): Error | null {
  return lastRefreshError;
}

export function getLastRefreshMfaFlags(token?: string | null): RefreshMfaFlags | null {
  if (!token || !lastRefreshMfaEntry || lastRefreshMfaEntry.token !== token) {
    return null;
  }
  return lastRefreshMfaEntry.flags;
}

export async function executeRefresh(failedToken: string | null): Promise<string | null> {
  const currentToken = getAccessToken();
  const revision = getAccessTokenRevision();
  if (currentToken && currentToken !== failedToken) {
    clearStaleRefreshMfaFlags(currentToken);
    lastRefreshError = null;
    return currentToken;
  }

  try {
    const refreshOpts: RequestInit = {
      headers: { "Content-Type": "application/json" },
      body: "{}",
    };
    const refreshHeaders = shouldAttachAppCheck()
      ? await buildRequestHeaders(refreshOpts)
      : authHeaders(refreshOpts);
    const res = await timedFetch(`${API_BASE}/auth/refresh`, {
      method: "POST",
      credentials: "include",
      headers: refreshHeaders,
    });

    if (!res.ok) {
      let errorMsg = "Session expired or unauthorized";
      let errorCode: string | undefined;
      try {
        const body = await res.json();
        errorMsg = body.message || body.error || errorMsg;
        if (typeof body.code === "string") errorCode = body.code;
      } catch {
        // ignore non-json errors
      }
      if (revision !== getAccessTokenRevision()) {
        clearStaleRefreshMfaFlags(getAccessToken());
        return getAccessToken();
      }
      lastRefreshMfaEntry = null;
      lastRefreshError = new ApiError(res.status, errorMsg, errorCode);

      if (res.status === 401 || res.status === 403) {
        const hadPriorSession = Boolean(currentToken || getStoredUser());
        setAccessToken(null);
        setStoredUser(null);
        stopProactiveRefresh();
        if (hadPriorSession) {
          window.dispatchEvent(
            new CustomEvent("pg:unauthorized", { detail: { reason: "session_ended" } })
          );
        }
      }
      broadcastRefreshResult({
        type: "REFRESH_FAILED",
        failedToken,
        status: res.status,
        message: errorMsg,
        code: errorCode,
      });
      return null;
    }

    const data = await res.json();
    if (revision !== getAccessTokenRevision()) {
      clearStaleRefreshMfaFlags(getAccessToken());
      return getAccessToken();
    }
    if (data?.token) {
      // Do not broadcast SESSION_ACTIVE during routine silent refresh;
      // share the ephemeral refresh result via BroadcastChannel so waiting tabs
      // can consume it in memory without re-rotating the shared cookie.
      setAccessToken(data.token, false);
      if (data.user) {
        setStoredUser(data.user);
      }
      scheduleProactiveRefresh();
      const mfaFlags: RefreshMfaFlags = {};
      if (typeof data.mfa_required === "boolean") mfaFlags.mfa_required = data.mfa_required;
      if (typeof data.mfa_verified === "boolean") mfaFlags.mfa_verified = data.mfa_verified;
      lastRefreshMfaEntry = Object.keys(mfaFlags).length > 0 ? { token: data.token, flags: mfaFlags } : null;
      lastRefreshError = null;
      broadcastRefreshResult({
        type: "REFRESH_COMPLETED",
        token: data.token,
        user: data.user ?? null,
        failedToken,
        ...mfaFlags,
      });
      return data.token;
    }
    lastRefreshMfaEntry = null;
    lastRefreshError = new ApiError(500, "Invalid token response from server");
    return null;
  } catch (err) {
    lastRefreshMfaEntry = null;
    lastRefreshError = err instanceof Error ? err : new Error(String(err));
    return null;
  }
}

const REFRESH_LEASE_KEY = "pg_token_refresh_lock";
const REFRESH_LEASE_TTL_MS = 10_000;

function applySyncedRefreshMessage(
  msg: RefreshSyncMessage,
  failedToken: string | null,
  revision: number
): { handled: boolean; token: string | null } {
  if (revision !== getAccessTokenRevision()) {
    clearStaleRefreshMfaFlags(getAccessToken());
    return { handled: true, token: getAccessToken() };
  }
  if (msg.failedToken !== failedToken) {
    return { handled: false, token: null };
  }
  const existingUser = getStoredUser();
  if (msg.type === "REFRESH_COMPLETED") {
    const incomingUser = msg.user && typeof msg.user === "object" ? (msg.user as { id?: unknown }) : null;
    if (existingUser?.id && (!incomingUser || typeof incomingUser.id !== "string" || existingUser.id !== incomingUser.id)) {
      return { handled: false, token: null };
    }
    setAccessToken(msg.token, false);
    if (incomingUser && typeof incomingUser.id === "string") {
      setStoredUser(msg.user as NonNullable<ReturnType<typeof getStoredUser>>);
    }
    scheduleProactiveRefresh();
    const mfaFlags: RefreshMfaFlags = {};
    if (typeof msg.mfa_required === "boolean") mfaFlags.mfa_required = msg.mfa_required;
    if (typeof msg.mfa_verified === "boolean") mfaFlags.mfa_verified = msg.mfa_verified;
    lastRefreshMfaEntry = Object.keys(mfaFlags).length > 0 ? { token: msg.token, flags: mfaFlags } : null;
    lastRefreshError = null;
    return { handled: true, token: msg.token };
  }

  lastRefreshMfaEntry = null;
  lastRefreshError = new ApiError(msg.status, msg.message, msg.code);
  if (msg.status === 401 || msg.status === 403) {
    const hadPriorSession = Boolean(getAccessToken() || existingUser);
    setAccessToken(null, false);
    setStoredUser(null);
    stopProactiveRefresh();
    if (hadPriorSession && typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("pg:unauthorized", { detail: { reason: "session_ended" } })
      );
    }
  }
  return { handled: true, token: null };
}

async function withLocalStorageRefreshLease(
  failedToken: string | null,
  revision: number,
  fn: () => Promise<string | null>
): Promise<string | null> {
  if (typeof localStorage === "undefined") {
    return fn();
  }
  const owner = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const deadline = Date.now() + 5_000;
  let acquired = false;
  // Keep callback-mutated state behind an object property. TypeScript's control-flow
  // analysis does not model assignments performed by onRefreshSyncMessage callbacks,
  // and can incorrectly narrow a captured local variable to `never` after registration.
  const syncedResult: { current: { handled: boolean; token: string | null } | null } = {
    current: null,
  };

  const unsubscribe = onRefreshSyncMessage((msg) => {
    if (syncedResult.current?.handled) return;
    const applied = applySyncedRefreshMessage(msg, failedToken, revision);
    if (applied.handled) {
      syncedResult.current = applied;
    }
  });

  try {
    while (Date.now() < deadline) {
      if (syncedResult.current?.handled) {
        return syncedResult.current.token;
      }
      if (revision !== getAccessTokenRevision()) {
        return getAccessToken();
      }
      const now = Date.now();
      let currentOwner: string | null = null;
      let currentExpires = 0;
      try {
        const raw = localStorage.getItem(REFRESH_LEASE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as { owner?: string; expiresAt?: number };
          currentOwner = typeof parsed.owner === "string" ? parsed.owner : null;
          currentExpires = typeof parsed.expiresAt === "number" ? parsed.expiresAt : 0;
        }
      } catch {
        // Ignore malformed lease payload and overwrite
      }

      if (!currentOwner || currentExpires <= now) {
        try {
          localStorage.setItem(
            REFRESH_LEASE_KEY,
            JSON.stringify({ owner, expiresAt: now + REFRESH_LEASE_TTL_MS }),
          );
          const verify = localStorage.getItem(REFRESH_LEASE_KEY);
          if (verify && JSON.parse(verify).owner === owner) {
            acquired = true;
            break;
          }
        } catch {
          // Storage blocked/full: fail closed rather than racing another tab
          lastRefreshError = new ApiError(409, "Unable to coordinate token refresh");
          return null;
        }
      }
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    if (syncedResult.current?.handled) {
      return syncedResult.current.token;
    }
    if (!acquired) {
      // Another tab holds an active lease and did not finish before the deadline;
      // fail cleanly instead of triggering a competing refresh request.
      lastRefreshError = new ApiError(409, "Token refresh coordination timed out");
      return null;
    }
    return await fn();
  } finally {
    unsubscribe();
    if (acquired) {
      try {
        const raw = localStorage.getItem(REFRESH_LEASE_KEY);
        if (raw && JSON.parse(raw).owner === owner) {
          localStorage.removeItem(REFRESH_LEASE_KEY);
        }
      } catch {
        // Ignore cleanup errors
      }
    }
  }
}

export async function requestTokenRefresh(failedToken: string | null): Promise<string | null> {
  const currentToken = getAccessToken();
  if (currentToken && currentToken !== failedToken) {
    return currentToken;
  }

  if (activeRefreshPromise) {
    return activeRefreshPromise;
  }

  const revision = getAccessTokenRevision();
  // Keep callback-mutated state behind an object property; TypeScript cannot
  // observe assignments made by the message callback during control-flow analysis.
  const syncedResult: { current: { handled: boolean; token: string | null } | null } = {
    current: null,
  };
  const unsubscribe = onRefreshSyncMessage((msg) => {
    if (syncedResult.current?.handled) return;
    const applied = applySyncedRefreshMessage(msg, failedToken, revision);
    if (applied.handled) {
      syncedResult.current = applied;
    }
  });

  if (typeof navigator !== "undefined" && navigator.locks?.request) {
    activeRefreshPromise = navigator.locks.request("pg_token_refresh", async () => {
      if (syncedResult.current?.handled) {
        return syncedResult.current.token;
      }
      return executeRefresh(failedToken);
    }).finally(() => {
      unsubscribe();
      activeRefreshPromise = null;
    });
    return activeRefreshPromise;
  }

  activeRefreshPromise = withLocalStorageRefreshLease(failedToken, revision, () =>
    executeRefresh(failedToken)
  ).finally(() => {
    unsubscribe();
    activeRefreshPromise = null;
  });
  return activeRefreshPromise;
}

export function isStepUpAuthChallenge(status: number, code?: string, _message?: string): boolean {
  if (status !== 401 || !code) return false;
  const c = code.toLowerCase();
  return (
    c.startsWith("auth.otp") ||
    c === "auth.invalidotp" ||
    c === "auth.otpexpired" ||
    c === "auth.otplocked" ||
    c === "auth.stepuprequired" ||
    c.startsWith("auth.step_up")
  );
}

function getIdempotencyHeader(headers?: HeadersInit): string | undefined {
  if (!headers) return undefined;
  try {
    const h = new Headers(headers);
    return h.get("idempotency-key") || h.get("x-idempotency-key") || undefined;
  } catch {
    if (Array.isArray(headers)) {
      for (const [key, value] of headers) {
        const lower = key.toLowerCase();
        if (lower === "idempotency-key" || lower === "x-idempotency-key") return value;
      }
      return undefined;
    }
    const obj = headers as Record<string, string>;
    for (const [key, value] of Object.entries(obj)) {
      const lower = key.toLowerCase();
      if (lower === "idempotency-key" || lower === "x-idempotency-key") return value;
    }
    return undefined;
  }
}

function isAccessRevokedError(errorCode: string | undefined, errorMsg: string): boolean {
  return errorCode === "auth.accessRevoked" || /access revoked/i.test(errorMsg);
}

async function handleResponse<T>(
  res: Response,
  parse: () => Promise<T>,
  opts: { allowSessionClearOn401?: boolean } = { allowSessionClearOn401: true }
): Promise<T> {
  if (res.status === 401) {
    let errorMsg = "Session expired or unauthorized";
    let errorCode: string | undefined;
    let details: Record<string, unknown> | undefined;
    try {
      const data = await res.json();
      errorMsg = data.message || data.error || errorMsg;
      if (typeof data.code === "string") {
        errorCode = data.code;
      }
      if (data && typeof data === "object" && !Array.isArray(data)) {
        details = data as Record<string, unknown>;
      }
    } catch {
      // ignore
    }

    const isStepUp = isStepUpAuthChallenge(401, errorCode, errorMsg);
    const isRevoked = isAccessRevokedError(errorCode, errorMsg);

    if (opts.allowSessionClearOn401 !== false && !isStepUp) {
      const hadPriorSession = Boolean(getAccessToken() || getStoredUser());
      setAccessToken(null);
      setStoredUser(null);
      stopProactiveRefresh();
      if (hadPriorSession || isRevoked) {
        window.dispatchEvent(
          new CustomEvent("pg:unauthorized", {
            detail: { reason: isRevoked ? "access_revoked" : "session_ended" },
          })
        );
      }
    }
    const mapped = isStepUp ? errorMsg : mapApiErrorMessage(401, errorMsg);
    throw new ApiError(401, mapped, errorCode, details);
  }

  if (!res.ok) {
    let errorMsg = "An error occurred";
    let errorCode: string | undefined;
    let details: Record<string, unknown> | undefined;
    // A body can be read once. Keep a clone so a non-JSON error page (for example an HTML
    // 502/530 from the edge when the origin is down) can still be read as text.
    const fallbackBody = typeof res.clone === "function" ? res.clone() : null;
    try {
      const data = await res.json();
      errorMsg = data.message || data.error || JSON.stringify(data);
      if (typeof data.code === "string") {
        errorCode = data.code;
      }
      if (data && typeof data === "object" && !Array.isArray(data)) {
        details = data as Record<string, unknown>;
      }
    } catch {
      errorMsg = await readNonJsonErrorMessage(fallbackBody, res.status);
    }
    const mapped = mapApiErrorMessage(res.status, errorMsg);
    if (res.status === 403 && (errorCode === "auth.accessRevoked" || /access revoked/i.test(mapped))) {
      setAccessToken(null);
      setStoredUser(null);
      stopProactiveRefresh();
      window.dispatchEvent(
        new CustomEvent("pg:unauthorized", { detail: { reason: "access_revoked" } })
      );
    }
    if (res.status === 403 && (errorCode === "join.profileRequired" || /complete your profile to continue/i.test(mapped))) {
      window.dispatchEvent(new CustomEvent("pg:waiting-join"));
    }
    throw new ApiError(res.status, mapped, errorCode, details);
  }

  if (res.status === 204) {
    return {} as T;
  }

  try {
    return await parse();
  } catch (err) {
    if (err instanceof SyntaxError) {
      const msg = import.meta.env.DEV
        ? `Server returned an invalid response (expected JSON, received HTML or malformed body). Ensure pg-go is running with the latest routes.`
        : `Server returned an invalid response. Please try again later.`;
      throw new ApiError(res.status, msg);
    }
    throw err;
  }
}

/**
 * Message for an error response whose body is not JSON. HTML or empty bodies come from
 * proxies and edges (Cloudflare 502/504/530), so show a plain status message, never markup.
 */
async function readNonJsonErrorMessage(body: Response | null, status: number): Promise<string> {
  let text = "";
  try {
    text = body ? (await body.text()).trim() : "";
  } catch {
    text = "";
  }
  const looksLikeMarkup = text.startsWith("<") || /<\/?(html|body|head)\b/i.test(text);
  if (text && !looksLikeMarkup && text.length <= 200) return text;
  if (status === 502 || status === 503 || status === 504 || status === 530) {
    return "The service is temporarily unavailable. Please try again in a moment.";
  }
  return `Something went wrong (HTTP ${status}). Please try again.`;
}

function mapApiErrorMessage(status: number, raw: string): string {
  const text = (raw || "").trim();
  if (status === 503 && /firebase auth not configured/i.test(text)) {
    return "Phone authentication is temporarily unavailable. Please try again later or contact support.";
  }
  if (status === 404 && /no account for phone|Get the PG invite code/i.test(text)) {
    return "Get the PG invite code from your owner, then sign in again.";
  }
  return text || `HTTP ${status}`;
}

function networkFailureMessage(): string {
  return import.meta.env.DEV
    ? `Cannot reach API at ${API_BASE}. Ensure the backend server is running and accessible.`
    : `Unable to connect to server. Please check your network connection and try again.`;
}

function isNetworkFailure(err: unknown): boolean {
  if (err instanceof TypeError) {
    const msg = err.message.toLowerCase();
    return msg.includes("failed to fetch") || msg.includes("networkerror") || msg.includes("load failed");
  }
  return false;
}

function authHeaders(options: RequestInit): Record<string, string> {
  const token = getAccessToken();
  const headers: Record<string, string> = {};
  if (options.headers) {
    if (typeof Headers !== "undefined" && options.headers instanceof Headers) {
      options.headers.forEach((value, key) => {
        headers[key] = value;
      });
    } else if (Array.isArray(options.headers)) {
      for (const [key, value] of options.headers) {
        headers[key] = value;
      }
    } else {
      Object.assign(headers, options.headers);
    }
  }
  const hasBody = options.body !== undefined && options.body !== null;
  const hasContentType = Object.keys(headers).some((k) => k.toLowerCase() === "content-type");
  if (!hasContentType && hasBody && !(options.body instanceof FormData)) {
    headers["Content-Type"] = "application/json";
  }
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  const locale = getStoredLocale();
  const hasAcceptLang = Object.keys(headers).some((k) => k.toLowerCase() === "accept-language");
  if (locale && !hasAcceptLang) {
    headers["Accept-Language"] = locale;
  }
  return headers;
}

function shouldAttachAppCheck(): boolean {
  return Boolean(import.meta.env.VITE_FIREBASE_APPCHECK_KEY) || Boolean(import.meta.env.PROD);
}

async function buildRequestHeaders(options: RequestInit): Promise<Record<string, string>> {
  const headers = authHeaders(options);
  if (!shouldAttachAppCheck()) {
    return headers;
  }
  try {
    const { getAppCheckToken } = await import("@/lib/firebase");
    const appCheckToken = await getAppCheckToken();
    if (appCheckToken) {
      headers["X-Firebase-AppCheck"] = appCheckToken;
    }
  } catch (err) {
    if (import.meta.env.PROD) {
      throw err;
    }
  }
  return headers;
}

function resolveUrl(path: string): string {
  let cleanPath = path.startsWith("/") ? path : `/${path}`;
  if (API_BASE.endsWith("/api") && cleanPath.startsWith("/api/")) {
    cleanPath = cleanPath.slice(4);
  }
  return `${API_BASE}${cleanPath}`;
}

const READ_TIMEOUT_MS = 20_000;
const WRITE_TIMEOUT_MS = 45_000;

/**
 * fetch with an end-to-end timeout budget covering both headers and response body.
 * A stalled mobile connection would otherwise leave the UI in a loading state forever.
 * A caller-supplied signal still wins and surfaces as a normal AbortError; only our own
 * timeout becomes ApiError(0).
 */
async function timedFetch(url: string, init: RequestInit): Promise<Response> {
  const method = (init.method || "GET").toUpperCase();
  const budget = method === "GET" || method === "HEAD" ? READ_TIMEOUT_MS : WRITE_TIMEOUT_MS;
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, budget);
  const external = init.signal;
  const onExternalAbort = () => controller.abort();
  if (external) {
    if (external.aborted) controller.abort();
    else external.addEventListener("abort", onExternalAbort, { once: true });
  }

  const clearTimer = () => {
    clearTimeout(timer);
    external?.removeEventListener("abort", onExternalAbort);
  };

  try {
    const res = await fetch(url, { ...init, signal: controller.signal });

    // If there is no response body to consume (e.g. 204 No Content, HEAD), clear timer immediately.
    if (res.status === 204 || method === "HEAD" || !res.body) {
      clearTimer();
      return res;
    }

    // Wrap body consumption methods so the timeout budget bounds body transfer as well
    const wrapBodyConsumer = <R>(origFn: () => Promise<R>): (() => Promise<R>) => {
      return async () => {
        try {
          return await origFn();
        } catch (err) {
          if (timedOut && !external?.aborted) {
            throw new ApiError(0, networkFailureMessage());
          }
          throw err;
        } finally {
          clearTimer();
        }
      };
    };

    if (typeof res.json === "function") res.json = wrapBodyConsumer(res.json.bind(res));
    if (typeof res.text === "function") res.text = wrapBodyConsumer(res.text.bind(res));
    if (typeof res.blob === "function") res.blob = wrapBodyConsumer(res.blob.bind(res));
    if (typeof res.arrayBuffer === "function") res.arrayBuffer = wrapBodyConsumer(res.arrayBuffer.bind(res));

    return res;
  } catch (err) {
    clearTimer();
    if (timedOut && !external?.aborted) {
      throw new ApiError(0, networkFailureMessage());
    }
    throw err;
  }
}

export async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const url = resolveUrl(path);
  try {
    const reqHeaders = shouldAttachAppCheck()
      ? await buildRequestHeaders(options)
      : authHeaders(options);
    const res = await timedFetch(url, {
      ...options,
      credentials: options.credentials ?? "include",
      headers: reqHeaders,
    });

    const isAuthEndpoint = path.startsWith("/auth/") || path === "/auth" || path.startsWith("/api/auth/") || path === "/api/auth";
    const method = (options.method || "GET").toUpperCase();
    const isSafeMethod = method === "GET" || method === "HEAD" || method === "OPTIONS";

    if (res.status === 401 && !isAuthEndpoint) {
      const clone = typeof res.clone === "function" ? res.clone() : null;
      let isStepUp = false;
      let errorMsg = "";
      let errorCode: string | undefined;
      let details: Record<string, unknown> | undefined;
      if (clone) {
        try {
          const data = await clone.json();
          errorMsg = data.message || data.error || "";
          if (typeof data.code === "string") errorCode = data.code;
          if (data && typeof data === "object" && !Array.isArray(data)) details = data as Record<string, unknown>;
          if (isStepUpAuthChallenge(401, errorCode, errorMsg)) {
            isStepUp = true;
          }
        } catch {
          // not json
        }
      }

      if (isStepUp) {
        throw new ApiError(401, errorMsg || "Step-up authorization required", errorCode, details);
      }
      if (isAccessRevokedError(errorCode, errorMsg)) {
        setAccessToken(null);
        setStoredUser(null);
        stopProactiveRefresh();
        window.dispatchEvent(
          new CustomEvent("pg:unauthorized", { detail: { reason: "access_revoked" } })
        );
        throw new ApiError(401, mapApiErrorMessage(401, errorMsg || "Access revoked"), errorCode, details);
      }

      const originalToken = getAccessToken();
      const hasPriorSession = Boolean(originalToken || getStoredUser());
      if (!hasPriorSession) {
        throw new ApiError(401, "Session expired or unauthorized");
      }
      const newToken = await requestTokenRefresh(originalToken);
      const canReplay = isSafeMethod || Boolean(getIdempotencyHeader(options.headers));

      if (newToken && canReplay) {
        const retryHeaders = shouldAttachAppCheck()
          ? await buildRequestHeaders(options)
          : authHeaders(options);
        const retryRes = await timedFetch(url, {
          ...options,
          credentials: options.credentials ?? "include",
          headers: retryHeaders,
        });
        return await handleResponse(retryRes, () => retryRes.json() as Promise<T>, {
          allowSessionClearOn401: false,
        });
      }
      if (lastRefreshError instanceof ApiError && (lastRefreshError.status === 0 || lastRefreshError.status === 429 || lastRefreshError.status >= 500)) {
        throw lastRefreshError;
      }
      if (lastRefreshError && isNetworkFailure(lastRefreshError)) {
        throw new ApiError(0, networkFailureMessage());
      }
      if (newToken && !canReplay) {
        throw new ApiError(401, "Authorization refreshed. Please retry submitting.", "auth.replayRequiresConfirmation");
      }
      throw new ApiError(401, "Session expired or unauthorized");
    }

    return await handleResponse(res, () => res.json() as Promise<T>, {
      allowSessionClearOn401: !isAuthEndpoint,
    });
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (isNetworkFailure(err)) throw new ApiError(0, networkFailureMessage());
    throw err;
  }
}

export async function apiFetchBlob(path: string, options: RequestInit = {}): Promise<Blob> {
  const url = resolveUrl(path);
  try {
    const reqHeaders = shouldAttachAppCheck()
      ? await buildRequestHeaders(options)
      : authHeaders(options);
    const res = await timedFetch(url, {
      ...options,
      credentials: options.credentials ?? "include",
      headers: reqHeaders,
    });

    const isAuthEndpoint = path.startsWith("/auth/") || path === "/auth" || path.startsWith("/api/auth/") || path === "/api/auth";
    const method = (options.method || "GET").toUpperCase();
    const isSafeMethod = method === "GET" || method === "HEAD" || method === "OPTIONS";

    if (res.status === 401 && !isAuthEndpoint) {
      const clone = typeof res.clone === "function" ? res.clone() : null;
      let isStepUp = false;
      let errorMsg = "";
      let errorCode: string | undefined;
      let details: Record<string, unknown> | undefined;
      if (clone) {
        try {
          const data = await clone.json();
          errorMsg = data.message || data.error || "";
          if (typeof data.code === "string") errorCode = data.code;
          if (data && typeof data === "object" && !Array.isArray(data)) details = data as Record<string, unknown>;
          if (isStepUpAuthChallenge(401, errorCode, errorMsg)) {
            isStepUp = true;
          }
        } catch {
          // not json
        }
      }

      if (isStepUp) {
        throw new ApiError(401, errorMsg || "Step-up authorization required", errorCode, details);
      }
      if (isAccessRevokedError(errorCode, errorMsg)) {
        setAccessToken(null);
        setStoredUser(null);
        stopProactiveRefresh();
        window.dispatchEvent(
          new CustomEvent("pg:unauthorized", { detail: { reason: "access_revoked" } })
        );
        throw new ApiError(401, mapApiErrorMessage(401, errorMsg || "Access revoked"), errorCode, details);
      }

      const originalToken = getAccessToken();
      const newToken = await requestTokenRefresh(originalToken);
      const canReplay = isSafeMethod || Boolean(getIdempotencyHeader(options.headers));
      if (newToken && canReplay) {
        const retryHeaders = shouldAttachAppCheck()
          ? await buildRequestHeaders(options)
          : authHeaders(options);
        const retryRes = await timedFetch(url, {
          ...options,
          credentials: options.credentials ?? "include",
          headers: retryHeaders,
        });
        return await handleResponse(retryRes, () => retryRes.blob(), {
          allowSessionClearOn401: false,
        });
      }
      if (lastRefreshError instanceof ApiError && (lastRefreshError.status === 0 || lastRefreshError.status === 429 || lastRefreshError.status >= 500)) {
        throw lastRefreshError;
      }
      if (lastRefreshError && isNetworkFailure(lastRefreshError)) {
        throw new ApiError(0, networkFailureMessage());
      }
      if (newToken && !canReplay) {
        throw new ApiError(401, "Authorization refreshed. Please retry submitting.", "auth.replayRequiresConfirmation");
      }
      throw new ApiError(401, "Session expired or unauthorized");
    }

    return await handleResponse(res, () => res.blob(), {
      allowSessionClearOn401: !isAuthEndpoint,
    });
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (isNetworkFailure(err)) throw new ApiError(0, networkFailureMessage());
    throw err;
  }
}

export interface UploadProgress {
  loaded: number;
  total: number;
  percent: number;
}

export interface UploadOptions {
  headers?: Record<string, string>;
  onProgress?: (progress: UploadProgress) => void;
  signal?: AbortSignal;
}

export async function apiUpload<T>(
  path: string,
  formData: FormData,
  options: UploadOptions = {}
): Promise<T> {
  if (typeof XMLHttpRequest === "undefined") {
    return apiFetch<T>(path, {
      method: "POST",
      body: formData,
      signal: options.signal,
      headers: options.headers,
    });
  }

  const url = resolveUrl(path);
  const isAuthEndpoint =
    path.startsWith("/auth/") ||
    path === "/auth" ||
    path.startsWith("/api/auth/") ||
    path === "/api/auth";

  const buildHeaders = async (custom?: Record<string, string>): Promise<Record<string, string>> => {
    const token = getAccessToken();
    const headers: Record<string, string> = { ...(custom || {}) };
    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }
    const locale = getStoredLocale();
    if (locale && !headers["Accept-Language"]) {
      headers["Accept-Language"] = locale;
    }
    if (shouldAttachAppCheck() && !headers["X-Firebase-AppCheck"]) {
      try {
        const { getAppCheckToken } = await import("@/lib/firebase");
        const appCheckToken = await getAppCheckToken();
        if (appCheckToken) {
          headers["X-Firebase-AppCheck"] = appCheckToken;
        }
      } catch (err) {
        if (import.meta.env.PROD) {
          throw err;
        }
      }
    }
    return headers;
  };

  const sendXhr = (requestHeaders: Record<string, string>): Promise<{ status: number; text: string }> => {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", url);
      xhr.withCredentials = true;
      xhr.timeout = WRITE_TIMEOUT_MS;

      for (const [key, value] of Object.entries(requestHeaders)) {
        xhr.setRequestHeader(key, value);
      }

      if (xhr.upload && options.onProgress) {
        xhr.upload.onprogress = (event: ProgressEvent) => {
          if (event.lengthComputable && event.total > 0) {
            const percent = Math.min(100, Math.round((event.loaded / event.total) * 100));
            options.onProgress?.({
              loaded: event.loaded,
              total: event.total,
              percent,
            });
          }
        };
      }

      if (options.signal) {
        if (options.signal.aborted) {
          xhr.abort();
          reject(new DOMException("The operation was aborted.", "AbortError"));
          return;
        }
        const onAbort = () => {
          xhr.abort();
          reject(new DOMException("The operation was aborted.", "AbortError"));
        };
        options.signal.addEventListener("abort", onAbort, { once: true });
        xhr.onloadend = () => {
          options.signal?.removeEventListener("abort", onAbort);
        };
      }

      xhr.onload = () => {
        resolve({ status: xhr.status, text: xhr.responseText });
      };

      xhr.onerror = () => {
        reject(new ApiError(0, networkFailureMessage()));
      };

      xhr.ontimeout = () => {
        reject(new ApiError(0, networkFailureMessage()));
      };

      xhr.send(formData);
    });
  };

  const parseXhr = (
    status: number,
    responseText: string,
    opts: { allowSessionClearOn401?: boolean } = { allowSessionClearOn401: true }
  ): T => {
    if (status === 401) {
      let errorMsg = "Session expired or unauthorized";
      let errorCode: string | undefined;
      let details: Record<string, unknown> | undefined;
      try {
        const data = JSON.parse(responseText);
        errorMsg = data.message || data.error || errorMsg;
        if (typeof data.code === "string") errorCode = data.code;
        if (data && typeof data === "object" && !Array.isArray(data)) {
          details = data as Record<string, unknown>;
        }
      } catch {
        // ignore
      }

      const isStepUp = isStepUpAuthChallenge(status, errorCode, errorMsg);

      if (opts.allowSessionClearOn401 !== false && !isStepUp) {
        const hadPriorSession = Boolean(getAccessToken() || getStoredUser());
        setAccessToken(null);
        setStoredUser(null);
        stopProactiveRefresh();
        if (hadPriorSession) {
          window.dispatchEvent(
            new CustomEvent("pg:unauthorized", { detail: { reason: "session_ended" } })
          );
        }
      }
      const mapped = isStepUp ? errorMsg : mapApiErrorMessage(401, errorMsg);
      throw new ApiError(401, mapped, errorCode, details);
    }

    if (status < 200 || status >= 300) {
      let errorMsg = "An error occurred";
      let errorCode: string | undefined;
      let details: Record<string, unknown> | undefined;
      try {
        const data = JSON.parse(responseText);
        errorMsg = data.message || data.error || JSON.stringify(data);
        if (typeof data.code === "string") {
          errorCode = data.code;
        }
        if (data && typeof data === "object" && !Array.isArray(data)) {
          details = data as Record<string, unknown>;
        }
      } catch {
        errorMsg = responseText;
      }
      const mapped = mapApiErrorMessage(status, errorMsg);
      if (status === 403 && (errorCode === "auth.accessRevoked" || /access revoked/i.test(mapped))) {
        setAccessToken(null);
        setStoredUser(null);
        stopProactiveRefresh();
        window.dispatchEvent(
          new CustomEvent("pg:unauthorized", { detail: { reason: "access_revoked" } })
        );
      }
      if (status === 403 && (errorCode === "join.profileRequired" || /complete your profile to continue/i.test(mapped))) {
        window.dispatchEvent(new CustomEvent("pg:waiting-join"));
      }
      throw new ApiError(status, mapped, errorCode, details);
    }

    if (status === 204 || !responseText.trim()) {
      return {} as T;
    }

    try {
      return JSON.parse(responseText) as T;
    } catch (err) {
      if (err instanceof SyntaxError) {
        const msg = import.meta.env.DEV
          ? `Server returned an invalid response (expected JSON, received HTML or malformed body). Ensure pg-go is running with the latest routes.`
          : `Server returned an invalid response. Please try again later.`;
        throw new ApiError(status, msg);
      }
      throw err;
    }
  };

  const initial = await sendXhr(await buildHeaders(options.headers));

  if (initial.status === 401 && !isAuthEndpoint) {
    let errorMsg = "";
    let errorCode: string | undefined;
    try {
      const data = JSON.parse(initial.text);
      errorMsg = data.message || data.error || "";
      if (typeof data.code === "string") errorCode = data.code;
    } catch {
      // ignore non-json
    }
    if (isAccessRevokedError(errorCode, errorMsg)) {
      setAccessToken(null);
      setStoredUser(null);
      stopProactiveRefresh();
      window.dispatchEvent(
        new CustomEvent("pg:unauthorized", { detail: { reason: "access_revoked" } })
      );
      throw new ApiError(401, mapApiErrorMessage(401, errorMsg || "Access revoked"), errorCode);
    }
    const originalToken = getAccessToken();
    const hasPriorSession = Boolean(originalToken || getStoredUser());
    if (hasPriorSession) {
      // Refresh token in background so subsequent user actions succeed,
      // but do not automatically replay mutating multipart uploads without caller intent.
      void requestTokenRefresh(originalToken);
    }
    throw new ApiError(401, "Session expired during upload. Please retry the upload.");
  }

  return parseXhr(initial.status, initial.text, {
    allowSessionClearOn401: !isAuthEndpoint,
  });
}

export function unwrapList<T>(data: Record<string, T[]>, key: string): T[] {
  return data[key] ?? [];
}

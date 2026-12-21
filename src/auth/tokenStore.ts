export type RefreshSyncMessage =
  | {
      type: "REFRESH_COMPLETED";
      token: string;
      user?: unknown;
      failedToken: string | null;
      mfa_required?: boolean;
      mfa_verified?: boolean;
    }
  | {
      type: "REFRESH_FAILED";
      failedToken: string | null;
      status: number;
      message: string;
      code?: string;
    };

let accessToken: string | null = null;
let accessTokenRevision = 0;
const listeners = new Set<(t: string | null) => void>();
const refreshSyncListeners = new Set<(msg: RefreshSyncMessage) => void>();

export function handleSyncMessage(event: { data?: unknown }): void {
  if (!event || typeof event.data !== "object" || event.data === null) {
    return;
  }
  const payload = event.data as Record<string, unknown>;
  const type = payload.type;
  if (typeof type !== "string") {
    return;
  }
  if (type === "SESSION_ENDED") {
    accessToken = null;
    accessTokenRevision++;
    notifyListeners(null);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("pg:session_ended"));
    }
  } else if (type === "SESSION_ACTIVE" || type === "REFRESH_REQUIRED") {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("pg:session_changed"));
    }
  } else if (type === "REFRESH_COMPLETED") {
    const token = payload.token;
    if (typeof token !== "string" || token.length === 0) {
      return;
    }
    const failedToken =
      typeof payload.failedToken === "string" || payload.failedToken === null
        ? (payload.failedToken as string | null)
        : null;
    const msg: RefreshSyncMessage = {
      type: "REFRESH_COMPLETED",
      token,
      user: payload.user,
      failedToken,
      ...(typeof payload.mfa_required === "boolean" ? { mfa_required: payload.mfa_required } : {}),
      ...(typeof payload.mfa_verified === "boolean" ? { mfa_verified: payload.mfa_verified } : {}),
    };
    refreshSyncListeners.forEach((listener) => {
      try {
        listener(msg);
      } catch {
        // Isolate listener failures
      }
    });
  } else if (type === "REFRESH_FAILED") {
    const failedToken =
      typeof payload.failedToken === "string" || payload.failedToken === null
        ? (payload.failedToken as string | null)
        : null;
    const status = typeof payload.status === "number" ? payload.status : 401;
    const message = typeof payload.message === "string" ? payload.message : "Session expired or unauthorized";
    const code = typeof payload.code === "string" ? payload.code : undefined;
    const msg: RefreshSyncMessage = {
      type: "REFRESH_FAILED",
      failedToken,
      status,
      message,
      code,
    };
    refreshSyncListeners.forEach((listener) => {
      try {
        listener(msg);
      } catch {
        // Isolate listener failures
      }
    });
  }
}

let authSyncChannel: BroadcastChannel | null = null;
if (typeof window !== "undefined" && typeof BroadcastChannel !== "undefined") {
  try {
    authSyncChannel = new BroadcastChannel("pg_token_sync");
    authSyncChannel.onmessage = handleSyncMessage;
  } catch {
    // BroadcastChannel blocked or unavailable in restrictive contexts
  }
}

export function getAuthSyncChannelForTest(): BroadcastChannel | null {
  return authSyncChannel;
}

function notifyListeners(token: string | null): void {
  listeners.forEach((listener) => {
    try {
      listener(token);
    } catch {
      // Do not let one listener failure break token assignment
    }
  });
}

export function getAccessToken(): string | null {
  return accessToken;
}

// Includes explicit clears of an already-empty token, so logout also invalidates
// a refresh that started while restoring a cookie session.
export function getAccessTokenRevision(): number {
  return accessTokenRevision;
}

export function setAccessToken(token: string | null, broadcast = true): void {
  accessToken = token;
  accessTokenRevision++;
  notifyListeners(token);
  if (broadcast && authSyncChannel) {
    try {
      if (token) {
        authSyncChannel.postMessage({ type: "SESSION_ACTIVE" });
      } else {
        authSyncChannel.postMessage({ type: "SESSION_ENDED" });
      }
    } catch {
      // Ignore broadcast failures
    }
  }
}

export function broadcastRefreshResult(msg: RefreshSyncMessage): void {
  if (!authSyncChannel) return;
  try {
    authSyncChannel.postMessage(msg);
  } catch {
    // Ignore broadcast failures
  }
}

export function onRefreshSyncMessage(fn: (msg: RefreshSyncMessage) => void): () => void {
  refreshSyncListeners.add(fn);
  return () => {
    refreshSyncListeners.delete(fn);
  };
}

export function onAccessTokenChange(fn: (t: string | null) => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

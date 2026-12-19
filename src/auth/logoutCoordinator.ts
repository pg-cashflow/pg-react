import { logoutSession } from "@/api/auth";
import { isPendingLogout, setPendingLogout } from "./storage";

export type LogoutStatus = "idle" | "pending" | "revoked" | "unconfirmed";

export interface LogoutResult {
  status: "revoked" | "unconfirmed";
  sessionCleared: true;
}

const MAX_RETRIES = 4;
const BASE_DELAY_MS = 1000;
const MAX_DELAY_MS = 30000;

let currentStatus: LogoutStatus = isPendingLogout() ? "pending" : "idle";
let inFlightPromise: Promise<LogoutResult> | null = null;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let pendingBearerToken: string | null = null;
let workflowGeneration = 0;
const listeners = new Set<(status: LogoutStatus) => void>();

function notify(status: LogoutStatus): void {
  currentStatus = status;
  for (const listener of listeners) {
    listener(status);
  }
}

export function getLogoutStatus(): LogoutStatus {
  return currentStatus;
}

export function onLogoutStatusChange(listener: (status: LogoutStatus) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function clearRetryTimer(): void {
  if (retryTimer !== null) {
    clearTimeout(retryTimer);
    retryTimer = null;
  }
}

/**
 * Cancels any in-flight retry loop and clears the pending-logout marker.
 * Called when a new authenticated session is established so a stale retry
 * cannot revoke the newly created session.
 */
export function cancelPendingLogout(): void {
  workflowGeneration += 1;
  clearRetryTimer();
  inFlightPromise = null;
  pendingBearerToken = null;
  setPendingLogout(false);
  notify("idle");
}

function waitForRetry(delayMs: number, generation: number): Promise<boolean> {
  return new Promise((resolve) => {
    clearRetryTimer();
    retryTimer = setTimeout(() => {
      retryTimer = null;
      resolve(generation === workflowGeneration && isPendingLogout());
    }, delayMs);
  });
}

/**
 * Executes server-side session revocation with bounded exponential backoff.
 * Independent of localStorage availability and React component lifecycle.
 * Concurrent calls share the same in-flight revocation workflow.
 */
export function requestServerLogout(accessToken: string | null = null): Promise<LogoutResult> {
  if (accessToken) {
    pendingBearerToken = accessToken;
  }
  setPendingLogout(true);
  if (inFlightPromise) {
    return inFlightPromise;
  }

  const generation = ++workflowGeneration;
  notify("pending");

  inFlightPromise = (async (): Promise<LogoutResult> => {
    try {
      for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
        if (generation !== workflowGeneration || !isPendingLogout()) {
          return { status: "unconfirmed", sessionCleared: true };
        }

        try {
          const result = await logoutSession(pendingBearerToken);
          if (result?.ok === true && result.revoked === true) {
            if (generation === workflowGeneration) {
              clearRetryTimer();
              pendingBearerToken = null;
              setPendingLogout(false);
              notify("revoked");
            }
            return { status: "revoked", sessionCleared: true };
          }
          if (result?.ok === true && result.revoked === false) {
            if (generation === workflowGeneration) {
              clearRetryTimer();
              pendingBearerToken = null;
              setPendingLogout(false);
              notify("unconfirmed");
            }
            return { status: "unconfirmed", sessionCleared: true };
          }
        } catch {
          // Transient network error, timeout, 5xx, or unconfirmed response.
        }

        if (attempt < MAX_RETRIES) {
          const delayMs = Math.min(MAX_DELAY_MS, BASE_DELAY_MS * 2 ** attempt);
          const shouldContinue = await waitForRetry(delayMs, generation);
          if (!shouldContinue) {
            return { status: "unconfirmed", sessionCleared: true };
          }
        }
      }

      if (generation === workflowGeneration) {
        notify("unconfirmed");
      }
      return { status: "unconfirmed", sessionCleared: true };
    } finally {
      if (generation === workflowGeneration) {
        inFlightPromise = null;
      }
    }
  })();

  return inFlightPromise;
}

/**
 * Resets module-level coordinator state for deterministic unit tests.
 */
export function resetLogoutCoordinatorForTests(): void {
  workflowGeneration += 1;
  clearRetryTimer();
  inFlightPromise = null;
  pendingBearerToken = null;
  setPendingLogout(false);
  notify("idle");
}

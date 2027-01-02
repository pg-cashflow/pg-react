import { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef, type ReactNode, type FC } from "react";
import { IntlProvider, useIntl } from "react-intl";
import type { SupportedLocale } from "@pg/types";
import { DEFAULT_LOCALE, SUPPORTED_LOCALES, isSupportedLocale, type LocaleOption } from "./config";
import { getStoredLocale, setStoredLocale } from "@/auth/storage";
import { getAccessToken } from "@/auth/tokenStore";
import { updateMyPreferences } from "@/api/preferences";
import { useAuth } from "@/auth/context";
import { queryClient } from "@/lib/queryClient";
import { QUERY_KEYS } from "@/lib/queryKeys";
import { enIN, type MessageKey } from "./messages/en-IN";

const localeLoaders: Record<SupportedLocale, () => Promise<Record<string, string>>> = {
  "en-IN": async () => enIN,
  "te-IN": async () => {
    const mod = await import("./messages/te-IN");
    return { ...enIN, ...mod.teIN };
  },
  "ta-IN": async () => {
    const mod = await import("./messages/ta-IN");
    return { ...enIN, ...mod.taIN };
  },
  "kn-IN": async () => {
    const mod = await import("./messages/kn-IN");
    return { ...enIN, ...mod.knIN };
  },
};

const loadedMessages: Partial<Record<SupportedLocale, Record<string, string>>> = {
  "en-IN": enIN,
};

// Pre-load stored locale chunk immediately on module evaluation to minimize render wait.
// Failed imports are NEVER cached under the requested regional key so retries stay possible.
const initialStoredLocale = (() => {
  const cached = getStoredLocale();
  return isSupportedLocale(cached) ? cached : DEFAULT_LOCALE;
})();

if (initialStoredLocale !== DEFAULT_LOCALE && localeLoaders[initialStoredLocale]) {
  localeLoaders[initialStoredLocale]()
    .then((msgs) => {
      loadedMessages[initialStoredLocale] = msgs;
    })
    .catch(() => {});
}

export type LocaleLoadStatus = "ready" | "loading" | "failed";

export type LocaleFailureReason = "offline" | "chunk-load-failed";

export type SetLocaleResult =
  | { ok: true; locale: SupportedLocale }
  | {
      ok: false;
      requestedLocale: SupportedLocale;
      renderedLocale: SupportedLocale;
      reason: LocaleFailureReason;
    };

export interface LocaleLoadError {
  requestedLocale: SupportedLocale;
  renderedLocale: SupportedLocale;
  reason: LocaleFailureReason;
}

interface LocaleContextValue {
  /** Active successfully rendered locale (matches displayed messages and document.documentElement.lang). */
  locale: SupportedLocale;
  /** User's most recently requested locale (may differ from renderedLocale while loading or after failure). */
  requestedLocale: SupportedLocale;
  /** Language of the messages currently displayed on screen. */
  renderedLocale: SupportedLocale;
  loadStatus: LocaleLoadStatus;
  lastLocaleError: LocaleLoadError | null;
  clearLocaleError: () => void;
  setLocale: (newLocale: SupportedLocale, persistServer?: boolean) => Promise<boolean>;
  setLocaleWithResult: (newLocale: SupportedLocale, persistServer?: boolean) => Promise<SetLocaleResult>;
  locales: LocaleOption[];
  t: (key: MessageKey, values?: Record<string, any>) => string;
  registerAuthUpdater: (updater: ((locale: SupportedLocale) => void) | null, isAuthenticated?: boolean) => void;
}

const LocaleContext = createContext<LocaleContextValue | null>(null);

export interface LocaleProviderProps {
  children: ReactNode;
}

const PENDING_LOCALE_KEY = "pg_locale_pending";

function detectFailureReason(): LocaleFailureReason {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return "offline";
  }
  return "chunk-load-failed";
}

export const LocaleProvider: FC<LocaleProviderProps> = ({ children }) => {
  const [requestedLocale, setRequestedLocale] = useState<SupportedLocale>(() => {
    const cached = getStoredLocale();
    return isSupportedLocale(cached) ? cached : DEFAULT_LOCALE;
  });

  const [renderedLocale, setRenderedLocale] = useState<SupportedLocale>(() => {
    const cached = getStoredLocale();
    const target = isSupportedLocale(cached) ? cached : DEFAULT_LOCALE;
    return target === DEFAULT_LOCALE || loadedMessages[target] ? target : DEFAULT_LOCALE;
  });

  const [messages, setMessages] = useState<Record<string, string>>(() => {
    const cached = getStoredLocale();
    const target = isSupportedLocale(cached) ? cached : DEFAULT_LOCALE;
    return loadedMessages[target] || enIN;
  });

  const [loadStatus, setLoadStatus] = useState<LocaleLoadStatus>(() => {
    const cached = getStoredLocale();
    const target = isSupportedLocale(cached) ? cached : DEFAULT_LOCALE;
    return target === DEFAULT_LOCALE || loadedMessages[target] ? "ready" : "loading";
  });

  const [lastLocaleError, setLastLocaleError] = useState<LocaleLoadError | null>(null);

  const renderedLocaleRef = useRef<SupportedLocale>(renderedLocale);
  useEffect(() => {
    renderedLocaleRef.current = renderedLocale;
  }, [renderedLocale]);

  const pendingControllerRef = useRef<AbortController | null>(null);
  const requestSeqRef = useRef<number>(0);
  const authUpdaterRef = useRef<((locale: SupportedLocale) => void) | null>(null);
  const isAuthenticatedRef = useRef<boolean>(false);

  const registerAuthUpdater = useCallback((updater: ((locale: SupportedLocale) => void) | null, isAuth?: boolean) => {
    authUpdaterRef.current = updater;
    if (isAuth !== undefined) {
      isAuthenticatedRef.current = isAuth;
    }
  }, []);

  const clearLocaleError = useCallback(() => {
    setLastLocaleError(null);
  }, []);

  const setLocaleWithResult = useCallback(
    async (newLocale: SupportedLocale, persistServer = true): Promise<SetLocaleResult> => {
      if (!isSupportedLocale(newLocale)) {
        return {
          ok: false,
          requestedLocale: newLocale,
          renderedLocale: renderedLocaleRef.current,
          reason: "chunk-load-failed",
        };
      }
      const seq = ++requestSeqRef.current;
      setRequestedLocale(newLocale);

      // Ensure dictionary is loaded before switching renderedLocale/messages to prevent
      // flash of English fallback or caching fallback under a failed regional key (L10N-003).
      let targetMessages = loadedMessages[newLocale];
      if (!targetMessages) {
        setLoadStatus("loading");
        try {
          const loader = localeLoaders[newLocale] || localeLoaders[DEFAULT_LOCALE];
          const msgs = await loader();
          loadedMessages[newLocale] = msgs;
          if (seq !== requestSeqRef.current) {
            return {
              ok: false,
              requestedLocale: newLocale,
              renderedLocale: renderedLocaleRef.current,
              reason: "chunk-load-failed",
            };
          }
          targetMessages = msgs;
        } catch (err) {
          console.warn(`[i18n] Failed to load messages for ${newLocale}:`, err);
          if (seq === requestSeqRef.current) {
            const reason = detectFailureReason();
            setLoadStatus("failed");
            setLastLocaleError({
              requestedLocale: newLocale,
              renderedLocale: renderedLocaleRef.current,
              reason,
            });
            return {
              ok: false,
              requestedLocale: newLocale,
              renderedLocale: renderedLocaleRef.current,
              reason,
            };
          }
          return {
            ok: false,
            requestedLocale: newLocale,
            renderedLocale: renderedLocaleRef.current,
            reason: detectFailureReason(),
          };
        }
      }

      if (seq !== requestSeqRef.current) {
        return {
          ok: false,
          requestedLocale: newLocale,
          renderedLocale: renderedLocaleRef.current,
          reason: "chunk-load-failed",
        };
      }

      setMessages(targetMessages);
      setRenderedLocale(newLocale);
      renderedLocaleRef.current = newLocale;
      setLoadStatus("ready");
      setLastLocaleError(null);
      setStoredLocale(newLocale);

      // Local-only reconcile (e.g. returning user's saved DB pref winning over local cache)
      // must NEVER abort an in-flight server persist.
      const hasAuth =
        authUpdaterRef.current === null ||
        isAuthenticatedRef.current ||
        Boolean(getAccessToken());
      if (!persistServer || !hasAuth) {
        return { ok: true, locale: newLocale };
      }

      // Abort previous in-flight persist request before issuing a new one
      pendingControllerRef.current?.abort();
      const controller = new AbortController();
      pendingControllerRef.current = controller;

      try {
        const res = await updateMyPreferences({ locale: newLocale }, controller.signal);

        // Discard result if superseded by a newer call while in-flight
        if (seq === requestSeqRef.current) {
          try {
            localStorage.removeItem(PENDING_LOCALE_KEY);
          } catch {
            // ignore
          }
          queryClient.setQueryData(QUERY_KEYS.preferences, res);
          authUpdaterRef.current?.(res.locale);
          return { ok: true, locale: newLocale };
        }
        return {
          ok: false,
          requestedLocale: newLocale,
          renderedLocale: renderedLocaleRef.current,
          reason: "chunk-load-failed",
        };
      } catch (err: any) {
        // Silently ignore aborted requests; warn only on genuine network/server errors
        if (!controller.signal.aborted && err?.name !== "AbortError") {
          const is401 =
            err?.status === 401 ||
            err?.statusCode === 401 ||
            err?.message?.includes("unauthorized") ||
            err?.message?.includes("Session expired");

          if (is401) {
            try {
              localStorage.removeItem(PENDING_LOCALE_KEY);
            } catch {
              // ignore
            }
            return {
              ok: false,
              requestedLocale: newLocale,
              renderedLocale: renderedLocaleRef.current,
              reason: "chunk-load-failed",
            };
          }

          console.warn("[i18n] Failed to persist locale preference:", err);
          try {
            localStorage.setItem(PENDING_LOCALE_KEY, newLocale);
          } catch {
            // ignore
          }
        }
        return {
          ok: false,
          requestedLocale: newLocale,
          renderedLocale: renderedLocaleRef.current,
          reason: detectFailureReason(),
        };
      } finally {
        if (seq === requestSeqRef.current) {
          pendingControllerRef.current = null;
        }
      }
    },
    []
  );

  const setLocale = useCallback(
    async (newLocale: SupportedLocale, persistServer = true): Promise<boolean> => {
      const result = await setLocaleWithResult(newLocale, persistServer);
      return result.ok;
    },
    [setLocaleWithResult]
  );

  // Initial regional locale hydration (mount-only). Subsequent locale switches are handled
  // exclusively by setLocaleWithResult so a failed switch preserves the working renderedLocale.
  // On error, NEVER poison loadedMessages[target] with enIN — keep renderedLocale aligned
  // with actual English messages so document.lang never misreports the displayed language (L10N-003).
  const initialRequestedLocaleRef = useRef<SupportedLocale>(requestedLocale);
  useEffect(() => {
    const target = initialRequestedLocaleRef.current;
    if (target === DEFAULT_LOCALE) {
      setMessages(enIN);
      setRenderedLocale(DEFAULT_LOCALE);
      setLoadStatus("ready");
      return;
    }
    if (loadedMessages[target]) {
      setMessages(loadedMessages[target]!);
      setRenderedLocale(target);
      setLoadStatus("ready");
      return;
    }
    let isMounted = true;
    const seq = requestSeqRef.current;
    setLoadStatus("loading");
    const loader = localeLoaders[target];
    loader()
      .then((msgs) => {
        loadedMessages[target] = msgs;
        if (isMounted && seq === requestSeqRef.current) {
          setMessages(msgs);
          setRenderedLocale(target);
          setLoadStatus("ready");
          setLastLocaleError(null);
        }
      })
      .catch((err) => {
        console.warn(`[i18n] Failed to load messages for ${target}:`, err);
        if (isMounted && seq === requestSeqRef.current) {
          // Do NOT cache enIN inside loadedMessages[target].
          setMessages(enIN);
          setRenderedLocale(DEFAULT_LOCALE);
          setLoadStatus("failed");
          setLastLocaleError({
            requestedLocale: target,
            renderedLocale: DEFAULT_LOCALE,
            reason: detectFailureReason(),
          });
        }
      });

    return () => {
      isMounted = false;
    };
  }, []);

  // Synchronize document language with the ACTUALLY RENDERED language (L10N-003).
  useEffect(() => {
    document.documentElement.lang = renderedLocale;
  }, [renderedLocale]);

  // Defect F-12 / I18N-UX-01: Prevent brief flash of English for returning users whose saved locale
  // dictionary is still loading on INITIAL boot only. Once hydrated, switching languages must NEVER
  // unmount the application tree (preserves form/payment state and selector failure notices).
  const initialHydrationDoneRef = useRef<boolean>(
    requestedLocale === DEFAULT_LOCALE || Boolean(loadedMessages[requestedLocale])
  );
  if (
    loadStatus === "ready" ||
    loadStatus === "failed" ||
    Boolean(loadedMessages[requestedLocale])
  ) {
    initialHydrationDoneRef.current = true;
  }
  const isReady = initialHydrationDoneRef.current;
  if (!isReady) {
    return (
      <div className="min-h-screen bg-bg flex items-center justify-center p-4" aria-busy="true" aria-label="Loading application">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 rounded-full border-2 border-accent border-t-transparent animate-spin" />
          <span className="t-caption text-ink-muted">Loading...</span>
        </div>
      </div>
    );
  }

  return (
    <IntlProvider
      locale={renderedLocale}
      defaultLocale={DEFAULT_LOCALE}
      messages={messages}
      onError={(err) => {
        // Suppress missing translation errors in production and fall back seamlessly
        if (import.meta.env.DEV) {
          console.warn("[i18n]", err.message);
        }
      }}
    >
      <LocaleInternalProvider
        locale={renderedLocale}
        requestedLocale={requestedLocale}
        renderedLocale={renderedLocale}
        loadStatus={loadStatus}
        lastLocaleError={lastLocaleError}
        clearLocaleError={clearLocaleError}
        setLocale={setLocale}
        setLocaleWithResult={setLocaleWithResult}
        locales={SUPPORTED_LOCALES}
        registerAuthUpdater={registerAuthUpdater}
      >
        {children}
      </LocaleInternalProvider>
    </IntlProvider>
  );
};

const LocaleInternalProvider: FC<{
  locale: SupportedLocale;
  requestedLocale: SupportedLocale;
  renderedLocale: SupportedLocale;
  loadStatus: LocaleLoadStatus;
  lastLocaleError: LocaleLoadError | null;
  clearLocaleError: () => void;
  setLocale: (newLocale: SupportedLocale, persistServer?: boolean) => Promise<boolean>;
  setLocaleWithResult: (newLocale: SupportedLocale, persistServer?: boolean) => Promise<SetLocaleResult>;
  locales: LocaleOption[];
  registerAuthUpdater: (updater: ((locale: SupportedLocale) => void) | null) => void;
  children: ReactNode;
}> = ({
  locale,
  requestedLocale,
  renderedLocale,
  loadStatus,
  lastLocaleError,
  clearLocaleError,
  setLocale,
  setLocaleWithResult,
  locales,
  registerAuthUpdater,
  children,
}) => {
  const intl = useIntl();

  const t = useCallback(
    (key: MessageKey, values?: Record<string, any>): string => {
      try {
        return intl.formatMessage({ id: key }, values);
      } catch {
        return enIN[key] || key;
      }
    },
    [intl]
  );

  const value = useMemo(
    () => ({
      locale,
      requestedLocale,
      renderedLocale,
      loadStatus,
      lastLocaleError,
      clearLocaleError,
      setLocale,
      setLocaleWithResult,
      locales,
      t,
      registerAuthUpdater,
    }),
    [
      locale,
      requestedLocale,
      renderedLocale,
      loadStatus,
      lastLocaleError,
      clearLocaleError,
      setLocale,
      setLocaleWithResult,
      locales,
      t,
      registerAuthUpdater,
    ]
  );

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
};

const defaultFallbackContext: LocaleContextValue = {
  locale: DEFAULT_LOCALE,
  requestedLocale: DEFAULT_LOCALE,
  renderedLocale: DEFAULT_LOCALE,
  loadStatus: "ready",
  lastLocaleError: null,
  clearLocaleError: () => {},
  setLocale: async () => false,
  setLocaleWithResult: async (requestedLocale) => ({
    ok: false,
    requestedLocale,
    renderedLocale: DEFAULT_LOCALE,
    reason: "chunk-load-failed",
  }),
  locales: SUPPORTED_LOCALES,
  t: (key: MessageKey, values?: Record<string, any>) => {
    let msg = enIN[key] || key;
    if (values) {
      Object.entries(values).forEach(([k, v]) => {
        msg = msg.replace(new RegExp(`\\{${k}[^}]*\\}`, "g"), String(v));
      });
    }
    return msg;
  },
  registerAuthUpdater: () => {},
};

export function useLocale(): LocaleContextValue {
  const ctx = useContext(LocaleContext);
  return ctx || defaultFallbackContext;
}

/**
 * LocaleSync component mounted inside AuthProvider.
 * Observes user authentication and syncs server locale with the client:
 * - On session mount: If returning user has an explicit saved preference in DB, server preference wins.
 * - If user has NO saved preference (first-time login): pre-login selection is preserved, pushed to server.
 * - Tracks lastConfirmedRef to ensure ANY unpersisted change (initial push OR failed in-session change)
 *   automatically retries on network reconnect (online event) or tab/PWA refocus (focus event).
 */
export const LocaleSync: FC = () => {
  const { user, updateUser, isAuthenticated, isLoading } = useAuth();
  const { locale, setLocale, registerAuthUpdater } = useLocale();
  const syncInProgressRef = useRef<boolean>(false);
  const initialReconciledUserIdRef = useRef<string | null>(null);
  const lastConfirmedRef = useRef<{ userId: string; locale: SupportedLocale } | null>(null);

  // Keep latest locale in ref so attemptSync can read current value without re-triggering on user clicks
  const localeRef = useRef<SupportedLocale>(locale);
  useEffect(() => {
    localeRef.current = locale;
  }, [locale]);

  // Wire auth updateUser to the provider's write path
  useEffect(() => {
    registerAuthUpdater((newLocale) => {
      try {
        localStorage.removeItem(PENDING_LOCALE_KEY);
      } catch {
        // ignore
      }
      updateUser({ locale: newLocale, has_saved_preference: true });
      if (user?.id) {
        lastConfirmedRef.current = { userId: user.id, locale: newLocale };
      }
    }, isAuthenticated);
    return () => {
      registerAuthUpdater(null, false);
    };
  }, [registerAuthUpdater, updateUser, user?.id, isAuthenticated]);

  const attemptSync = useCallback(() => {
    const currentLocale = localeRef.current;
    if (isLoading || !isAuthenticated || !user?.id) {
      if (!isLoading && !isAuthenticated) {
        initialReconciledUserIdRef.current = null;
        lastConfirmedRef.current = null;
        syncInProgressRef.current = false;
      }
      return;
    }

    if (syncInProgressRef.current) {
      return;
    }

    // 1. Initial Session Reconciliation (runs once per user login / mount)
    if (initialReconciledUserIdRef.current !== user.id) {
      let pendingLocale: string | null = null;
      try {
        pendingLocale = localStorage.getItem(PENDING_LOCALE_KEY);
      } catch {
        // ignore
      }

      if (pendingLocale && isSupportedLocale(pendingLocale)) {
        // User has an unconfirmed local pick: do NOT overwrite with server value.
        // Instead, push local choice to server.
        initialReconciledUserIdRef.current = user.id;
        syncInProgressRef.current = true;
        setLocale(pendingLocale as SupportedLocale, true)
          .then((ok) => {
            if (ok) {
              try {
                localStorage.removeItem(PENDING_LOCALE_KEY);
              } catch {
                // ignore
              }
              lastConfirmedRef.current = { userId: user.id!, locale: pendingLocale as SupportedLocale };
            }
          })
          .finally(() => {
            syncInProgressRef.current = false;
          });
        return;
      }

      if (user.has_saved_preference && user.locale && isSupportedLocale(user.locale)) {
        // Returning user: saved DB preference is authoritative over device's anonymous cache
        initialReconciledUserIdRef.current = user.id;
        lastConfirmedRef.current = { userId: user.id, locale: user.locale as SupportedLocale };
        if (user.locale !== currentLocale) {
          setLocale(user.locale as SupportedLocale, false);
        }
        return;
      }

      if (!user.has_saved_preference) {
        // First-time user: push client pre-login pick to server
        syncInProgressRef.current = true;
        setLocale(currentLocale, true)
          .then((ok) => {
            if (ok) {
              try {
                localStorage.removeItem(PENDING_LOCALE_KEY);
              } catch {
                // ignore
              }
              initialReconciledUserIdRef.current = user.id;
              lastConfirmedRef.current = { userId: user.id!, locale: currentLocale };
            }
          })
          .finally(() => {
            syncInProgressRef.current = false;
          });
        return;
      }
    }

    // 2. Uniform unconfirmed-change retry for both initial and in-session modifications
    const isAlreadyConfirmed =
      lastConfirmedRef.current?.userId === user.id && lastConfirmedRef.current.locale === currentLocale;

    if (!isAlreadyConfirmed) {
      syncInProgressRef.current = true;
      setLocale(currentLocale, true)
        .then((ok) => {
          if (ok) {
            try {
              localStorage.removeItem(PENDING_LOCALE_KEY);
            } catch {
              // ignore
            }
            initialReconciledUserIdRef.current = user.id;
            lastConfirmedRef.current = { userId: user.id!, locale: currentLocale };
          }
        })
        .finally(() => {
          syncInProgressRef.current = false;
        });
    }
  }, [user?.id, user?.locale, user?.has_saved_preference, setLocale, isAuthenticated, isLoading]);

  useEffect(() => {
    attemptSync();

    const handleReconnect = () => {
      if (navigator.onLine) {
        attemptSync();
      }
    };

    window.addEventListener("online", handleReconnect);
    window.addEventListener("focus", handleReconnect);
    return () => {
      window.removeEventListener("online", handleReconnect);
      window.removeEventListener("focus", handleReconnect);
    };
  }, [attemptSync]);

  return null;
};

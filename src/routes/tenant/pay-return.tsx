import React, { useEffect, useState, useCallback, useRef } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, CheckCircle2, AlertCircle, ArrowLeft, RefreshCw } from "lucide-react";
import { QUERY_KEYS } from "@/lib/queryKeys";
import { verifyTenantDuePay, verifyTenantOrderPay } from "@/api/pay";
import { getMyDues } from "@/api/tenant";
import { useLocale } from "@/i18n";
import { formatApiError } from "@/i18n/formatError";
import type { Due } from "@pg/types";

export const TenantPayReturnView: React.FC = () => {
  const { t } = useLocale();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [status, setStatus] = useState<"CONFIRMING" | "PAID" | "WAIVED" | "STILL_PENDING" | "ERROR">("CONFIRMING");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [recheckCount, setRecheckCount] = useState(0);
  const pollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Extract query params from location search
  const searchParams = new URLSearchParams(typeof window !== "undefined" ? window.location.search : "");
  const dueId = searchParams.get("due_id") || "";
  const orderId = searchParams.get("order_id") || "";

  const markPaid = useCallback(() => {
    if (pollTimerRef.current) {
      clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    setStatus("PAID");
    queryClient.invalidateQueries({ queryKey: QUERY_KEYS.tenantDues });
    queryClient.invalidateQueries({ queryKey: QUERY_KEYS.tenantPayments });
    queryClient.invalidateQueries({ queryKey: QUERY_KEYS.tenantProfile });
  }, [queryClient]);

  const markWaived = useCallback(() => {
    if (pollTimerRef.current) {
      clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    setStatus("WAIVED");
    queryClient.invalidateQueries({ queryKey: QUERY_KEYS.tenantDues });
  }, [queryClient]);

  const checkStatus = useCallback(async (): Promise<{ settled: boolean; error?: unknown }> => {
    if (!dueId) {
      return { settled: false };
    }
    try {
      const data = await queryClient.fetchQuery<Due[]>({
        queryKey: QUERY_KEYS.tenantDues,
        queryFn: getMyDues,
        staleTime: 0,
      });
      const dues = Array.isArray(data) ? data : ((data as any)?.dues || []);
      if (dueId) {
        const match = dues.find((d: Due) => d.id === dueId);
        if (match) {
          if (match.status === "paid") {
            markPaid();
            return { settled: true };
          }
          if (match.status === "waived") {
            markWaived();
            return { settled: true };
          }
        }
      }
      return { settled: false };
    } catch (err) {
      return { settled: false, error: err };
    }
  }, [dueId, markPaid, markWaived, queryClient]);

  useEffect(() => {
    if (!orderId && !dueId) {
      setErrorMsg(t("payreturn.missingRef"));
      setStatus("ERROR");
      return;
    }

    let active = true;
    const deadline = Date.now() + 60 * 1000;
    let delay = 1500;
    let inFlight = false;
    let lastError: unknown = null;

    const executeVerify = async (): Promise<boolean> => {
      if (inFlight) return false;
      inFlight = true;
      lastError = null;
      let hadSuccess = false;
      try {
        // 1. Order-ID-based verification (standard Cashfree return flow)
        if (orderId) {
          try {
            const res = await verifyTenantOrderPay(orderId);
            hadSuccess = true;
            if (active && res.paid) {
              markPaid();
              return true;
            }
            const upperStatus = res.status?.toUpperCase();
            if (active && upperStatus === "EXPIRED") {
              if (pollTimerRef.current) {
                clearTimeout(pollTimerRef.current);
                pollTimerRef.current = null;
              }
              setErrorMsg(t("payreturn.expired"));
              setStatus("ERROR");
              return true;
            }
            if (active && upperStatus === "FAILED") {
              if (pollTimerRef.current) {
                clearTimeout(pollTimerRef.current);
                pollTimerRef.current = null;
              }
              setErrorMsg(t("payreturn.verifyFailed"));
              setStatus("ERROR");
              return true;
            }
          } catch (err) {
            lastError = err;
          }
        }

        // 2. Due-ID-based verification fallback
        if (dueId) {
          try {
            const res = await verifyTenantDuePay(dueId);
            hadSuccess = true;
            if (active && res.paid) {
              markPaid();
              return true;
            }
            const upperStatus = res.status?.toUpperCase();
            if (active && upperStatus === "EXPIRED") {
              if (pollTimerRef.current) {
                clearTimeout(pollTimerRef.current);
                pollTimerRef.current = null;
              }
              setErrorMsg(t("payreturn.expired"));
              setStatus("ERROR");
              return true;
            }
            if (active && upperStatus === "FAILED") {
              if (pollTimerRef.current) {
                clearTimeout(pollTimerRef.current);
                pollTimerRef.current = null;
              }
              setErrorMsg(t("payreturn.verifyFailed"));
              setStatus("ERROR");
              return true;
            }
          } catch (err) {
            lastError = err;
          }
        }

        // 3. Check dues list for settled status
        const checkRes = await checkStatus();
        if (checkRes.error) {
          if (!hadSuccess) lastError = checkRes.error;
        } else if (dueId) {
          hadSuccess = true;
        }
        if (hadSuccess) {
          lastError = null;
        }
        return checkRes.settled;
      } finally {
        inFlight = false;
      }
    };

    // Polling backstop with progressive backoff (1.5s -> 2s -> 3s -> 4s)
    const poll = async () => {
      if (!active) return;
      const isSettled = await executeVerify();
      if (isSettled || !active) return;

      if (Date.now() >= deadline) {
        if (lastError) {
          setErrorMsg(formatApiError(lastError, t, "payreturn.verifyFailed"));
          setStatus("ERROR");
        } else {
          setStatus("STILL_PENDING");
        }
        return;
      }

      delay = Math.min(delay + 500, 4000);
      pollTimerRef.current = setTimeout(poll, delay);
    };

    // Sequential: verify immediately first, then poll backstop
    executeVerify().then((settled) => {
      if (!settled && active) {
        pollTimerRef.current = setTimeout(poll, delay);
      }
    });

    return () => {
      active = false;
      if (pollTimerRef.current) {
        clearTimeout(pollTimerRef.current);
      }
    };
  }, [checkStatus, dueId, orderId, markPaid, recheckCount, t]);

  return (
    <div className="max-w-md mx-auto p-4 space-y-6 pt-12">
      <div className="text-center space-y-2">
        <h1 className="t-h2 font-semibold text-ink">{t("payreturn.title")}</h1>
        {orderId && <p className="t-caption text-ink-muted">{t("payreturn.reference")}: {orderId}</p>}
      </div>

      {status === "PAID" ? (
        <div className="p-6 rounded-[16px] bg-success-tint border border-success/20 text-center space-y-4">
          <CheckCircle2 className="w-12 h-12 text-success mx-auto" />
          <div>
            <p className="t-h2 font-semibold text-success">{t("payreturn.received")}</p>
            <p className="t-body-sm text-ink-muted mt-1">
              {t("payreturn.receivedDesc")}
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate({ to: "/tenant/dues" })}
            className="w-full h-12 rounded-[10px] bg-accent text-accent-contrast font-semibold t-body-sm inline-flex items-center justify-center gap-2"
          >
            {t("payreturn.backToDues")}
          </button>
        </div>
      ) : status === "WAIVED" ? (
        <div className="p-6 rounded-[16px] bg-surface border border-hairline text-center space-y-4">
          <CheckCircle2 className="w-12 h-12 text-accent-text mx-auto" />
          <div>
            <p className="t-h2 font-semibold text-ink">{t("payreturn.waived")}</p>
            <p className="t-body-sm text-ink-muted mt-1">
              {t("payreturn.waivedDesc")}
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate({ to: "/tenant/dues" })}
            className="w-full h-12 rounded-[10px] bg-accent text-accent-contrast font-semibold t-body-sm inline-flex items-center justify-center gap-2"
          >
            {t("payreturn.backToDues")}
          </button>
        </div>
      ) : status === "CONFIRMING" ? (
        <div className="p-8 rounded-[16px] border border-hairline bg-surface text-center space-y-4">
          <Loader2 className="w-10 h-10 animate-spin text-accent-text mx-auto" aria-hidden="true" />
          <div role="status" aria-live="polite">
            <p className="t-h3 font-semibold text-ink">{t("payreturn.verifying")}</p>
            <p className="t-body-sm text-ink-muted mt-1">{t("payreturn.verifyingDesc")}</p>
          </div>
          <button
            type="button"
            onClick={() => navigate({ to: "/tenant/dues" })}
            className="w-full h-12 rounded-[10px] border border-hairline text-ink font-semibold t-body-sm inline-flex items-center justify-center gap-2"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" /> {t("payreturn.viewDues")}
          </button>
        </div>
      ) : status === "ERROR" ? (
        <div role="alert" className="p-6 rounded-[16px] border border-danger/20 bg-danger-tint text-center space-y-4">
          <AlertCircle className="w-10 h-10 text-danger mx-auto" />
          <div>
            <p className="t-h3 font-semibold text-ink">{t("common.error")}</p>
            <p className="t-body-sm text-ink-muted mt-1">
              {errorMsg || t("payreturn.verifyFailed")}
            </p>
          </div>
          <div className="space-y-2.5">
            {(orderId || dueId) && (
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setStatus("CONFIRMING");
                  setRecheckCount((c) => c + 1);
                }}
                className="w-full h-12 rounded-[10px] bg-accent text-accent-contrast font-semibold t-body-sm inline-flex items-center justify-center gap-2"
              >
                <RefreshCw className="w-4 h-4" />
                {t("paypanel.checkAgainBtn")}
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate({ to: "/tenant/dues" })}
              className="w-full h-12 rounded-[10px] border border-hairline bg-surface text-ink font-semibold t-body-sm"
            >
              {t("payreturn.backToDues")}
            </button>
          </div>
        </div>
      ) : status === "STILL_PENDING" ? (
        <div className="p-6 rounded-[16px] border border-hairline bg-surface text-center space-y-4">
          <AlertCircle className="w-10 h-10 text-accent-text mx-auto" />
          <div>
            <p className="t-h3 font-semibold text-ink">{t("payreturn.inProgress")}</p>
            <p className="t-body-sm text-ink-muted mt-1">
              {t("payreturn.inProgressDesc")}
            </p>
          </div>
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => {
                setStatus("CONFIRMING");
                setRecheckCount((c) => c + 1);
              }}
              className="w-full h-12 rounded-[10px] bg-accent text-accent-contrast font-semibold t-body-sm inline-flex items-center justify-center gap-2"
            >
              <RefreshCw className="w-4 h-4" />
              {t("paypanel.checkAgainBtn")}
            </button>
            <button
              type="button"
              onClick={() => navigate({ to: "/tenant/dues" })}
              className="w-full h-12 rounded-[10px] border border-hairline text-ink font-semibold t-body-sm"
            >
              {t("payreturn.backToDues")}
            </button>
          </div>
        </div>
      ) : (
        <div className="p-8 rounded-[16px] border border-hairline bg-surface text-center space-y-4">
          <Loader2 className="w-10 h-10 animate-spin text-accent-text mx-auto" />
          <div>
            <p className="t-h3 font-semibold text-ink">{t("payreturn.verifying")}</p>
            <p className="t-body-sm text-ink-muted mt-1">
              {t("payreturn.verifyingDesc")}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};

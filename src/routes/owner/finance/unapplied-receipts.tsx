import React, { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  CreditCard,
  Loader2,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
} from "lucide-react";
import type { UnmatchedGatewayReceipt } from "@pg/types";
import {
  applyUnappliedReceiptCredit,
  listUnappliedReceipts,
  refundUnappliedReceipt,
  requestUnappliedReceiptRefundOTP,
} from "@/api/payments";
import { FinanceNav } from "@/components/owner/FinanceNav";
import { QUERY_KEYS } from "@/lib/queryKeys";
import { formatPaise } from "@/lib/utils";
import { formatApiError, useLocale } from "@/i18n";

type StatusFilter = "held" | "resolving" | "resolved" | "all";
type ResolutionMode = "credit" | "refund";

function generateIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `ur_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

function getOrCreateAttemptKey(receiptId: string): string {
  const storageKey = `pg_unapplied_attempt:${receiptId}`;
  try {
    const existing = sessionStorage.getItem(storageKey);
    if (existing) return existing;
    const fresh = generateIdempotencyKey();
    sessionStorage.setItem(storageKey, fresh);
    return fresh;
  } catch {
    return generateIdempotencyKey();
  }
}

function clearAttemptKey(receiptId: string): void {
  try {
    sessionStorage.removeItem(`pg_unapplied_attempt:${receiptId}`);
  } catch {
    /* best effort */
  }
}

export const FinanceUnappliedReceiptsView: React.FC = () => {
  const { t } = useLocale();
  const queryClient = useQueryClient();

  const [statusFilter, setStatusFilter] = useState<StatusFilter>("held");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mode, setMode] = useState<ResolutionMode>("credit");
  const [reason, setReason] = useState("");
  const [notes, setNotes] = useState("");
  const [otp, setOtp] = useState("");
  const [otpDestination, setOtpDestination] = useState("");
  const [sendingOtp, setSendingOtp] = useState(false);
  const [confirmingAction, setConfirmingAction] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const receiptsQuery = useQuery({
    queryKey: QUERY_KEYS.unappliedReceipts(statusFilter),
    queryFn: () => listUnappliedReceipts(statusFilter === "all" ? undefined : statusFilter),
  });

  const receipts = useMemo(() => receiptsQuery.data ?? [], [receiptsQuery.data]);
  const selectedReceipt: UnmatchedGatewayReceipt | null = useMemo(
    () => receipts.find((r) => r.id === selectedId) ?? receipts[0] ?? null,
    [receipts, selectedId]
  );

  const selectReceipt = (r: UnmatchedGatewayReceipt) => {
    setSelectedId(r.id);
    setActionError(null);
    setActionSuccess(null);
    setConfirmingAction(false);
    setOtp("");
    setOtpDestination("");
  };

  const creditMutation = useMutation({
    mutationFn: async (receipt: UnmatchedGatewayReceipt) => {
      const idempotencyKey = getOrCreateAttemptKey(receipt.id);
      return applyUnappliedReceiptCredit(receipt.id, {
        idempotency_key: idempotencyKey,
        notes: notes.trim() || undefined,
        step_up_auth: otp.trim() ? { otp: otp.trim() } : undefined,
      });
    },
    onSuccess: (_res, receipt) => {
      clearAttemptKey(receipt.id);
      setActionError(null);
      setActionSuccess(t("owner.unapplied.creditSuccess"));
      setConfirmingAction(false);
      setNotes("");
      setOtp("");
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.unappliedReceipts() });
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.reconciliation() });
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.payments() });
    },
    onError: (err) => {
      setConfirmingAction(false);
      setActionError(formatApiError(err, t));
    },
  });

  const refundMutation = useMutation({
    mutationFn: async (receipt: UnmatchedGatewayReceipt) => {
      const idempotencyKey = getOrCreateAttemptKey(receipt.id);
      return refundUnappliedReceipt(receipt.id, {
        idempotency_key: idempotencyKey,
        reason: reason.trim(),
        notes: notes.trim() || undefined,
        step_up_auth: otp.trim() ? { otp: otp.trim() } : undefined,
      });
    },
    onSuccess: (_res, receipt) => {
      clearAttemptKey(receipt.id);
      setActionError(null);
      setActionSuccess(t("owner.unapplied.refundSuccess"));
      setConfirmingAction(false);
      setReason("");
      setNotes("");
      setOtp("");
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.unappliedReceipts() });
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.ownerRefunds() });
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.reconciliation() });
    },
    onError: (err) => {
      setConfirmingAction(false);
      setActionError(formatApiError(err, t));
    },
  });

  const handleRequestOtp = async () => {
    if (!selectedReceipt) return;
    setSendingOtp(true);
    setActionError(null);
    try {
      const res = await requestUnappliedReceiptRefundOTP(selectedReceipt.id);
      setOtpDestination(res.destination);
    } catch (err) {
      setActionError(formatApiError(err, t));
    } finally {
      setSendingOtp(false);
    }
  };

  const handleSubmit = () => {
    if (!selectedReceipt) return;
    setActionError(null);
    setActionSuccess(null);

    if (mode === "refund" && reason.trim().length < 3) {
      setActionError(t("owner.unapplied.reasonRequired"));
      return;
    }
    if (!confirmingAction) {
      setConfirmingAction(true);
      return;
    }

    if (mode === "credit") {
      creditMutation.mutate(selectedReceipt);
    } else {
      refundMutation.mutate(selectedReceipt);
    }
  };

  const isMutating = creditMutation.isPending || refundMutation.isPending;

  const filterTabs = [
    { id: "held", labelKey: "owner.unapplied.filterHeld" },
    { id: "resolving", labelKey: "owner.unapplied.filterResolving" },
    { id: "resolved", labelKey: "owner.unapplied.filterResolved" },
    { id: "all", labelKey: "owner.unapplied.filterAll" },
  ] as const;

  return (
    <div className="space-y-6">
      <FinanceNav />

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="t-h1 text-ink">{t("owner.unapplied.title")}</h1>
          <p className="text-sm text-ink-muted">{t("owner.unapplied.subtitle")}</p>
        </div>
        <button
          type="button"
          onClick={() => receiptsQuery.refetch()}
          disabled={receiptsQuery.isFetching}
          className="inline-flex items-center gap-2 px-3.5 py-2 bg-surface border border-hairline rounded-xl text-xs font-semibold text-ink hover:bg-bg transition"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${receiptsQuery.isFetching ? "animate-spin" : ""}`} />
          <span>{t("owner.unapplied.refresh")}</span>
        </button>
      </div>

      {/* Status Filter Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {filterTabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              setStatusFilter(tab.id);
              setSelectedId(null);
              setConfirmingAction(false);
              setActionError(null);
              setActionSuccess(null);
            }}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition ${
              statusFilter === tab.id
                ? "bg-ink text-surface"
                : "bg-surface border border-hairline text-ink-muted hover:text-ink"
            }`}
          >
            {t(tab.labelKey)}
          </button>
        ))}
      </div>

      {receiptsQuery.isLoading ? (
        <div className="p-8 bg-surface border border-hairline rounded-2xl flex items-center justify-center gap-2 text-sm text-ink-muted">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>{t("owner.unapplied.loading")}</span>
        </div>
      ) : receiptsQuery.isError ? (
        <div className="p-6 bg-danger/10 border border-danger/20 rounded-2xl flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-sm text-danger">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{formatApiError(receiptsQuery.error, t)}</span>
          </div>
          <button
            type="button"
            onClick={() => receiptsQuery.refetch()}
            className="px-3.5 py-1.5 bg-surface border border-hairline rounded-xl text-xs font-semibold text-ink"
          >
            {t("owner.unapplied.retry")}
          </button>
        </div>
      ) : receipts.length === 0 ? (
        <div className="p-8 bg-surface border border-hairline rounded-2xl text-center space-y-2">
          <CheckCircle2 className="w-8 h-8 text-success mx-auto" />
          <p className="text-sm font-semibold text-ink">{t("owner.unapplied.emptyTitle")}</p>
          <p className="text-xs text-ink-muted">{t("owner.unapplied.emptyDesc")}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Receipt Queue */}
          <div className="lg:col-span-7 space-y-3">
            {receipts.map((item) => {
              const isSelected = selectedReceipt?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectReceipt(item)}
                  className={`w-full text-left p-4 rounded-2xl border transition ${
                    isSelected
                      ? "bg-accent-tint/40 border-accent"
                      : "bg-surface border-hairline hover:border-ink-muted/40"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="t-amount font-semibold text-ink">{formatPaise(item.amount_paise)}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                            item.status === "held"
                              ? "bg-warning/15 text-warning"
                              : item.status === "resolving"
                                ? "bg-accent-tint text-accent"
                                : "bg-success/15 text-success"
                          }`}
                        >
                          {item.status}
                        </span>
                      </div>
                      <p className="text-xs font-mono text-ink-muted truncate">
                        {item.provider_order_id}
                      </p>
                      <p className="text-xs text-ink-muted">{item.failure_reason}</p>
                    </div>
                    <span className="text-xs text-ink-muted shrink-0">
                      {new Date(item.created_at).toLocaleDateString()}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Detail & Resolution Panel */}
          {selectedReceipt && (
            <div className="lg:col-span-5 bg-surface border border-hairline rounded-2xl p-5 space-y-4 h-fit">
              <div className="flex items-center justify-between border-b border-hairline pb-3">
                <h2 className="text-sm font-bold text-ink">{t("owner.unapplied.detailTitle")}</h2>
                <span className="t-amount font-semibold text-ink">{formatPaise(selectedReceipt.amount_paise)}</span>
              </div>

              <dl className="space-y-2 text-xs">
                <div className="flex justify-between gap-2">
                  <dt className="text-ink-muted">{t("owner.unapplied.orderId")}</dt>
                  <dd className="font-mono text-ink text-right break-all">{selectedReceipt.provider_order_id}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-ink-muted">{t("owner.unapplied.paymentId")}</dt>
                  <dd className="font-mono text-ink text-right break-all">
                    {selectedReceipt.cf_payment_id || selectedReceipt.provider_payment_id}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-ink-muted">{t("owner.unapplied.failureReason")}</dt>
                  <dd className="text-ink text-right">{selectedReceipt.failure_reason}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-ink-muted">{t("owner.unapplied.receivedAt")}</dt>
                  <dd className="text-ink text-right">{new Date(selectedReceipt.created_at).toLocaleString()}</dd>
                </div>
                {selectedReceipt.resolution_action && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-ink-muted">{t("owner.unapplied.resolutionAction")}</dt>
                    <dd className="font-semibold text-ink text-right">{selectedReceipt.resolution_action}</dd>
                  </div>
                )}
              </dl>

              {actionSuccess && (
                <div className="p-3 bg-success/10 border border-success/20 rounded-xl text-xs text-success flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{actionSuccess}</span>
                </div>
              )}

              {actionError && (
                <div className="p-3 bg-danger/10 border border-danger/20 rounded-xl text-xs text-danger flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{actionError}</span>
                </div>
              )}

              {selectedReceipt.status === "resolving" && (
                <div className="p-3 bg-accent-tint border border-accent/30 rounded-xl text-xs text-accent flex items-start gap-2">
                  <Clock className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{t("owner.unapplied.resolvingNotice")}</span>
                </div>
              )}

              {selectedReceipt.status === "held" && (
                <div className="space-y-4 pt-2 border-t border-hairline">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setMode("credit");
                        setConfirmingAction(false);
                        setActionError(null);
                      }}
                      className={`py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 border transition ${
                        mode === "credit"
                          ? "bg-ink text-surface border-ink"
                          : "bg-bg text-ink-muted border-hairline hover:text-ink"
                      }`}
                    >
                      <CreditCard className="w-3.5 h-3.5" />
                      <span>{t("owner.unapplied.modeCredit")}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMode("refund");
                        setConfirmingAction(false);
                        setActionError(null);
                      }}
                      className={`py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 border transition ${
                        mode === "refund"
                          ? "bg-ink text-surface border-ink"
                          : "bg-bg text-ink-muted border-hairline hover:text-ink"
                      }`}
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>{t("owner.unapplied.modeRefund")}</span>
                    </button>
                  </div>

                  {mode === "refund" && (
                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-ink">
                        {t("owner.unapplied.reasonLabel")}
                      </label>
                      <input
                        type="text"
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        placeholder={t("owner.unapplied.reasonPlaceholder")}
                        maxLength={100}
                        className="w-full px-3 py-2 bg-bg border border-hairline rounded-xl text-xs text-ink"
                      />
                    </div>
                  )}

                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-ink">
                      {t("owner.unapplied.notesLabel")}
                    </label>
                    <input
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder={t("owner.unapplied.notesPlaceholder")}
                      maxLength={255}
                      className="w-full px-3 py-2 bg-bg border border-hairline rounded-xl text-xs text-ink"
                    />
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-semibold text-ink">
                        {t("owner.unapplied.otpLabel")}
                      </label>
                      <button
                        type="button"
                        onClick={handleRequestOtp}
                        disabled={sendingOtp || isMutating}
                        className="text-xs font-semibold text-accent hover:underline disabled:opacity-50"
                      >
                        {sendingOtp ? t("owner.unapplied.sendingOtp") : t("owner.unapplied.sendOtp")}
                      </button>
                    </div>
                    {otpDestination && (
                      <p className="text-xs text-ink-muted">
                        {t("owner.refund.codeSent", { destination: otpDestination })}
                      </p>
                    )}
                    <input
                      type="text"
                      inputMode="numeric"
                      value={otp}
                      onChange={(e) => setOtp(e.target.value)}
                      placeholder={t("owner.refund.stepUpPlaceholder")}
                      aria-label={t("owner.refund.stepUpPlaceholder")}
                      maxLength={12}
                      className="w-full px-3 py-2 bg-bg border border-border-control rounded-xl text-xs text-ink"
                    />
                  </div>

                  {confirmingAction && (
                    <div className="p-3 bg-warning/10 border border-warning/20 rounded-xl text-xs text-warning flex items-start gap-2">
                      <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>
                        {mode === "credit"
                          ? t("owner.unapplied.confirmCredit", { amount: formatPaise(selectedReceipt.amount_paise) })
                          : t("owner.unapplied.confirmRefund", { amount: formatPaise(selectedReceipt.amount_paise) })}
                      </span>
                    </div>
                  )}

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleSubmit}
                      disabled={isMutating}
                      className="flex-1 py-2.5 px-4 bg-accent text-accent-contrast rounded-xl text-xs font-semibold hover:bg-accent/90 disabled:opacity-50 flex items-center justify-center gap-2 transition"
                    >
                      {isMutating && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>
                        {confirmingAction
                          ? t("owner.unapplied.confirmButton")
                          : mode === "credit"
                            ? t("owner.unapplied.applyCreditBtn")
                            : t("owner.unapplied.issueRefundBtn")}
                      </span>
                    </button>
                    {confirmingAction && (
                      <button
                        type="button"
                        onClick={() => setConfirmingAction(false)}
                        disabled={isMutating}
                        className="py-2.5 px-3 bg-bg border border-hairline rounded-xl text-xs font-semibold text-ink"
                      >
                        {t("common.cancel")}
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

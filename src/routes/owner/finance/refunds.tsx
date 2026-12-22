import React, { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import type { GatewayRefund, GatewayRefundStatus, RefundProviderStatus } from "@pg/types";
import {
  checkRefundProviderStatus,
  listOwnerRefunds,
  requestRefundOTP,
  resolveReviewRefund,
} from "@/api/payments";
import { FinanceNav } from "@/components/owner/FinanceNav";
import { QUERY_KEYS } from "@/lib/queryKeys";
import { formatPaise } from "@/lib/utils";
import { formatApiError, useLocale } from "@/i18n";

type RefundFilter = GatewayRefundStatus | "all";

const TERMINAL_CANCEL_STATUSES = new Set(["CANCELLED", "CANCELED", "FAILED", "REJECTED"]);

export const FinanceRefundsView: React.FC = () => {
  const { t } = useLocale();
  const queryClient = useQueryClient();

  const [statusFilter, setStatusFilter] = useState<RefundFilter>("needs_review");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [providerStatus, setProviderStatus] = useState<RefundProviderStatus | null>(null);
  const [reason, setReason] = useState("");
  const [otp, setOtp] = useState("");
  const [otpDestination, setOtpDestination] = useState("");
  const [sendingOtp, setSendingOtp] = useState(false);
  const [pendingAction, setPendingAction] = useState<"confirm_succeeded" | "cancel" | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const refundsQuery = useQuery({
    queryKey: QUERY_KEYS.ownerRefunds(statusFilter),
    queryFn: () =>
      listOwnerRefunds({
        status: statusFilter === "all" ? undefined : statusFilter,
        limit: 50,
        offset: 0,
      }),
  });

  const refunds = useMemo(() => refundsQuery.data?.refunds ?? [], [refundsQuery.data]);
  const selectedRefund: GatewayRefund | null = useMemo(
    () => refunds.find((r) => r.id === selectedId) ?? refunds[0] ?? null,
    [refunds, selectedId]
  );

  const selectRefund = (rf: GatewayRefund) => {
    setSelectedId(rf.id);
    setProviderStatus(null);
    setPendingAction(null);
    setActionError(null);
    setActionSuccess(null);
    setOtp("");
    setOtpDestination("");
  };

  const checkProviderMutation = useMutation({
    mutationFn: (rf: GatewayRefund) => checkRefundProviderStatus(rf.payment_id, rf.id),
    onSuccess: (res) => {
      setProviderStatus(res);
      setActionError(null);
    },
    onError: (err) => {
      setActionError(formatApiError(err, t));
    },
  });

  const resolveMutation = useMutation({
    mutationFn: ({ rf, action }: { rf: GatewayRefund; action: "confirm_succeeded" | "cancel" }) =>
      resolveReviewRefund(rf.payment_id, rf.id, {
        action,
        reason: reason.trim(),
        otp: otp.trim() || undefined,
      }),
    onSuccess: () => {
      setActionError(null);
      setActionSuccess(t("owner.financeRefunds.resolveSuccess"));
      setPendingAction(null);
      setProviderStatus(null);
      setReason("");
      setOtp("");
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.ownerRefunds() });
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.payments() });
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.reconciliation() });
    },
    onError: (err) => {
      setPendingAction(null);
      setActionError(formatApiError(err, t));
    },
  });

  const handleRequestOtp = async () => {
    if (!selectedRefund) return;
    setSendingOtp(true);
    setActionError(null);
    try {
      const res = await requestRefundOTP(selectedRefund.payment_id);
      setOtpDestination(res.destination);
    } catch (err) {
      setActionError(formatApiError(err, t));
    } finally {
      setSendingOtp(false);
    }
  };

  const handleResolve = (action: "confirm_succeeded" | "cancel") => {
    if (!selectedRefund) return;
    setActionError(null);
    setActionSuccess(null);

    if (reason.trim().length < 3 || reason.trim().length > 255) {
      setActionError(t("owner.financeRefunds.reasonRequired"));
      return;
    }
    if (pendingAction !== action) {
      setPendingAction(action);
      return;
    }
    resolveMutation.mutate({ rf: selectedRefund, action });
  };

  const canConfirmSucceeded = providerStatus?.provider_status === "SUCCESS";
  const canCancel = providerStatus ? TERMINAL_CANCEL_STATUSES.has(providerStatus.provider_status) : false;

  const filterTabs = [
    { id: "needs_review", labelKey: "owner.financeRefunds.filterNeedsReview" },
    { id: "initiated", labelKey: "owner.financeRefunds.filterInitiated" },
    { id: "pending", labelKey: "owner.financeRefunds.filterPending" },
    { id: "on_hold", labelKey: "owner.financeRefunds.filterOnHold" },
    { id: "succeeded", labelKey: "owner.financeRefunds.filterSucceeded" },
    { id: "failed", labelKey: "owner.financeRefunds.filterFailed" },
    { id: "cancelled", labelKey: "owner.financeRefunds.filterCancelled" },
    { id: "all", labelKey: "owner.financeRefunds.filterAll" },
  ] as const;

  return (
    <div className="space-y-6">
      <FinanceNav />

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="t-h1 text-ink">{t("owner.financeRefunds.title")}</h1>
          <p className="text-sm text-ink-muted">{t("owner.financeRefunds.subtitle")}</p>
        </div>
        <button
          type="button"
          onClick={() => refundsQuery.refetch()}
          disabled={refundsQuery.isFetching}
          className="inline-flex items-center gap-2 px-3.5 py-2 bg-surface border border-hairline rounded-xl text-xs font-semibold text-ink hover:bg-bg transition"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refundsQuery.isFetching ? "animate-spin" : ""}`} />
          <span>{t("owner.financeRefunds.refresh")}</span>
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
              setProviderStatus(null);
              setPendingAction(null);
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

      {refundsQuery.isLoading ? (
        <div className="p-8 bg-surface border border-hairline rounded-2xl flex items-center justify-center gap-2 text-sm text-ink-muted">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>{t("owner.financeRefunds.loading")}</span>
        </div>
      ) : refundsQuery.isError ? (
        <div className="p-6 bg-danger/10 border border-danger/20 rounded-2xl flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-sm text-danger">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{formatApiError(refundsQuery.error, t)}</span>
          </div>
          <button
            type="button"
            onClick={() => refundsQuery.refetch()}
            className="px-3.5 py-1.5 bg-surface border border-hairline rounded-xl text-xs font-semibold text-ink"
          >
            {t("owner.financeRefunds.retry")}
          </button>
        </div>
      ) : refunds.length === 0 ? (
        <div className="p-8 bg-surface border border-hairline rounded-2xl text-center space-y-2">
          <CheckCircle2 className="w-8 h-8 text-success mx-auto" />
          <p className="text-sm font-semibold text-ink">{t("owner.financeRefunds.emptyTitle")}</p>
          <p className="text-xs text-ink-muted">{t("owner.financeRefunds.emptyDesc")}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Refund Queue */}
          <div className="lg:col-span-7 space-y-3">
            {refunds.map((rf) => {
              const isSelected = selectedRefund?.id === rf.id;
              return (
                <button
                  key={rf.id}
                  type="button"
                  onClick={() => selectRefund(rf)}
                  className={`w-full text-left p-4 rounded-2xl border transition ${
                    isSelected
                      ? "bg-accent-tint/40 border-accent"
                      : "bg-surface border-hairline hover:border-ink-muted/40"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="t-amount font-semibold text-ink">{formatPaise(rf.amount_paise)}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                            rf.status === "needs_review"
                              ? "bg-warning/15 text-warning"
                              : rf.status === "succeeded"
                                ? "bg-success/15 text-success"
                                : rf.status === "failed" || rf.status === "cancelled"
                                  ? "bg-danger/15 text-danger"
                                  : "bg-accent-tint text-accent"
                          }`}
                        >
                          {rf.status}
                        </span>
                      </div>
                      <p className="text-xs font-mono text-ink-muted truncate">
                        {rf.refund_reference || rf.id}
                      </p>
                      <p className="text-xs text-ink-muted truncate">{rf.reason}</p>
                    </div>
                    <span className="text-xs text-ink-muted shrink-0">
                      {new Date(rf.created_at).toLocaleDateString()}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Detail & Recovery Panel */}
          {selectedRefund && (
            <div className="lg:col-span-5 bg-surface border border-hairline rounded-2xl p-5 space-y-4 h-fit">
              <div className="flex items-center justify-between border-b border-hairline pb-3">
                <h2 className="text-sm font-bold text-ink">{t("owner.financeRefunds.detailTitle")}</h2>
                <span className="t-amount font-semibold text-ink">{formatPaise(selectedRefund.amount_paise)}</span>
              </div>

              <dl className="space-y-2 text-xs">
                <div className="flex justify-between gap-2">
                  <dt className="text-ink-muted">{t("owner.financeRefunds.refundId")}</dt>
                  <dd className="font-mono text-ink text-right break-all">{selectedRefund.id}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-ink-muted">{t("owner.financeRefunds.paymentId")}</dt>
                  <dd className="font-mono text-ink text-right break-all">{selectedRefund.payment_id}</dd>
                </div>
                {selectedRefund.refund_reference && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-ink-muted">{t("owner.financeRefunds.reference")}</dt>
                    <dd className="font-mono text-ink text-right break-all">{selectedRefund.refund_reference}</dd>
                  </div>
                )}
                <div className="flex justify-between gap-2">
                  <dt className="text-ink-muted">{t("owner.financeRefunds.source")}</dt>
                  <dd className="text-ink text-right">{selectedRefund.source}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-ink-muted">{t("owner.financeRefunds.reason")}</dt>
                  <dd className="text-ink text-right">{selectedRefund.reason}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-ink-muted">{t("owner.financeRefunds.updatedAt")}</dt>
                  <dd className="text-ink text-right">{new Date(selectedRefund.updated_at).toLocaleString()}</dd>
                </div>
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

              {selectedRefund.status === "needs_review" && (
                <div className="space-y-4 pt-3 border-t border-hairline">
                  <div className="p-3 bg-warning/10 border border-warning/20 rounded-xl text-xs text-warning flex items-start gap-2">
                    <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{t("owner.financeRefunds.needsReviewWhy")}</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => checkProviderMutation.mutate(selectedRefund)}
                    disabled={checkProviderMutation.isPending}
                    className="w-full py-2 px-3 bg-bg border border-hairline rounded-xl text-xs font-semibold text-ink hover:bg-surface flex items-center justify-center gap-2 transition"
                  >
                    {checkProviderMutation.isPending ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <ShieldCheck className="w-3.5 h-3.5 text-accent" />
                    )}
                    <span>{t("owner.financeRefunds.checkProviderBtn")}</span>
                  </button>

                  {providerStatus && providerStatus.refund_id === selectedRefund.id && (
                    <div className="p-3 bg-bg border border-hairline rounded-xl space-y-1.5 text-xs">
                      <div className="flex justify-between">
                        <span className="text-ink-muted">{t("owner.financeRefunds.providerStatusLabel")}</span>
                        <span className="font-bold text-ink">{providerStatus.provider_status}</span>
                      </div>
                      {providerStatus.provider_refund_id && (
                        <div className="flex justify-between">
                          <span className="text-ink-muted">{t("owner.financeRefunds.providerRefundId")}</span>
                          <span className="font-mono text-ink">{providerStatus.provider_refund_id}</span>
                        </div>
                      )}
                      {!canConfirmSucceeded && !canCancel && (
                        <p className="text-warning pt-1">{t("owner.financeRefunds.providerNotTerminal")}</p>
                      )}
                    </div>
                  )}

                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-ink">
                      {t("owner.financeRefunds.resolutionReasonLabel")}
                    </label>
                    <input
                      type="text"
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder={t("owner.financeRefunds.resolutionReasonPlaceholder")}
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
                        disabled={sendingOtp || resolveMutation.isPending}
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

                  {pendingAction && (
                    <div className="p-3 bg-warning/10 border border-warning/20 rounded-xl text-xs text-warning flex items-start gap-2">
                      <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>
                        {pendingAction === "confirm_succeeded"
                          ? t("owner.financeRefunds.confirmSucceededPrompt")
                          : t("owner.financeRefunds.confirmCancelPrompt")}
                      </span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => handleResolve("confirm_succeeded")}
                      disabled={!canConfirmSucceeded || resolveMutation.isPending}
                      className="py-2.5 px-3 bg-success text-success-contrast rounded-xl text-xs font-semibold disabled:opacity-40 flex items-center justify-center gap-1.5 transition"
                    >
                      {resolveMutation.isPending && pendingAction === "confirm_succeeded" && (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      )}
                      <span>{t("owner.financeRefunds.confirmSucceededBtn")}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleResolve("cancel")}
                      disabled={!canCancel || resolveMutation.isPending}
                      className="py-2.5 px-3 bg-danger text-danger-contrast rounded-xl text-xs font-semibold disabled:opacity-40 flex items-center justify-center gap-1.5 transition"
                    >
                      {resolveMutation.isPending && pendingAction === "cancel" && (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      )}
                      <span>{t("owner.financeRefunds.cancelRefundBtn")}</span>
                    </button>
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

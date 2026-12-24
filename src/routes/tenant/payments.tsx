import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Copy, Check, FileText, Loader2, Printer } from "lucide-react";
import { getMyPayments, getPaymentReceipt } from "@/api/tenant";
import { QUERY_KEYS } from "@/lib/queryKeys";
import { AmountBadge } from "@/components/shared/AmountBadge";
import { Dialog } from "@/components/shared/Dialog";
import { QueryState } from "@/components/shared/QueryState";
import { formatDate, formatMatchedBy, formatPaise } from "@/lib/utils";
import { useLocale } from "@/i18n";
import { getOfflinePassbookSummary, getPassbookLastSync } from "@/lib/passbookCache";
import { useOnlineStatus } from "@/lib/useOnlineStatus";

export const TenantPaymentsView: React.FC = () => {
  const { t } = useLocale();
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [selectedPaymentId, setSelectedPaymentId] = useState<string | null>(null);
  const isOnline = useOnlineStatus();
  const isOffline = !isOnline;
  const { data: payments = [], isLoading, isError, error, refetch } = useQuery({
    queryKey: QUERY_KEYS.tenantPayments,
    queryFn: getMyPayments,
    refetchInterval: 30000,
  });
  const receiptQuery = useQuery({
    queryKey: ["tenant", "payment-receipt", selectedPaymentId],
    queryFn: () => getPaymentReceipt(selectedPaymentId!),
    enabled: !!selectedPaymentId,
  });
  const offlineSummary = isOffline || isError ? getOfflinePassbookSummary() : null;
  const lastSync = offlineSummary?.saved_at ?? getPassbookLastSync();

  const handleCopy = (text: string) => {
    void navigator.clipboard.writeText(text);
    setCopiedId(text);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const sorted = [...payments].sort(
    (a, b) => new Date(b.matched_at).getTime() - new Date(a.matched_at).getTime()
  );

  return (
    <div className="bg-surface border border-hairline rounded-2xl overflow-hidden shadow-sm">
      {isOffline && (
        <div role="status" className="bg-warning-tint border-b border-warning/30 px-4 py-3 space-y-1 text-xs text-warning">
          <div className="flex items-center justify-between">
            <span className="font-medium">{t("tenant.offlineSnapshot")}</span>
            <span className="text-muted">
              {lastSync ? t("tenant.lastSynced", { time: formatDate(new Date(lastSync).toISOString()) }) : t("tenant.offlineView")}
            </span>
          </div>
          {offlineSummary ? (
            <p className="text-ink-muted">
              {t("tenant.dues.offlineSummaryTitle")}: {formatPaise(offlineSummary.total_paid)} ·{" "}
              {t("tenant.dues.offlineSummaryBody", {
                amount: formatPaise(offlineSummary.outstanding_total),
                count: offlineSummary.pending_due_count,
              })}
            </p>
          ) : (
            <p className="text-ink-muted">{t("tenant.dues.offlineUnavailableBody")}</p>
          )}
        </div>
      )}
      {isOnline && isError && offlineSummary && (
        <div role="status" className="bg-warning-tint border-b border-warning/30 px-4 py-2.5 space-y-1 text-xs text-warning">
          <div className="flex items-center justify-between">
            <span className="font-medium">{t("tenant.payments.apiErrorSnapshot")}</span>
            <span className="text-muted">
              {lastSync ? t("tenant.lastSynced", { time: formatDate(new Date(lastSync).toISOString()) }) : null}
            </span>
          </div>
          <p className="text-ink-muted">
            {t("tenant.dues.apiErrorFallbackDesc")} {formatPaise(offlineSummary.total_paid)} ·{" "}
            {t("tenant.dues.offlineSummaryBody", {
              amount: formatPaise(offlineSummary.outstanding_total),
              count: offlineSummary.pending_due_count,
            })}
          </p>
        </div>
      )}
      {!isOffline && (
        <QueryState
          isLoading={isLoading}
          isError={isError}
          error={error as Error | null}
          isEmpty={!isLoading && !isError && sorted.length === 0}
          loadingMessage={t("tenant.loadingPayments")}
          emptyMessage={t("tenant.noPayments")}
          onRetry={() => refetch()}
        >
          <div className="divide-y divide-hairline">
            {sorted.map((p) => {
              const refId = p.upi_txn_id || p.cf_payment_id || p.provider_payment_id;
              return (
                <div key={p.id} className="px-6 py-4 flex items-center justify-between gap-3">
                  <div className="space-y-1">
                    <p className="text-sm text-ink">{formatMatchedBy(p.matched_by, t)}</p>
                    <p className="text-xs text-ink-muted">{formatDate(p.matched_at)}</p>
                    {refId && (
                      <div className="flex items-center gap-1.5 pt-0.5">
                        <span className="t-micro font-mono text-ink-muted select-all">
                          Ref: {refId}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopy(refId)}
                          title="Copy reference ID"
                          aria-label="Copy reference ID" // lint-allow-i18n
                          className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg hover:bg-hairline/20 text-ink-muted hover:text-ink transition"
                        >
                          {copiedId === refId ? (
                            <Check className="w-4 h-4 text-success" />
                          ) : (
                            <Copy className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                  <div className="flex flex-col items-end gap-2 shrink-0">
                    <AmountBadge amount={p.amount} variant="success" />
                    <button
                      type="button"
                      onClick={() => setSelectedPaymentId(p.id)}
                      className="min-h-[44px] px-3 rounded-[10px] border border-hairline bg-surface text-xs font-medium text-ink hover:bg-bg inline-flex items-center gap-1.5 transition"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      {/* lint-allow-i18n */}Receipt
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </QueryState>
      )}
      {selectedPaymentId && (
        <Dialog
          open={Boolean(selectedPaymentId)}
          onClose={() => setSelectedPaymentId(null)}
          title="Payment Receipt" // lint-allow-i18n
          description={selectedPaymentId}
          size="md"
          closeLabel={t("common.close")}
          dismissLabel={t("common.close")}
        >
          {receiptQuery.isLoading ? (
            <div className="py-6 flex items-center justify-center gap-2 text-sm text-ink-muted">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>{/* lint-allow-i18n */}Loading receipt…</span>
            </div>
          ) : receiptQuery.isError || !receiptQuery.data ? (
            <div role="alert" className="p-3 rounded-xl bg-danger/10 border border-danger/25 text-danger text-sm">
              {(receiptQuery.error as Error)?.message || /* lint-allow-i18n */ "Could not load receipt."}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="rounded-xl border border-hairline bg-bg p-4 space-y-2 text-sm">
                <div className="flex justify-between gap-2">
                  <span className="text-ink-muted">{/* lint-allow-i18n */}Status</span>
                  <span className={`font-semibold ${
                    receiptQuery.data.receipt_status === "refunded"
                      ? "text-ink-muted"
                      : receiptQuery.data.receipt_status === "partially_refunded"
                      ? "text-warning"
                      : "text-success"
                  }`}>
                    {receiptQuery.data.receipt_status === "refunded"
                      ? /* lint-allow-i18n */ "Refunded"
                      : receiptQuery.data.receipt_status === "partially_refunded"
                      ? /* lint-allow-i18n */ "Partially refunded"
                      : /* lint-allow-i18n */ "Paid"}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-ink-muted">{/* lint-allow-i18n */}Gross amount</span>
                  <span className="font-semibold text-ink">{formatPaise(receiptQuery.data.amount_paise)}</span>
                </div>
                {(receiptQuery.data.refunded_amount_paise ?? 0) > 0 ? (
                  <>
                    <div className="flex justify-between gap-2">
                      <span className="text-ink-muted">{/* lint-allow-i18n */}Refunded</span>
                      <span className="text-warning">-{formatPaise(receiptQuery.data.refunded_amount_paise!)}</span>
                    </div>
                    <div className="flex justify-between gap-2 border-t border-hairline pt-2">
                      <span className="text-ink-muted font-medium">{/* lint-allow-i18n */}Net retained</span>
                      <span className="font-semibold text-ink">
                        {formatPaise(receiptQuery.data.net_amount_paise ?? receiptQuery.data.amount_paise)}
                      </span>
                    </div>
                  </>
                ) : null}
                {(receiptQuery.data.pending_refund_amount_paise ?? 0) > 0 ? (
                  <p className="text-xs text-warning bg-warning-tint/40 rounded-lg px-2.5 py-1.5">
                    {/* lint-allow-i18n */}Refund in progress: {formatPaise(receiptQuery.data.pending_refund_amount_paise!)} (not yet deducted from net retained).
                  </p>
                ) : null}
                <div className="flex justify-between gap-2">
                  <span className="text-ink-muted">{/* lint-allow-i18n */}Verified on</span>
                  <span className="text-ink">{formatDate(receiptQuery.data.matched_at)}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-ink-muted">{/* lint-allow-i18n */}Method</span>
                  <span className="text-ink">{formatMatchedBy(receiptQuery.data.matched_by, t)}</span>
                </div>
                {receiptQuery.data.upi_txn_id ? (
                  <div className="flex justify-between gap-2">
                    <span className="text-ink-muted">{/* lint-allow-i18n */}Reference</span>
                    <span className="font-mono text-xs text-ink break-all">{receiptQuery.data.upi_txn_id}</span>
                  </div>
                ) : null}
                {(receiptQuery.data.cf_payment_id || receiptQuery.data.provider_payment_id) ? (
                  <div className="flex justify-between gap-2">
                    <span className="text-ink-muted">{/* lint-allow-i18n */}Gateway ref</span>
                    <span className="font-mono text-xs text-ink break-all">
                      {receiptQuery.data.provider_payment_id || receiptQuery.data.cf_payment_id}
                    </span>
                  </div>
                ) : null}
                <div className="flex justify-between gap-2">
                  <span className="text-ink-muted">{/* lint-allow-i18n */}Payment ID</span>
                  <span className="font-mono text-xs text-ink break-all">{receiptQuery.data.payment_id}</span>
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="min-h-[44px] h-11 px-4 rounded-xl bg-accent text-accent-contrast text-sm font-semibold inline-flex items-center gap-1.5"
                >
                  <Printer className="w-4 h-4" />
                  {/* lint-allow-i18n */}Print
                </button>
              </div>
            </div>
          )}
        </Dialog>
      )}
    </div>
  );
};

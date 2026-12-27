import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Copy, Check, FileText, Loader2, Printer, AlertTriangle } from "lucide-react";
import { getMyPayments, getPaymentReceipt } from "@/api/tenant";
import { QUERY_KEYS } from "@/lib/queryKeys";
import { AmountBadge } from "@/components/shared/AmountBadge";
import { Dialog } from "@/components/shared/Dialog";
import { QueryState } from "@/components/shared/QueryState";
import { formatDate, formatMatchedBy, formatPaise } from "@/lib/utils";
import { useLocale } from "@/i18n";
import { getOfflinePassbookSummary, getPassbookLastSync } from "@/lib/passbookCache";
import { useOnlineStatus } from "@/lib/useOnlineStatus";
import type { Payment, ReceiptStatus, ReconciliationStatus } from "@pg/types";

function receiptStatusLabel(
  status: ReceiptStatus | undefined,
  uiStatus: string | undefined,
  t: ReturnType<typeof useLocale>["t"]
): string {
  if (uiStatus === "HELD_UNAPPLIED") return t("tenant.receipt.statusHeld");
  switch (status) {
    case "refunded":
      return t("tenant.receipt.statusRefunded");
    case "partially_refunded":
      return t("tenant.receipt.statusPartiallyRefunded");
    case "reversed":
      return t("tenant.receipt.statusReversed");
    case "reversal_entry":
      return t("tenant.receipt.statusReversalEntry");
    case "paid":
    default:
      return t("tenant.receipt.statusPaid");
  }
}

function receiptStatusTextClass(status: ReceiptStatus | undefined, uiStatus?: string): string {
  if (uiStatus === "HELD_UNAPPLIED" || status === "partially_refunded") return "text-warning";
  if (status === "refunded" || status === "reversed" || status === "reversal_entry") {
    return "text-ink-muted";
  }
  return "text-success";
}

function amountBadgeVariant(
  status: ReceiptStatus | undefined,
  uiStatus?: string
): "success" | "warning" | "default" {
  if (uiStatus === "HELD_UNAPPLIED" || status === "partially_refunded") return "warning";
  if (status === "refunded" || status === "reversed" || status === "reversal_entry") {
    return "default";
  }
  return "success";
}

function canOpenReceipt(p: Payment): boolean {
  if (p.ui_status === "HELD_UNAPPLIED" || p.is_unapplied) return false;
  if (p.receipt_status === "reversal_entry" || p.amount <= 0) return false;
  return true;
}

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
    (a, b) =>
      new Date(b.matched_at || b.created_at).getTime() -
      new Date(a.matched_at || a.created_at).getTime()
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
              const statusLabel = receiptStatusLabel(p.receipt_status, p.ui_status, t);
              const badgeVariant = amountBadgeVariant(p.receipt_status, p.ui_status);
              const reconPending = p.reconciliation_status === ("pending" as ReconciliationStatus);
              const displayAmount =
                p.receipt_status === "partially_refunded" && typeof p.net_amount_paise === "number"
                  ? p.net_amount_paise
                  : p.amount;
              return (
                <div key={p.id} className="px-6 py-4 flex items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm text-ink">{formatMatchedBy(p.matched_by, t)}</p>
                      <span
                        data-testid={`payment-status-${p.id}`}
                        className={`text-xs font-medium ${receiptStatusTextClass(p.receipt_status, p.ui_status)}`}
                      >
                        {statusLabel}
                      </span>
                      {reconPending && (
                        <span
                          role="status"
                          data-testid={`payment-recon-pending-${p.id}`}
                          className="t-micro inline-flex items-center gap-1 rounded-md bg-warning-tint px-2 py-0.5 font-medium text-warning"
                        >
                          <AlertTriangle className="w-3 h-3" />
                          {t("tenant.receipt.reconciliationPending")}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-ink-muted">{formatDate(p.matched_at || p.created_at)}</p>
                    {(p.refunded_amount_paise ?? 0) > 0 && p.receipt_status === "partially_refunded" && (
                      <p className="text-xs text-ink-muted">
                        {t("tenant.receipt.grossAmount")}: {formatPaise(p.amount)} ·{" "}
                        {t("tenant.receipt.refundedAmount")}: -{formatPaise(p.refunded_amount_paise!)}
                      </p>
                    )}
                    {refId && (
                      <div className="flex items-center gap-1.5 pt-0.5">
                        <span className="t-micro font-mono text-ink-muted select-all">
                          {t("tenant.receipt.reference")}: {refId}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopy(refId)}
                          title={t("tenant.receipt.copyRef")}
                          aria-label={t("tenant.receipt.copyRef")}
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
                    <AmountBadge amount={displayAmount} variant={badgeVariant} />
                    {canOpenReceipt(p) && (
                      <button
                        type="button"
                        onClick={() => setSelectedPaymentId(p.id)}
                        className="min-h-[44px] px-3 rounded-[10px] border border-hairline bg-surface text-xs font-medium text-ink hover:bg-bg inline-flex items-center gap-1.5 transition"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        {t("tenant.receipt.button")}
                      </button>
                    )}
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
          title={t("tenant.receipt.title")}
          description={selectedPaymentId}
          size="md"
          closeLabel={t("common.close")}
          dismissLabel={t("common.close")}
        >
          {receiptQuery.isLoading ? (
            <div className="py-6 flex items-center justify-center gap-2 text-sm text-ink-muted">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>{t("tenant.receipt.loading")}</span>
            </div>
          ) : receiptQuery.isError || !receiptQuery.data ? (
            <div role="alert" className="p-3 rounded-xl bg-danger/10 border border-danger/25 text-danger text-sm">
              {(receiptQuery.error as Error)?.message || t("tenant.receipt.loadError")}
            </div>
          ) : (
            <div className="space-y-4">
              {receiptQuery.data.reconciliation_status === "pending" && (
                <div
                  role="status"
                  data-testid="receipt-recon-pending-banner"
                  className="p-3 rounded-xl bg-warning-tint border border-warning/30 text-warning text-xs flex items-start gap-2"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <p className="font-semibold">{t("tenant.receipt.reconciliationPending")}</p>
                    <p className="text-ink-muted">{t("tenant.receipt.reconciliationPendingDesc")}</p>
                  </div>
                </div>
              )}
              <div className="rounded-xl border border-hairline bg-bg p-4 space-y-2 text-sm">
                <div className="flex justify-between gap-2">
                  <span className="text-ink-muted">{t("tenant.receipt.statusLabel")}</span>
                  <span
                    className={`font-semibold ${receiptStatusTextClass(receiptQuery.data.receipt_status)}`}
                  >
                    {receiptStatusLabel(receiptQuery.data.receipt_status, undefined, t)}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-ink-muted">{t("tenant.receipt.grossAmount")}</span>
                  <span className="font-semibold text-ink">{formatPaise(receiptQuery.data.amount_paise)}</span>
                </div>
                {(receiptQuery.data.refunded_amount_paise ?? 0) > 0 ? (
                  <>
                    <div className="flex justify-between gap-2">
                      <span className="text-ink-muted">{t("tenant.receipt.refundedAmount")}</span>
                      <span className="text-warning">-{formatPaise(receiptQuery.data.refunded_amount_paise!)}</span>
                    </div>
                    <div className="flex justify-between gap-2 border-t border-hairline pt-2">
                      <span className="text-ink-muted font-medium">{t("tenant.receipt.netRetained")}</span>
                      <span className="font-semibold text-ink">
                        {formatPaise(receiptQuery.data.net_amount_paise ?? receiptQuery.data.amount_paise)}
                      </span>
                    </div>
                  </>
                ) : null}
                {(receiptQuery.data.pending_refund_amount_paise ?? 0) > 0 ? (
                  <p className="text-xs text-warning bg-warning-tint/40 rounded-lg px-2.5 py-1.5">
                    {t("tenant.receipt.refundInProgress", {
                      amount: formatPaise(receiptQuery.data.pending_refund_amount_paise!),
                    })}
                  </p>
                ) : null}
                <div className="flex justify-between gap-2">
                  <span className="text-ink-muted">{t("tenant.receipt.verifiedOn")}</span>
                  <span className="text-ink">{formatDate(receiptQuery.data.matched_at)}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-ink-muted">{t("tenant.receipt.method")}</span>
                  <span className="text-ink">{formatMatchedBy(receiptQuery.data.matched_by, t)}</span>
                </div>
                {receiptQuery.data.upi_txn_id ? (
                  <div className="flex justify-between gap-2">
                    <span className="text-ink-muted">{t("tenant.receipt.reference")}</span>
                    <span className="font-mono text-xs text-ink break-all">{receiptQuery.data.upi_txn_id}</span>
                  </div>
                ) : null}
                {(receiptQuery.data.cf_payment_id || receiptQuery.data.provider_payment_id) ? (
                  <div className="flex justify-between gap-2">
                    <span className="text-ink-muted">{t("tenant.receipt.gatewayRef")}</span>
                    <span className="font-mono text-xs text-ink break-all">
                      {receiptQuery.data.provider_payment_id || receiptQuery.data.cf_payment_id}
                    </span>
                  </div>
                ) : null}
                <div className="flex justify-between gap-2">
                  <span className="text-ink-muted">{t("tenant.receipt.paymentId")}</span>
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
                  {t("tenant.receipt.print")}
                </button>
              </div>
            </div>
          )}
        </Dialog>
      )}
    </div>
  );
};

import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useVirtualizer } from "@tanstack/react-virtual";
import { getDues, markCashPaid, waiveDue, createDueToken, getDueQR, matchDue } from "@/api/dues";
import { getOwnerDuePay } from "@/api/pay";
import { getTenants } from "@/api/tenants";
import { QUERY_KEYS } from "@/lib/queryKeys";
import { AmountBadge } from "@/components/shared/AmountBadge";
import { StatusPill } from "@/components/shared/StatusPill";
import { QRModal } from "@/components/shared/QRModal";
import { QueryState } from "@/components/shared/QueryState";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { Dialog } from "@/components/shared/Dialog";
import { displayDueStatus, downloadTextFile, formatDate, formatDaysOverdue, getDaysOverdue, isOverdue, paiseToRupeeInput, rupeesToPaise } from "@/lib/utils";
import { useLocale, type MessageKey } from "@/i18n";
import { getPayments } from "@/api/payments";
import { getProperties } from "@/api/properties";
import { buildLedgerCsv } from "@/lib/exportLedgerCsv";
import type { Due, Paise, PayIntent } from "@pg/types";
import { Link } from "@tanstack/react-router";
import { CheckCircle, Slash, Loader2, IndianRupee, QrCode, Link2 } from "lucide-react";

interface DueTableRowProps {
  due: Due;
  isSelected: boolean;
  tenantName: string;
  locale: string;
  t: (key: MessageKey, values?: Record<string, any>) => string;
  onSelect: () => void;
  onShowQR: (due: Due) => void;
  onOpenPay: (due: Due) => void;
  onOpenMatch: (due: Due) => void;
  onOpenWaive: (due: Due) => void;
  rowRef: (el: HTMLTableRowElement | null) => void;
}

export const DueTableRow = React.memo<DueTableRowProps>(function DueTableRow({
  due,
  isSelected,
  tenantName,
  locale,
  t,
  onSelect,
  onShowQR,
  onOpenPay,
  onOpenMatch,
  onOpenWaive,
  rowRef,
}) {
  const isPayable = due.status !== "paid" && due.status !== "waived";

  return (
    <tr
      ref={rowRef}
      onClick={onSelect}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect();
        }
      }}
      tabIndex={0}
      aria-selected={isSelected}
      className={`transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-inset ${
        isSelected
          ? "bg-accent-tint/60 ring-2 ring-accent ring-inset"
          : "hover:bg-accent-tint/30"
      }`}
    >
      <td className="px-6 py-4 font-medium text-ink">
        <div className="flex items-center gap-2">
          <span>{tenantName}</span>
          {isSelected && (
            <span className="inline-flex items-center t-micro font-mono font-semibold px-1.5 py-0.2 rounded bg-accent text-accent-contrast">
              Active
            </span>
          )}
        </div>
      </td>
      <td className="px-6 py-4 font-mono text-xs text-ink-muted">
        <Link to="/owner/events" className="underline decoration-hairline hover:text-accent">
          {due.due_code}
        </Link>
      </td>
      <td className="px-6 py-4 font-semibold">
        <AmountBadge amount={due.amount} />
      </td>
      <td className="px-6 py-4 text-xs text-ink-muted">
        <div>{formatDate(due.due_date, locale)}</div>
        {isOverdue(due) && (
          <div className="text-danger font-medium t-micro mt-0.5">
            {formatDaysOverdue(getDaysOverdue(due.due_date), t)}
          </div>
        )}
      </td>
      <td className="px-6 py-4">
        <StatusPill status={displayDueStatus(due)} />
      </td>
      <td className="px-6 py-4 text-right">
        <div className="flex items-center justify-end gap-2">
          {isSelected && isPayable && (
            <span className="hidden sm:inline-flex items-center t-micro font-mono text-accent bg-surface border border-accent/40 px-1.5 py-0.5 rounded shadow-xs font-semibold mr-1">
              {t("owner.dues.keyEnterToPay")}
            </span>
          )}
          {isPayable && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onShowQR(due);
              }}
              title={t("owner.dues.keyQR")}
              className="p-1.5 rounded-lg bg-surface hover:bg-accent-tint text-ink hover:text-accent transition active:scale-95 min-h-[36px] min-w-[36px] flex items-center justify-center"
            >
              <QrCode className="w-4 h-4" />
            </button>
          )}
          {isPayable && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onOpenPay(due);
              }}
              title={t("owner.dues.recordCashTitle")}
              className="p-1.5 rounded-lg bg-success-tint hover:bg-success/20 text-success transition active:scale-95 min-h-[36px] min-w-[36px] flex items-center justify-center"
            >
              <CheckCircle className="w-4 h-4" />
            </button>
          )}
          {isPayable && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onOpenMatch(due);
              }}
              title={t("owner.dues.matchTitle")}
              className="p-1.5 rounded-lg bg-surface hover:bg-surface text-ink transition active:scale-95 min-h-[36px] min-w-[36px] flex items-center justify-center"
            >
              <Link2 className="w-4 h-4" />
            </button>
          )}
          {isPayable && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onOpenWaive(due);
              }}
              title={t("owner.dues.waiveTitle")}
              className="p-1.5 rounded-lg bg-surface hover:bg-danger-tint text-ink-muted hover:text-danger transition active:scale-95 min-h-[36px] min-w-[36px] flex items-center justify-center"
            >
              <Slash className="w-4 h-4" />
            </button>
          )}
        </div>
      </td>
    </tr>
  );
});

export const DuesView: React.FC = () => {
  const { t, locale } = useLocale();
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [tenantFilter, setTenantFilter] = useState<string>("all");

  const [qrModal, setQrModal] = useState<{
    paymentUrl?: string;
    qrImageUrl?: string;
    waMe?: string;
    loading?: boolean;
  } | null>(null);

  useEffect(() => {
    return () => {
      if (qrModal?.qrImageUrl) URL.revokeObjectURL(qrModal.qrImageUrl);
    };
  }, [qrModal?.qrImageUrl]);
  const [payModalDue, setPayModalDue] = useState<Due | null>(null);
  const [waiveModalDue, setWaiveModalDue] = useState<Due | null>(null);
  const [matchDueRow, setMatchDueRow] = useState<Due | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<
    | { kind: "cash"; due: Due; amount: Paise; note?: string }
    | { kind: "waive"; due: Due }
    | { kind: "match"; due: Due; utr: string }
    | null
  >(null);
  const [matchUtr, setMatchUtr] = useState("");
  const [payAmountRupees, setPayAmountRupees] = useState("");
  const [payNotes, setPayNotes] = useState("");
  const [pageError, setPageError] = useState<string | null>(null);
  const [payError, setPayError] = useState<string | null>(null);
  const [waiveError, setWaiveError] = useState<string | null>(null);
  const [matchError, setMatchError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const { data: tenants = [], isError: tenantsError, refetch: refetchTenants } = useQuery({
    queryKey: QUERY_KEYS.tenants,
    queryFn: getTenants,
  });

  const { data: properties = [] } = useQuery({ queryKey: QUERY_KEYS.properties, queryFn: getProperties });
  const { data: payments = [] } = useQuery({ queryKey: QUERY_KEYS.payments(), queryFn: () => getPayments() });

  const {
    data: dues = [],
    isLoading,
    isError: duesError,
    error: duesQueryError,
    refetch: refetchDues,
  } = useQuery({
    queryKey: QUERY_KEYS.dues(tenantFilter !== "all" ? tenantFilter : undefined),
    queryFn: () => getDues(tenantFilter !== "all" ? tenantFilter : undefined),
    refetchInterval: 30000,
  });

  const invalidateFinancialLedgers = () => {
    queryClient.invalidateQueries({ queryKey: QUERY_KEYS.dues() });
    queryClient.invalidateQueries({ queryKey: QUERY_KEYS.payments() });
    queryClient.invalidateQueries({ queryKey: QUERY_KEYS.reconciliation() });
    queryClient.invalidateQueries({ queryKey: QUERY_KEYS.events });
  };

  const payMutation = useMutation({
    mutationFn: ({ dueId, amount, note }: { dueId: string; amount: Paise; note?: string }) =>
      markCashPaid(dueId, amount, note),
    onSuccess: () => {
      invalidateFinancialLedgers();
      setNotice(t("owner.dues.cashRecorded"));
      setPayError(null);
      setPayModalDue(null);
      setPayAmountRupees("");
      setPayNotes("");
    },
    onError: (err: Error) => {
      setNotice(null);
      setPayError(err.message || t("owner.dues.errRecordCash"));
    },
  });

  const waiveMutation = useMutation({
    mutationFn: (dueId: string) => waiveDue(dueId),
    onSuccess: () => {
      invalidateFinancialLedgers();
      setNotice(t("owner.dues.dueWaived"));
      setWaiveError(null);
      setWaiveModalDue(null);
    },
    onError: (err: Error) => {
      setNotice(null);
      setWaiveError(err.message || t("owner.dues.errWaive"));
    },
  });

  const matchMutation = useMutation({
    mutationFn: ({ dueId, amount, utr }: { dueId: string; amount: Paise; utr: string }) =>
      matchDue(dueId, amount, utr),
    onSuccess: () => {
      invalidateFinancialLedgers();
      setNotice(t("owner.dues.paymentMatched"));
      setMatchError(null);
      setMatchDueRow(null);
      setMatchUtr("");
    },
    onError: (err: Error) => {
      setNotice(null);
      setMatchError(err.message || t("owner.dues.errMatch"));
    },
  });

  const handleShowQR = useCallback(async (due: Due) => {
    setQrModal({ loading: true });
    setPageError(null);
    try {
      const pay: PayIntent = await getOwnerDuePay(due.id);
      if (!pay.payable) {
        setQrModal(null);
        setPageError("This due is already paid or waived.");
        return;
      }
      if (pay.mode === "cashfree") {
        const tokenRes = await createDueToken(due.id);
        setQrModal({
          paymentUrl: tokenRes.url,
          waMe: tokenRes.wa_me,
          loading: false,
        });
        return;
      }
      const [tokenRes, qrBlob] = await Promise.all([createDueToken(due.id), getDueQR(due.id)]);
      setQrModal({
        paymentUrl: tokenRes.url,
        waMe: tokenRes.wa_me,
        qrImageUrl: URL.createObjectURL(qrBlob),
        loading: false,
      });
    } catch (err) {
      setPageError(err instanceof Error ? err.message : "Failed to load payment QR");
      setQrModal(null);
    }
  }, []);

  const closeQrModal = useCallback(() => {
    setQrModal((prev) => {
      if (prev?.qrImageUrl) URL.revokeObjectURL(prev.qrImageUrl);
      return null;
    });
  }, []);

  const handleOpenPay = useCallback((due: Due) => {
    setPayModalDue(due);
    setPayAmountRupees(paiseToRupeeInput(due.amount));
    setPayNotes("");
    setPayError(null);
    setNotice(null);
  }, []);

  const handleOpenMatch = useCallback((due: Due) => {
    setMatchDueRow(due);
    setMatchUtr("");
    setMatchError(null);
    setNotice(null);
  }, []);

  const handleOpenWaive = useCallback((due: Due) => {
    setWaiveModalDue(due);
    setWaiveError(null);
    setNotice(null);
  }, []);

  const handlePaySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payModalDue || payMutation.isPending) return;
    setPayError(null);
    const amountNum = rupeesToPaise(payAmountRupees);
    if (amountNum !== payModalDue.amount) {
      setPayError("Cash must equal the remaining due (no partial cash).");
      return;
    }
    setPendingConfirm({
      kind: "cash",
      due: payModalDue,
      amount: amountNum,
      note: payNotes.trim() || undefined,
    });
  };

  const tenantMap = useMemo(() => new Map(tenants.map((t) => [t.id, t.name])), [tenants]);

  const [selectedRowIndex, setSelectedRowIndex] = useState<number>(0);
  const tableRowRefs = React.useRef<(HTMLTableRowElement | null)[]>([]);
  const parentRef = React.useRef<HTMLDivElement>(null);

  const filteredDues = useMemo(() => {
    return dues.filter((d) => {
      if (statusFilter === "overdue") return isOverdue(d);
      if (statusFilter !== "all" && d.status !== statusFilter) return false;
      return true;
    });
  }, [dues, statusFilter]);

  const rowVirtualizer = useVirtualizer({
    count: filteredDues.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 64,
    overscan: 5,
  });
  const virtualItems = rowVirtualizer.getVirtualItems();
  const paddingTop = virtualItems.length > 0 ? virtualItems[0]?.start || 0 : 0;
  const paddingBottom = virtualItems.length > 0
    ? rowVirtualizer.getTotalSize() - (virtualItems[virtualItems.length - 1]?.end || 0)
    : 0;

  // Clamp selected row index when filtered dues change
  React.useEffect(() => {
    if (filteredDues.length === 0) {
      setSelectedRowIndex(0);
    } else if (selectedRowIndex >= filteredDues.length) {
      setSelectedRowIndex(Math.max(0, filteredDues.length - 1));
    }
  }, [filteredDues.length, selectedRowIndex]);

  // Scroll active row into view
  React.useEffect(() => {
    if (tableRowRefs.current[selectedRowIndex]) {
      tableRowRefs.current[selectedRowIndex]?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }, [selectedRowIndex]);

  // Global keyboard shortcuts for arrow navigation & Enter verification
  React.useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      const isInput = target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT");
      
      const isModalOpen = payModalDue || waiveModalDue || matchDueRow || qrModal;
      const isMutationBusy = payMutation.isPending || waiveMutation.isPending || matchMutation.isPending;
      if (isModalOpen || isInput) {
        if (e.key === "Escape" && !isMutationBusy) {
          setPayModalDue(null);
          setWaiveModalDue(null);
          setMatchDueRow(null);
          setPayError(null);
          setWaiveError(null);
          setMatchError(null);
          if (qrModal?.qrImageUrl) URL.revokeObjectURL(qrModal.qrImageUrl);
          setQrModal(null);
        }
        return;
      }

      if (filteredDues.length === 0) return;

      if (e.key === "ArrowDown" || e.key === "j") {
        e.preventDefault();
        setSelectedRowIndex((prev) => Math.min(prev + 1, filteredDues.length - 1));
      } else if (e.key === "ArrowUp" || e.key === "k") {
        e.preventDefault();
        setSelectedRowIndex((prev) => Math.max(prev - 1, 0));
      } else if (e.key === "Enter") {
        e.preventDefault();
        const selectedDue = filteredDues[selectedRowIndex];
        if (selectedDue && selectedDue.status !== "paid" && selectedDue.status !== "waived") {
          handleOpenPay(selectedDue);
        }
      } else if (e.key === "m" || e.key === "M") {
        e.preventDefault();
        const selectedDue = filteredDues[selectedRowIndex];
        if (selectedDue && selectedDue.status !== "paid" && selectedDue.status !== "waived") {
          handleOpenMatch(selectedDue);
        }
      } else if (e.key === "q" || e.key === "Q") {
        e.preventDefault();
        const selectedDue = filteredDues[selectedRowIndex];
        if (selectedDue) {
          handleShowQR(selectedDue);
        }
      } else if (e.key === "w" || e.key === "W") {
        e.preventDefault();
        const selectedDue = filteredDues[selectedRowIndex];
        if (selectedDue && selectedDue.status !== "paid" && selectedDue.status !== "waived") {
          handleOpenWaive(selectedDue);
        }
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [filteredDues, selectedRowIndex, payModalDue, waiveModalDue, matchDueRow, qrModal, payMutation.isPending, waiveMutation.isPending, matchMutation.isPending, handleShowQR, handleOpenPay, handleOpenMatch, handleOpenWaive]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label={t("owner.dues.filterAllStatuses")}
            className="px-3.5 py-2 bg-surface border border-border-control rounded-xl text-ink text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:border-focus-ring"
          >
            <option value="all">{t("owner.dues.filterAllStatuses")}</option>
            <option value="pending">{t("owner.dues.filterPending")}</option>
            <option value="overdue">{t("owner.dues.filterOverdue")}</option>
            <option value="partial">{t("owner.dues.filterPartial")}</option>
            <option value="paid">{t("owner.dues.filterPaid")}</option>
            <option value="waived">{t("owner.dues.filterWaived")}</option>
          </select>

          <select
            value={tenantFilter}
            onChange={(e) => setTenantFilter(e.target.value)}
            aria-label={t("owner.dues.filterAllTenants")}
            className="px-3.5 py-2 bg-surface border border-border-control rounded-xl text-ink text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:border-focus-ring"
          >
            <option value="all">{t("owner.dues.filterAllTenants")}</option>
            {tenants.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() =>
              downloadTextFile(
                `pg-ledger-${new Date().toISOString().slice(0, 10)}.csv`,
                buildLedgerCsv(filteredDues, tenants, properties[0], payments)
              )
            }
            className="h-10 px-4 rounded-[10px] border border-hairline bg-surface t-body font-semibold hover:bg-surface/80 active:scale-95 transition"
          >
            {t("owner.dues.exportCsv")}
          </button>
        </div>

        <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-surface border border-hairline rounded-xl text-xs text-ink-muted">
          <span className="font-semibold text-ink">{t("owner.reports.keyboardTitle")}</span>
          <span className="inline-flex items-center gap-1">
            <kbd className="px-1.5 py-0.5 rounded border border-hairline bg-bg font-mono font-semibold text-ink">↑</kbd>
            <kbd className="px-1.5 py-0.5 rounded border border-hairline bg-bg font-mono font-semibold text-ink">↓</kbd>
            <span>{t("owner.dues.keyNavigate")}</span>
          </span>
          <span>·</span>
          <span className="inline-flex items-center gap-1">
            <kbd className="px-1.5 py-0.5 rounded border border-hairline bg-bg font-mono font-semibold text-ink">{/* lint-allow-i18n */}Enter</kbd>
            <span>{t("owner.dues.keyVerifyCash")}</span>
          </span>
          <span>·</span>
          <span className="inline-flex items-center gap-1">
            <kbd className="px-1.5 py-0.5 rounded border border-hairline bg-bg font-mono font-semibold text-ink">M</kbd>
            <span>{t("owner.dues.keyMatch")}</span>
          </span>
          <span>·</span>
          <span className="inline-flex items-center gap-1">
            <kbd className="px-1.5 py-0.5 rounded border border-hairline bg-bg font-mono font-semibold text-ink">Q</kbd>
            <span>{t("owner.dues.keyQR")}</span>
          </span>
        </div>
      </div>

      {notice && (
        <div role="status" className="flex items-center justify-between gap-3 p-3 rounded-[10px] bg-success-tint border border-success/20 text-success t-caption">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="min-h-[44px] px-3 font-semibold">
            {t("common.close")}
          </button>
        </div>
      )}

      {pageError && (
        <div role="alert" className="p-3 rounded-[10px] bg-danger-tint border border-danger/20 text-danger t-caption">
          {pageError}
        </div>
      )}

      <div className="bg-surface border border-hairline rounded-2xl overflow-hidden shadow-sm">
        <QueryState
          isLoading={isLoading}
          isError={duesError || tenantsError}
          error={(duesQueryError as Error | null) ?? null}
          isEmpty={!isLoading && !duesError && filteredDues.length === 0}
          loadingMessage={t("owner.dues.loadingDues")}
          emptyMessage={t("owner.dues.emptyDues")}
          onRetry={() => {
            refetchDues();
            refetchTenants();
          }}
        >
          <div ref={parentRef} className="overflow-x-auto max-h-[70vh] overflow-y-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-bg text-ink-muted text-xs font-semibold uppercase tracking-wider border-b border-hairline sticky top-0 z-10">
                <tr>
                  <th className="px-6 py-3.5">{t("owner.dues.thTenant")}</th>
                  <th className="px-6 py-3.5">{t("owner.dues.thDueCode")}</th>
                  <th className="px-6 py-3.5">{t("owner.dues.thAmount")}</th>
                  <th className="px-6 py-3.5">{t("owner.dues.thDueDate")}</th>
                  <th className="px-6 py-3.5">{t("owner.dues.thStatus")}</th>
                  <th className="px-6 py-3.5 text-right">{t("owner.dues.thActions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline text-ink">
                {paddingTop > 0 && (
                  <tr>
                    <td style={{ height: `${paddingTop}px` }} colSpan={6} />
                  </tr>
                )}
                {virtualItems.map((virtualRow) => {
                  const d = filteredDues[virtualRow.index];
                  if (!d) return null;
                  return (
                    <DueTableRow
                      key={d.id}
                      due={d}
                      isSelected={selectedRowIndex === virtualRow.index}
                      tenantName={tenantMap.get(d.tenant_id) || "Student / Tenant"}
                      locale={locale}
                      t={t}
                      onSelect={() => setSelectedRowIndex(virtualRow.index)}
                      onShowQR={handleShowQR}
                      onOpenPay={handleOpenPay}
                      onOpenMatch={handleOpenMatch}
                      onOpenWaive={handleOpenWaive}
                      rowRef={(el) => {
                        tableRowRefs.current[virtualRow.index] = el;
                        if (el) rowVirtualizer.measureElement(el);
                      }}
                    />
                  );
                })}
                {paddingBottom > 0 && (
                  <tr>
                    <td style={{ height: `${paddingBottom}px` }} colSpan={6} />
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </QueryState>
      </div>

      <QRModal
        isOpen={!!qrModal}
        paymentUrl={qrModal?.paymentUrl}
        qrImageUrl={qrModal?.qrImageUrl}
        waMe={qrModal?.waMe}
        isLoading={qrModal?.loading}
        onClose={closeQrModal}
      />

      <Dialog
        open={Boolean(payModalDue)}
        onClose={() => { setPayModalDue(null); setPayError(null); }}
        title={t("owner.dues.recordCashTitle")}
        size="md"
        busy={payMutation.isPending}
        closeLabel={t("common.close")}
        dismissLabel={t("common.close")}
      >
        {payError && (
          <div role="alert" className="mb-4 p-3 rounded-[10px] bg-danger-tint border border-danger/20 text-danger t-caption">
            {payError}
          </div>
        )}
        <form onSubmit={handlePaySubmit} className="space-y-4">
          <div>
            <label htmlFor="dues-cash-amount" className="block t-caption font-medium text-ink mb-1">
              {t("owner.dues.cashAmountLabel")}
            </label>
            <div className="relative">
              <IndianRupee className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" aria-hidden />
              <input
                id="dues-cash-amount"
                type="number"
                readOnly
                value={payAmountRupees}
                className="w-full min-h-[44px] pl-9 pr-3.5 py-2 bg-surface border border-border-control rounded-[10px] text-ink text-base sm:t-body"
              />
            </div>
          </div>
          <div>
            <label htmlFor="dues-cash-note" className="block t-label font-medium text-ink mb-1">{t("owner.dues.noteOptional")}</label>
            <input
              id="dues-cash-note"
              type="text"
              value={payNotes}
              onChange={(e) => setPayNotes(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 bg-surface border border-border-control rounded-[10px] text-ink text-base sm:t-body"
            />
          </div>
          <div className="flex justify-end gap-3">
            <button type="button" onClick={() => { setPayModalDue(null); setPayError(null); }} disabled={payMutation.isPending} className="min-h-[44px] px-4 py-2 text-ink-muted">
              {t("common.cancel")}
            </button>
            <button
              type="submit"
              aria-busy={payMutation.isPending}
              className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2 rounded-[10px] bg-success text-success-contrast font-semibold t-body aria-busy:cursor-progress"
            >
              {payMutation.isPending && <Loader2 className="w-4 h-4 animate-spin" aria-hidden />}
              {payMutation.isPending ? t("owner.dues.recordingCash") : t("owner.dues.confirmPayment")}
            </button>
          </div>
        </form>
      </Dialog>

      <Dialog
        open={Boolean(waiveModalDue)}
        onClose={() => { setWaiveModalDue(null); setWaiveError(null); }}
        title={t("owner.dues.waiveTitle")}
        size="md"
        busy={waiveMutation.isPending}
        closeLabel={t("common.close")}
        dismissLabel={t("common.close")}
      >
        {waiveModalDue && (
          <>
            <div className="t-caption text-ink-muted mb-4 flex items-center gap-1.5 flex-wrap">
              <span>{t("owner.dues.waiveTitle")}</span>
              <AmountBadge amount={waiveModalDue.amount} />
              <span>{tenantMap.get(waiveModalDue.tenant_id)}?</span>
            </div>
            {waiveError && (
              <div role="alert" className="mb-4 p-3 rounded-[10px] bg-danger-tint border border-danger/20 text-danger t-caption">
                {waiveError}
              </div>
            )}
            <div className="flex justify-end gap-3">
              <button type="button" onClick={() => { setWaiveModalDue(null); setWaiveError(null); }} disabled={waiveMutation.isPending} className="min-h-[44px] px-4 py-2 text-ink-muted">
                {t("common.cancel")}
              </button>
              <button
                type="button"
                onClick={() => { if (!waiveMutation.isPending) setPendingConfirm({ kind: "waive", due: waiveModalDue }); }}
                aria-busy={waiveMutation.isPending}
                className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2 rounded-[10px] bg-danger text-danger-contrast font-semibold t-body aria-busy:cursor-progress"
              >
                {waiveMutation.isPending && <Loader2 className="w-4 h-4 animate-spin" aria-hidden />}
                {waiveMutation.isPending ? t("owner.dues.waiving") : t("owner.dues.waiveTitle")}
              </button>
            </div>
          </>
        )}
      </Dialog>

      <Dialog
        open={Boolean(matchDueRow)}
        onClose={() => { setMatchDueRow(null); setMatchError(null); }}
        title={t("owner.dues.matchTitle")}
        size="md"
        busy={matchMutation.isPending}
        closeLabel={t("common.close")}
        dismissLabel={t("common.close")}
      >
        {matchDueRow && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (matchMutation.isPending) return;
              if (!matchUtr.trim()) {
                setMatchError(t("owner.dues.utrRequired"));
                return;
              }
              setPendingConfirm({
                kind: "match",
                due: matchDueRow,
                utr: matchUtr.trim(),
              });
            }}
            className="space-y-3"
          >
            {matchError && <p role="alert" className="t-caption text-danger">{matchError}</p>}
            <p className="t-caption text-ink-muted">{t("owner.dues.thAmount")}: <span className="t-amount">₹{paiseToRupeeInput(matchDueRow.amount)}</span></p>
            <div className="space-y-1">
              <label htmlFor="match-utr-input" className="block t-caption font-medium text-ink-muted">
                {t("owner.dues.upiTxnPlaceholder")}
              </label>
              <input
                id="match-utr-input"
                value={matchUtr}
                onChange={(e) => setMatchUtr(e.target.value)}
                placeholder={t("owner.dues.upiTxnPlaceholder")}
                aria-label={t("owner.dues.upiTxnPlaceholder")}
                className="w-full min-h-[44px] px-3 py-2 bg-surface border border-border-control rounded-[10px] text-base sm:t-body text-ink"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => { setMatchDueRow(null); setMatchError(null); }} disabled={matchMutation.isPending} className="min-h-[44px] px-3 py-2 text-ink-muted">
                {t("common.cancel")}
              </button>
              <button
                type="submit"
                aria-busy={matchMutation.isPending}
                className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-[10px] bg-accent text-accent-contrast font-semibold t-body aria-busy:cursor-progress"
              >
                {matchMutation.isPending && <Loader2 className="w-4 h-4 animate-spin" aria-hidden />}
                {matchMutation.isPending ? t("owner.dues.matching") : t("owner.dues.keyMatch")}
              </button>
            </div>
          </form>
        )}
      </Dialog>
      <ConfirmDialog
        open={pendingConfirm !== null}
        title={
          pendingConfirm?.kind === "cash"
            ? t("owner.dues.recordCashTitle")
            : pendingConfirm?.kind === "waive"
              ? t("owner.dues.waiveTitle")
              : t("owner.dues.matchTitle")
        }
        description={
          pendingConfirm?.kind === "cash"
            ? t("owner.dues.recordCashConfirm", {
                tenant: tenantMap.get(pendingConfirm.due.tenant_id) ?? "",
                amount: paiseToRupeeInput(pendingConfirm.amount),
              })
            : pendingConfirm?.kind === "waive"
              ? `${t("owner.dues.waiveConfirm")} (${tenantMap.get(pendingConfirm.due.tenant_id) ?? ""} · ₹${paiseToRupeeInput(pendingConfirm.due.amount)})`
              : pendingConfirm?.kind === "match"
                ? `${t("owner.dues.matchConfirm")} (${tenantMap.get(pendingConfirm.due.tenant_id) ?? ""} · ₹${paiseToRupeeInput(pendingConfirm.due.amount)} · UTR: ${pendingConfirm.utr})`
                : ""
        }
        confirmLabel={
          pendingConfirm?.kind === "cash"
            ? t("owner.dues.confirmPayment")
            : pendingConfirm?.kind === "waive"
              ? t("owner.dues.waiveTitle")
              : t("owner.dues.matchTitle")
        }
        cancelLabel={t("common.cancel")}
        danger={pendingConfirm?.kind === "waive"}
        busy={payMutation.isPending || waiveMutation.isPending || matchMutation.isPending}
        onCancel={() => setPendingConfirm(null)}
        onConfirm={() => {
          if (!pendingConfirm) return;
          const target = pendingConfirm;
          setPendingConfirm(null);
          if (target.kind === "cash") {
            payMutation.mutate({ dueId: target.due.id, amount: target.amount, note: target.note });
          } else if (target.kind === "waive") {
            waiveMutation.mutate(target.due.id);
          } else {
            matchMutation.mutate({ dueId: target.due.id, amount: target.due.amount, utr: target.utr });
          }
        }}
      />
    </div>
  );
};

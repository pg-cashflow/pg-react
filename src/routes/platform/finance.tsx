import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Loader2, RefreshCw, XCircle } from "lucide-react";
import type {
  PlatformRefundDeadLetterItem,
  PlatformRefundDeadLetterDetail,
  PlatformRefundRecoveryAuditEntry,
  PlatformPayoutReconciliationCase,
  PlatformPayoutBatch,
  PlatformPayoutBatchApprovalCase,
} from "@pg/types";
import {
  listPlatformRefundDeadLetters,
  getPlatformRefundDeadLetter,
  reconcilePlatformRefundDeadLetter,
  requeuePlatformRefundDeadLetter,
  listPlatformPayoutReconciliationCases,
  listPlatformPayoutReconciliationCaseEvents,
  approvePlatformPayoutReconciliationCase,
  rejectPlatformPayoutReconciliationCase,
  createPayoutReconciliationCase,
  listPlatformPayoutBatches,
  createPlatformPayoutBatchApprovalCase,
  listPlatformPayoutBatchApprovalCases,
  approvePlatformPayoutBatchApprovalCase,
  rejectPlatformPayoutBatchApprovalCase,
} from "@/api/platformFinance";
import { listPlatformPayoutExceptions } from "@/api/payouts";
import { QUERY_KEYS } from "@/lib/queryKeys";
import { formatDate, formatDateTime, formatPaise } from "@/lib/utils";
import { formatApiError, useLocale } from "@/i18n";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";

// ─── Shared helpers ──────────────────────────────────────────────────────────

function StatusBadge({ status }: { status: string }) {
  const colour =
    status === "dead_letter" || status === "rejected" || status === "failed"
      ? "bg-danger/10 text-danger"
      : status === "pending" || status === "in_flight" || status === "needs_review"
      ? "bg-warning/10 text-warning"
      : status === "succeeded" || status === "approved" || status === "settled"
      ? "bg-success/10 text-success"
      : "bg-bg text-ink-muted";
  return (
    <span className={`inline-block rounded px-2 py-0.5 text-xs font-mono ${colour}`}>
      {status}
    </span>
  );
}

function SectionHeading({ children }: { children: React.ReactNode }) {
  return <h1 className="t-h1 text-ink mb-4">{children}</h1>;
}

function ErrorBanner({ message }: { message: string }) {
  return (
    <div className="rounded-xl border border-danger/20 bg-danger/10 p-3 text-sm text-danger flex gap-2 items-start">
      <XCircle className="mt-0.5 shrink-0" size={16} />
      <span>{message}</span>
    </div>
  );
}

function InconclusiveBanner() {
  const { t } = useLocale();
  return (
    <div className="rounded-xl border border-warning/30 bg-warning/10 p-3 text-sm text-warning flex gap-2 items-start">
      <AlertTriangle className="mt-0.5 shrink-0" size={16} />
      <span>{t("platform.refund.inconclusiveWarning")}</span>
    </div>
  );
}

function SuccessBanner({ message }: { message: string }) {
  return (
    <div className="rounded-xl border border-success/20 bg-success/10 p-3 text-sm text-success flex gap-2 items-start">
      <CheckCircle2 className="mt-0.5 shrink-0" size={16} />
      <span>{message}</span>
    </div>
  );
}

// ─── Audit history ───────────────────────────────────────────────────────────

function AuditHistoryList({ entries }: { entries: PlatformRefundRecoveryAuditEntry[] }) {
  const { t, locale } = useLocale();
  if (entries.length === 0)
    return <p className="text-sm text-ink-muted">{t("platform.refund.noAuditHistory")}</p>;
  return (
    <ol className="space-y-2">
      {entries.map((e) => (
        <li key={e.id} className="rounded-xl border border-hairline bg-surface p-3 text-sm">
          <div className="flex justify-between gap-2 flex-wrap">
            <span className="font-mono font-semibold text-ink">{e.action}</span>
            <span className="text-ink-muted text-xs">{formatDateTime(e.created_at, locale)}</span>
          </div>
          <div className="mt-1 text-ink-muted">
            {e.previous_command_status} → {e.new_command_status} · outcome:{" "}
            <span className="font-semibold text-ink">{e.outcome}</span>
          </div>
          {e.reason && <div className="mt-1 text-ink-muted italic">{e.reason}</div>}
          {e.provider_status && (
            <div className="mt-1">
              {t("platform.refund.commandStatus")}: <StatusBadge status={e.provider_status} />
            </div>
          )}
        </li>
      ))}
    </ol>
  );
}

// ─── Dead-letter detail panel ────────────────────────────────────────────────

interface DeadLetterDetailPanelProps {
  commandId: number;
  onDone: () => void;
}

function DeadLetterDetailPanel({ commandId, onDone }: DeadLetterDetailPanelProps) {
  const { t } = useLocale();
  const queryClient = useQueryClient();
  const [reconcileReason, setReconcileReason] = useState("");
  const [requeueReason, setRequeueReason] = useState("");
  const [requeueConfirmed, setRequeueConfirmed] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [inconclusive, setInconclusive] = useState(false);

  const detailQuery = useQuery<PlatformRefundDeadLetterDetail>({
    queryKey: QUERY_KEYS.platformRefundDeadLetter(commandId),
    queryFn: () => getPlatformRefundDeadLetter(commandId),
  });

  const item = detailQuery.data?.item;
  const auditHistory = detailQuery.data?.audit_history ?? [];

  const reconcileMut = useMutation({
    mutationFn: () =>
      reconcilePlatformRefundDeadLetter(commandId, {
        reason: reconcileReason,
        expected_fence_token: item?.fence_token,
      }),
    onSuccess: (res) => {
      setActionError(null);
      setInconclusive(res.inconclusive);
      if (res.inconclusive) {
        setActionSuccess(null);
      } else {
        setActionSuccess(t("platform.refund.reconcileSuccess"));
      }
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.platformRefundDeadLetter(commandId) });
      queryClient.invalidateQueries({ queryKey: ["platform", "refunds", "dead-letters"] });
    },
    onError: (err) => setActionError(formatApiError(err, t)),
  });

  const requeueMut = useMutation({
    mutationFn: () =>
      requeuePlatformRefundDeadLetter(commandId, {
        reason: requeueReason,
        confirm: requeueConfirmed,
        expected_fence_token: item?.fence_token,
      }),
    onSuccess: (res) => {
      setActionError(null);
      setInconclusive(res.inconclusive);
      if (res.inconclusive) {
        setActionSuccess(null);
      } else {
        setActionSuccess(t("platform.refund.requeueSuccess"));
      }
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.platformRefundDeadLetter(commandId) });
      queryClient.invalidateQueries({ queryKey: ["platform", "refunds", "dead-letters"] });
    },
    onError: (err) => setActionError(formatApiError(err, t)),
  });

  if (detailQuery.isLoading)
    return (
      <div className="flex justify-center py-8">
        <Loader2 className="animate-spin text-ink-muted" />
      </div>
    );
  if (detailQuery.isError)
    return <ErrorBanner message={formatApiError(detailQuery.error, t)} />;
  if (!item) return null;

  const actionsDisabled =
    item.command_status !== "dead_letter" ||
    reconcileMut.isPending ||
    requeueMut.isPending;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-ink">
          {t("platform.refund.commandStatus")}: <StatusBadge status={item.command_status} />
        </h3>
        <button
          type="button"
          onClick={onDone}
          className="text-sm text-ink-muted hover:text-ink underline"
        >
          ← {t("platform.finance.back")}
        </button>
      </div>

      {/* Core fields */}
      <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm bg-surface border border-hairline rounded-xl p-4">
        <dt className="text-ink-muted">{t("platform.refund.commandId")}</dt>
        <dd className="font-mono text-ink">{item.command_id}</dd>
        <dt className="text-ink-muted">{t("platform.refund.refundId")}</dt>
        <dd className="font-mono text-xs text-ink break-all">{item.refund_id}</dd>
        <dt className="text-ink-muted">{t("platform.refund.paymentId")}</dt>
        <dd className="font-mono text-xs text-ink break-all">{item.payment_id}</dd>
        <dt className="text-ink-muted">{t("platform.refund.amount")}</dt>
        <dd className="text-ink">{formatPaise(item.amount_paise)}</dd>
        <dt className="text-ink-muted">{t("platform.refund.refundStatus")}</dt>
        <dd>
          <StatusBadge status={item.refund_status} />
        </dd>
        <dt className="text-ink-muted">{t("platform.refund.fenceToken")}</dt>
        <dd className="font-mono text-ink">{item.fence_token}</dd>
        <dt className="text-ink-muted">{t("platform.refund.attempts")}</dt>
        <dd className="text-ink">
          {item.attempt_count} / {item.max_attempts}
        </dd>
        <dt className="text-ink-muted">{t("platform.refund.requeueCount")}</dt>
        <dd className="text-ink">{item.requeue_count}</dd>
        {item.last_error && (
          <>
            <dt className="text-ink-muted col-span-2">{t("platform.refund.lastError")}</dt>
            <dd className="col-span-2 rounded bg-danger/10 p-2 font-mono text-xs text-danger break-all">
              {item.last_error}
            </dd>
          </>
        )}
        {item.last_provider_status && (
          <>
            <dt className="text-ink-muted">{t("platform.refund.lastProviderStatus")}</dt>
            <dd>
              <StatusBadge status={item.last_provider_status} />
            </dd>
          </>
        )}
        <dt className="text-ink-muted">{t("platform.refund.idempotencyKey")}</dt>
        <dd className="font-mono text-xs text-ink break-all">{item.x_idempotency_key}</dd>
      </dl>

      {/* Banners */}
      {inconclusive && <InconclusiveBanner />}
      {actionSuccess && <SuccessBanner message={actionSuccess} />}
      {actionError && <ErrorBanner message={actionError} />}

      {/* Reconcile action */}
      {item.command_status === "dead_letter" && (
        <div className="rounded-xl border border-hairline bg-surface p-4 space-y-3">
          <h4 className="font-semibold text-sm text-ink">{t("platform.refund.reconcileAction")}</h4>
          <p className="text-xs text-ink-muted">{t("platform.refund.reconcileDesc")}</p>
          <textarea
            className="w-full rounded-lg border border-hairline bg-bg text-ink p-2 text-sm resize-none"
            rows={3}
            placeholder={t("platform.refund.reasonPlaceholder")}
            value={reconcileReason}
            onChange={(e) => setReconcileReason(e.target.value)}
            disabled={actionsDisabled}
            aria-label={t("platform.refund.reason")}
          />
          <button
            type="button"
            className="rounded-lg bg-ink px-4 py-1.5 text-sm text-surface hover:opacity-90 disabled:opacity-50 flex items-center gap-2"
            disabled={actionsDisabled || reconcileReason.trim().length < 3}
            onClick={() => {
              setActionError(null);
              setActionSuccess(null);
              setInconclusive(false);
              reconcileMut.mutate();
            }}
          >
            {reconcileMut.isPending && <Loader2 size={14} className="animate-spin" />}
            {t("platform.refund.reconcileAction")}
          </button>
        </div>
      )}

      {/* Requeue action */}
      {item.command_status === "dead_letter" && (
        <div className="rounded-xl border border-warning/30 p-4 space-y-3 bg-warning/10">
          <h4 className="font-semibold text-sm text-warning">{t("platform.refund.requeueAction")}</h4>
          <p className="text-xs text-ink-muted">{t("platform.refund.requeueDesc")}</p>
          <textarea
            className="w-full rounded-lg border border-hairline bg-surface text-ink p-2 text-sm resize-none"
            rows={3}
            placeholder={t("platform.refund.reasonPlaceholder")}
            value={requeueReason}
            onChange={(e) => setRequeueReason(e.target.value)}
            disabled={actionsDisabled}
            aria-label={t("platform.refund.reason")}
          />
          <label className="flex items-center gap-2 text-sm text-ink cursor-pointer">
            <input
              type="checkbox"
              checked={requeueConfirmed}
              onChange={(e) => setRequeueConfirmed(e.target.checked)}
              disabled={actionsDisabled}
              aria-label={t("platform.refund.confirmRequeue")}
            />
            {t("platform.refund.confirmRequeue")}
          </label>
          <button
            type="button"
            className="rounded-lg bg-warning px-4 py-1.5 text-sm text-surface hover:opacity-90 disabled:opacity-50 flex items-center gap-2"
            disabled={actionsDisabled || requeueReason.trim().length < 3 || !requeueConfirmed}
            onClick={() => {
              setActionError(null);
              setActionSuccess(null);
              setInconclusive(false);
              requeueMut.mutate();
            }}
          >
            {requeueMut.isPending && <Loader2 size={14} className="animate-spin" />}
            {t("platform.refund.requeueAction")}
          </button>
        </div>
      )}

      {/* Audit history */}
      <div>
        <h4 className="font-semibold text-sm text-ink mb-2">{t("platform.refund.auditHistory")}</h4>
        <AuditHistoryList entries={auditHistory} />
      </div>
    </div>
  );
}

// ─── Dead-letter queue tab ───────────────────────────────────────────────────

function RefundDeadLettersTab() {
  const { t, locale } = useLocale();
  const [statusFilter, setStatusFilter] = useState("dead_letter");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [offset, setOffset] = useState(0);
  const PAGE_SIZE = 50;

  const listQuery = useQuery({
    queryKey: QUERY_KEYS.platformRefundDeadLetters(statusFilter, offset),
    queryFn: () => listPlatformRefundDeadLetters({ status: statusFilter, limit: PAGE_SIZE, offset }),
  });

  const items = listQuery.data?.items ?? [];
  const total = listQuery.data?.total ?? 0;
  const hasMore = offset + items.length < total;
  const hasPrev = offset > 0;

  if (selectedId !== null) {
    return (
      <DeadLetterDetailPanel
        commandId={selectedId}
        onDone={() => setSelectedId(null)}
      />
    );
  }

  return (
    <div className="space-y-4">
      {/* Filter */}
      <div className="flex gap-2 flex-wrap">
        {["dead_letter", "pending", "processing", "completed", "failed", "all"].map((s) => (
          <button
            key={s}
            type="button"
            className={`rounded-lg px-3 py-1 text-sm border ${
              statusFilter === s
                ? "bg-ink text-surface border-ink"
                : "bg-surface text-ink-muted border-hairline hover:text-ink"
            }`}
            onClick={() => { setStatusFilter(s); setOffset(0); }}
          >
            {s}
          </button>
        ))}
        <button
          type="button"
          className="ml-auto text-ink-muted hover:text-ink"
          onClick={() => listQuery.refetch()}
          aria-label={t("platform.finance.refresh")}
        >
          <RefreshCw size={16} className={listQuery.isFetching ? "animate-spin" : ""} />
        </button>
      </div>

      {/* Loading / error */}
      {listQuery.isLoading && (
        <div className="flex justify-center py-8">
          <Loader2 className="animate-spin text-ink-muted" />
        </div>
      )}
      {listQuery.isError && <ErrorBanner message={formatApiError(listQuery.error, t)} />}

      {/* Table */}
      {!listQuery.isLoading && items.length === 0 && (
        <p className="text-sm text-ink-muted py-8 text-center">{t("platform.refund.empty")}</p>
      )}
      {items.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-hairline bg-surface">
          <table className="w-full text-sm">
            <thead className="bg-bg text-left">
              <tr>
                <th className="px-3 py-2 font-medium text-ink-muted">{t("platform.refund.commandId")}</th>
                <th className="px-3 py-2 font-medium text-ink-muted">{t("platform.refund.refundId")}</th>
                <th className="px-3 py-2 font-medium text-ink-muted">{t("platform.refund.amount")}</th>
                <th className="px-3 py-2 font-medium text-ink-muted">{t("platform.refund.commandStatus")}</th>
                <th className="px-3 py-2 font-medium text-ink-muted">{t("platform.refund.attempts")}</th>
                <th className="px-3 py-2 font-medium text-ink-muted">{t("platform.refund.deadLetteredAt")}</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline">
              {items.map((item: PlatformRefundDeadLetterItem) => (
                <tr key={item.command_id} className="hover:bg-bg">
                  <td className="px-3 py-2 font-mono text-ink">{item.command_id}</td>
                  <td className="px-3 py-2 font-mono text-xs text-ink max-w-[180px] truncate">
                    {item.refund_id}
                  </td>
                  <td className="px-3 py-2 text-ink">{formatPaise(item.amount_paise)}</td>
                  <td className="px-3 py-2">
                    <StatusBadge status={item.command_status} />
                  </td>
                  <td className="px-3 py-2 text-center text-ink">
                    {item.attempt_count}/{item.max_attempts}
                  </td>
                  <td className="px-3 py-2 text-xs text-ink-muted">
                    {item.dead_lettered_at
                      ? formatDate(item.dead_lettered_at, locale)
                      : "—"}
                  </td>
                  <td className="px-3 py-2">
                    <button
                      type="button"
                      className="text-accent hover:underline text-xs font-medium"
                      onClick={() => setSelectedId(item.command_id)}
                    >
                      {t("platform.refund.inspectAction")}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination */}
      {total > PAGE_SIZE && (
        <div className="flex items-center justify-between text-sm text-ink-muted">
          <span>
            {t("platform.finance.showingOf")
              .replace("{from}", String(offset + 1))
              .replace("{to}", String(offset + items.length))
              .replace("{total}", String(total))}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              className="rounded-lg border border-hairline px-3 py-1 text-xs disabled:opacity-40"
              disabled={!hasPrev}
              onClick={() => setOffset((o) => Math.max(0, o - PAGE_SIZE))}
            >
              {t("platform.finance.prev")}
            </button>
            <button
              type="button"
              className="rounded-lg border border-hairline px-3 py-1 text-xs disabled:opacity-40"
              disabled={!hasMore}
              onClick={() => setOffset((o) => o + PAGE_SIZE)}
            >
              {t("platform.finance.next")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Payout exceptions tab ───────────────────────────────────────────────────

function PayoutExceptionsTab() {
  const { t } = useLocale();
  const queryClient = useQueryClient();
  const [proposingForId, setProposingForId] = useState<string | null>(null);
  const [proposalStatus, setProposalStatus] = useState("settled");
  const [proposalUtr, setProposalUtr] = useState("");
  const [proposalFailureReason, setProposalFailureReason] = useState("");
  const [proposalNotes, setProposalNotes] = useState("");
  const [proposalEvidenceRef, setProposalEvidenceRef] = useState("");
  const [proposalEvidenceHash, setProposalEvidenceHash] = useState("");
  const [proposalError, setProposalError] = useState<string | null>(null);
  const [proposalSuccess, setProposalSuccess] = useState<string | null>(null);

  const exceptionsQuery = useQuery({
    queryKey: QUERY_KEYS.platformPayoutExceptions(50, 0),
    queryFn: () => listPlatformPayoutExceptions(50, 0),
  });

  const createCaseMut = useMutation({
    mutationFn: (itemId: string) =>
      createPayoutReconciliationCase(itemId, {
        proposed_status: proposalStatus,
        utr: proposalStatus === "settled" ? proposalUtr || undefined : undefined,
        failure_reason:
          proposalStatus === "failed" || proposalStatus === "rejected"
            ? proposalFailureReason || undefined
            : undefined,
        notes: proposalNotes,
        evidence_ref: proposalEvidenceRef,
        evidence_hash: proposalEvidenceHash,
      }),
    onSuccess: () => {
      setProposalError(null);
      setProposalSuccess(t("platform.payout.proposalSuccess"));
      setProposingForId(null);
      setProposalNotes("");
      setProposalEvidenceRef("");
      setProposalEvidenceHash("");
      setProposalUtr("");
      setProposalFailureReason("");
      queryClient.invalidateQueries({ queryKey: ["platform", "payouts", "exceptions"] });
      queryClient.invalidateQueries({ queryKey: ["platform", "payouts", "reconcile-cases"] });
    },
    onError: (err) => setProposalError(formatApiError(err, t)),
  });

  if (exceptionsQuery.isLoading)
    return (
      <div className="flex justify-center py-8">
        <Loader2 className="animate-spin text-ink-muted" />
      </div>
    );
  if (exceptionsQuery.isError)
    return <ErrorBanner message={formatApiError(exceptionsQuery.error, t)} />;

  const items = exceptionsQuery.data ?? [];

  if (items.length === 0)
    return (
      <p className="text-sm text-ink-muted py-8 text-center">{t("platform.payout.exceptionsEmpty")}</p>
    );

  return (
    <div className="space-y-4">
      {proposalSuccess && <SuccessBanner message={proposalSuccess} />}
      {proposalError && <ErrorBanner message={proposalError} />}

      <div className="overflow-x-auto rounded-xl border border-hairline bg-surface">
        <table className="w-full text-sm">
          <thead className="bg-bg text-left">
            <tr>
              <th className="px-3 py-2 font-medium text-ink-muted">{t("platform.payout.itemId")}</th>
              <th className="px-3 py-2 font-medium text-ink-muted">{t("platform.payout.payee")}</th>
              <th className="px-3 py-2 font-medium text-ink-muted">{t("platform.payout.amount")}</th>
              <th className="px-3 py-2 font-medium text-ink-muted">{t("platform.payout.status")}</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-hairline">
            {items.map((item: { id: string; payee_name?: string; amount_paise?: number; status?: string }) => (
              <React.Fragment key={item.id}>
                <tr className="hover:bg-bg">
                  <td className="px-3 py-2 font-mono text-xs text-ink">{item.id}</td>
                  <td className="px-3 py-2 text-ink">{item.payee_name ?? "—"}</td>
                  <td className="px-3 py-2 text-ink">{item.amount_paise != null ? formatPaise(item.amount_paise) : "—"}</td>
                  <td className="px-3 py-2">
                    {item.status ? <StatusBadge status={item.status} /> : "—"}
                  </td>
                  <td className="px-3 py-2">
                    <button
                      type="button"
                      className="text-accent hover:underline text-xs font-medium"
                      onClick={() => {
                        setProposingForId(proposingForId === item.id ? null : item.id);
                        setProposalError(null);
                        setProposalSuccess(null);
                      }}
                    >
                      {proposingForId === item.id
                        ? t("platform.finance.close")
                        : t("platform.payout.createProposal")}
                    </button>
                  </td>
                </tr>

                {/* Inline maker proposal form */}
                {proposingForId === item.id && (
                  <tr>
                    <td colSpan={5} className="px-4 py-4 bg-bg">
                      <div className="space-y-3 max-w-lg">
                        <h4 className="font-semibold text-sm text-ink">{t("platform.payout.createProposal")}</h4>

                        <div className="space-y-1">
                          <label htmlFor="recon-proposal-status" className="text-xs font-medium text-ink-muted">{t("platform.payout.proposedStatus")}</label>
                          <select
                            id="recon-proposal-status"
                            className="w-full rounded-lg border border-hairline bg-surface text-ink p-2 text-sm"
                            value={proposalStatus}
                            onChange={(e) => setProposalStatus(e.target.value)}
                          >
                            {["settled", "failed", "reversed", "rejected"].map((st) => (
                              <option key={st} value={st}>{st}</option>
                            ))}
                          </select>
                        </div>

                        {proposalStatus === "settled" && (
                          <div className="space-y-1">
                            <label htmlFor="recon-proposal-utr" className="text-xs font-medium text-ink-muted">{t("platform.payout.utr")}</label>
                            <input
                              id="recon-proposal-utr"
                              type="text"
                              className="w-full rounded-lg border border-hairline bg-surface text-ink p-2 text-sm"
                              value={proposalUtr}
                              onChange={(e) => setProposalUtr(e.target.value)}
                              placeholder="UTR12345..."
                            />
                          </div>
                        )}

                        {(proposalStatus === "failed" || proposalStatus === "rejected") && (
                          <div className="space-y-1">
                            <label htmlFor="recon-proposal-failure-reason" className="text-xs font-medium text-ink-muted">{t("platform.payout.failureReason")}</label>
                            <input
                              id="recon-proposal-failure-reason"
                              type="text"
                              className="w-full rounded-lg border border-hairline bg-surface text-ink p-2 text-sm"
                              value={proposalFailureReason}
                              onChange={(e) => setProposalFailureReason(e.target.value)}
                              placeholder={t("platform.payout.failureReason")}
                            />
                          </div>
                        )}

                        <div className="space-y-1">
                          <label htmlFor="recon-proposal-notes" className="text-xs font-medium text-ink-muted">{t("platform.recon.notes")} *</label>
                          <textarea
                            id="recon-proposal-notes"
                            className="w-full rounded-lg border border-hairline bg-surface text-ink p-2 text-sm resize-none"
                            rows={2}
                            value={proposalNotes}
                            onChange={(e) => setProposalNotes(e.target.value)}
                            placeholder={t("platform.refund.reasonPlaceholder")}
                          />
                        </div>

                        <div className="space-y-1">
                          <label htmlFor="recon-proposal-evidence-ref" className="text-xs font-medium text-ink-muted">{t("platform.payout.evidenceRef")} *</label>
                          <input
                            id="recon-proposal-evidence-ref"
                            type="text"
                            className="w-full rounded-lg border border-hairline bg-surface text-ink p-2 text-sm"
                            value={proposalEvidenceRef}
                            onChange={(e) => setProposalEvidenceRef(e.target.value)}
                            placeholder="s3://bucket/path/to/evidence.pdf"
                          />
                        </div>

                        <div className="space-y-1">
                          <label htmlFor="recon-proposal-evidence-hash" className="text-xs font-medium text-ink-muted">{t("platform.payout.evidenceHash")} *</label>
                          <input
                            id="recon-proposal-evidence-hash"
                            type="text"
                            className="w-full rounded-lg border border-hairline bg-surface text-ink p-2 text-sm"
                            value={proposalEvidenceHash}
                            onChange={(e) => setProposalEvidenceHash(e.target.value)}
                            placeholder="sha256:abc123..."
                          />
                        </div>

                        <div className="flex gap-2">
                          <button
                            type="button"
                            className="rounded-lg bg-accent px-4 py-1.5 text-sm text-surface hover:opacity-90 disabled:opacity-50 flex items-center gap-2"
                            disabled={
                              createCaseMut.isPending ||
                              proposalNotes.trim().length < 3 ||
                              proposalEvidenceRef.trim().length < 3 ||
                              proposalEvidenceHash.trim().length < 3
                            }
                            onClick={() => {
                              setProposalError(null);
                              setProposalSuccess(null);
                              createCaseMut.mutate(item.id);
                            }}
                          >
                            {createCaseMut.isPending && <Loader2 size={14} className="animate-spin" />}
                            {t("platform.payout.submitProposal")}
                          </button>
                          <button
                            type="button"
                            className="rounded-lg border border-hairline px-4 py-1.5 text-sm text-ink-muted hover:text-ink"
                            onClick={() => { setProposingForId(null); setProposalError(null); }}
                          >
                            {t("platform.finance.close")}
                          </button>
                        </div>
                      </div>
                    </td>
                  </tr>
                )}
              </React.Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ─── Reconciliation cases tab ────────────────────────────────────────────────

function ReconciliationCasesTab() {
  const { t, locale } = useLocale();
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "approved" | "rejected">("pending");
  const [selectedCase, setSelectedCase] = useState<PlatformPayoutReconciliationCase | null>(null);
  const [approveNotes, setApproveNotes] = useState("");
  const [rejectReason, setRejectReason] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [pendingDecision, setPendingDecision] = useState<{ kind: "approve" | "reject"; caseId: string } | null>(null);

  const casesQuery = useQuery({
    queryKey: QUERY_KEYS.platformPayoutReconciliationCases(statusFilter),
    queryFn: () => listPlatformPayoutReconciliationCases(statusFilter, 50, 0),
  });

  const eventsQuery = useQuery({
    queryKey: QUERY_KEYS.platformPayoutReconciliationCaseEvents(selectedCase?.id ?? ""),
    queryFn: () => listPlatformPayoutReconciliationCaseEvents(selectedCase!.id),
    enabled: !!selectedCase,
  });

  const cases = casesQuery.data?.cases ?? [];
  const caseEvents = eventsQuery.data?.events ?? [];

  const approveMut = useMutation({
    mutationFn: (caseId: string) =>
      approvePlatformPayoutReconciliationCase(caseId, approveNotes || undefined),
    onSuccess: () => {
      setActionError(null);
      setActionSuccess(t("platform.recon.approveSuccess"));
      setSelectedCase(null);
      queryClient.invalidateQueries({ queryKey: ["platform", "payouts", "reconcile-cases"] });
    },
    onError: (err) => setActionError(formatApiError(err, t)),
  });

  const rejectMut = useMutation({
    mutationFn: (caseId: string) =>
      rejectPlatformPayoutReconciliationCase(caseId, rejectReason),
    onSuccess: () => {
      setActionError(null);
      setActionSuccess(t("platform.recon.rejectSuccess"));
      setSelectedCase(null);
      queryClient.invalidateQueries({ queryKey: ["platform", "payouts", "reconcile-cases"] });
    },
    onError: (err) => setActionError(formatApiError(err, t)),
  });

  if (casesQuery.isLoading)
    return (
      <div className="flex justify-center py-8">
        <Loader2 className="animate-spin text-ink-muted" />
      </div>
    );
  if (casesQuery.isError)
    return <ErrorBanner message={formatApiError(casesQuery.error, t)} />;

  return (
    <div className="space-y-4">
      {/* Filter */}
      <div className="flex gap-2 flex-wrap">
        {(["pending", "approved", "rejected", "all"] as const).map((s) => (
          <button
            key={s}
            type="button"
            className={`rounded-lg px-3 py-1 text-sm border ${
              statusFilter === s
                ? "bg-ink text-surface border-ink"
                : "bg-surface text-ink-muted border-hairline hover:text-ink"
            }`}
            onClick={() => setStatusFilter(s)}
          >
            {s}
          </button>
        ))}
      </div>

      {/* Banners */}
      {actionSuccess && <SuccessBanner message={actionSuccess} />}
      {actionError && <ErrorBanner message={actionError} />}

      {cases.length === 0 && (
        <p className="text-sm text-ink-muted py-8 text-center">{t("platform.recon.empty")}</p>
      )}

      {/* Detail dialog */}
      {selectedCase && (
        <div className="rounded-xl border border-hairline p-4 space-y-4 bg-surface">
          <div className="flex justify-between">
            <h4 className="font-semibold text-sm text-ink">{t("platform.recon.caseDetail")}</h4>
            <button
              type="button"
              className="text-sm text-ink-muted hover:text-ink underline"
              onClick={() => {
                setSelectedCase(null);
                setApproveNotes("");
                setRejectReason("");
                setActionError(null);
                setActionSuccess(null);
              }}
            >
              {t("platform.finance.close")}
            </button>
          </div>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-sm">
            <dt className="text-ink-muted">ID</dt>
            <dd className="font-mono text-xs text-ink break-all">{selectedCase.id}</dd>
            <dt className="text-ink-muted">{t("platform.recon.proposedStatus")}</dt>
            <dd>
              <StatusBadge status={selectedCase.proposed_status} />
            </dd>
            <dt className="text-ink-muted">{t("platform.recon.maker")}</dt>
            <dd className="font-mono text-xs text-ink">{selectedCase.maker_id}</dd>
            <dt className="text-ink-muted">{t("platform.recon.notes")}</dt>
            <dd className="text-ink">{selectedCase.notes || "—"}</dd>
          </dl>

          {/* Lifecycle events timeline */}
          <div className="space-y-2 border-t border-hairline pt-3">
            <h5 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
              {t("platform.payout.caseHistory")}
            </h5>
            {eventsQuery.isLoading ? (
              <Loader2 size={14} className="animate-spin text-ink-muted" />
            ) : caseEvents.length === 0 ? (
              <p className="text-xs text-ink-muted">{t("platform.refund.noAuditHistory")}</p>
            ) : (
              <ol className="space-y-1.5">
                {caseEvents.map((ev) => (
                  <li key={ev.id} className="rounded-lg border border-hairline bg-bg p-2 text-xs">
                    <div className="flex justify-between gap-2">
                      <StatusBadge status={ev.event_type} />
                      <span className="text-ink-muted">{formatDateTime(ev.created_at, locale)}</span>
                    </div>
                    <div className="mt-1 text-ink">{ev.reason}</div>
                  </li>
                ))}
              </ol>
            )}
          </div>
          {selectedCase.status === "pending" && (
            <>
              <div className="space-y-2">
                <label htmlFor="recon-approve-notes" className="text-sm font-medium text-ink">{t("platform.recon.approveNotes")}</label>
                <textarea
                  id="recon-approve-notes"
                  className="w-full rounded-lg border border-hairline bg-bg text-ink p-2 text-sm resize-none"
                  rows={2}
                  value={approveNotes}
                  onChange={(e) => setApproveNotes(e.target.value)}
                  placeholder={t("platform.recon.optionalNotes")}
                />
                <button
                  type="button"
                  className="rounded-lg bg-success px-4 py-1.5 text-sm text-success-contrast hover:opacity-90 disabled:opacity-50 flex items-center gap-2"
                  disabled={approveMut.isPending || rejectMut.isPending}
                  onClick={() => {
                    setActionError(null);
                    setActionSuccess(null);
                    setPendingDecision({ kind: "approve", caseId: selectedCase.id });
                  }}
                >
                  {approveMut.isPending && <Loader2 size={14} className="animate-spin" />}
                  {t("platform.recon.approveBtn")}
                </button>
              </div>
              <div className="space-y-2">
                <label htmlFor="recon-reject-reason" className="text-sm font-medium text-ink">{t("platform.recon.rejectReason")}</label>
                <textarea
                  id="recon-reject-reason"
                  className="w-full rounded-lg border border-danger/30 bg-bg text-ink p-2 text-sm resize-none"
                  rows={2}
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder={t("platform.recon.rejectReasonPlaceholder")}
                />
                <button
                  type="button"
                  className="rounded-lg bg-danger px-4 py-1.5 text-sm text-danger-contrast hover:opacity-90 disabled:opacity-50 flex items-center gap-2"
                  disabled={
                    approveMut.isPending ||
                    rejectMut.isPending ||
                    rejectReason.trim().length < 3
                  }
                  onClick={() => {
                    setActionError(null);
                    setActionSuccess(null);
                    setPendingDecision({ kind: "reject", caseId: selectedCase.id });
                  }}
                >
                  {rejectMut.isPending && <Loader2 size={14} className="animate-spin" />}
                  {t("platform.recon.rejectBtn")}
                </button>
              </div>
            </>
          )}
          {actionError && <ErrorBanner message={actionError} />}
          <ConfirmDialog
            open={pendingDecision !== null}
            title={
              pendingDecision?.kind === "reject"
                ? t("platform.recon.rejectBtn")
                : t("platform.recon.approveBtn")
            }
            description={
              pendingDecision
                ? `${pendingDecision.kind === "reject" ? t("platform.recon.rejectBtn") : t("platform.recon.approveBtn")} · ${t("platform.recon.caseId")}: ${pendingDecision.caseId}`
                : ""
            }
            confirmLabel={
              pendingDecision?.kind === "reject"
                ? t("platform.recon.rejectBtn")
                : t("platform.recon.approveBtn")
            }
            cancelLabel={t("common.cancel")}
            danger={pendingDecision?.kind === "reject"}
            busy={approveMut.isPending || rejectMut.isPending}
            onCancel={() => setPendingDecision(null)}
            onConfirm={() => {
              if (!pendingDecision) return;
              const { kind, caseId } = pendingDecision;
              setPendingDecision(null);
              if (kind === "approve") {
                approveMut.mutate(caseId);
              } else {
                rejectMut.mutate(caseId);
              }
            }}
          />
        </div>
      )}

      {/* Table */}
      {cases.length > 0 && !selectedCase && (
        <div className="overflow-x-auto rounded-xl border border-hairline bg-surface">
          <table className="w-full text-sm">
            <thead className="bg-bg text-left">
              <tr>
                <th className="px-3 py-2 font-medium text-ink-muted">{t("platform.recon.caseId")}</th>
                <th className="px-3 py-2 font-medium text-ink-muted">{t("platform.recon.proposedStatus")}</th>
                <th className="px-3 py-2 font-medium text-ink-muted">{t("platform.recon.status")}</th>
                <th className="px-3 py-2 font-medium text-ink-muted">{t("platform.recon.maker")}</th>
                <th className="px-3 py-2 font-medium text-ink-muted">{t("platform.recon.created")}</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline">
              {cases.map((c: PlatformPayoutReconciliationCase) => (
                <tr key={c.id} className="hover:bg-bg">
                  <td className="px-3 py-2 font-mono text-xs text-ink max-w-[120px] truncate">{c.id}</td>
                  <td className="px-3 py-2">
                    <StatusBadge status={c.proposed_status} />
                  </td>
                  <td className="px-3 py-2">
                    <StatusBadge status={c.status} />
                  </td>
                  <td className="px-3 py-2 font-mono text-xs text-ink">{c.maker_id.slice(0, 8)}…</td>
                  <td className="px-3 py-2 text-xs text-ink-muted">
                    {formatDate(c.created_at, locale)}
                  </td>
                  <td className="px-3 py-2">
                    <button
                      type="button"
                      className="text-accent hover:underline text-xs font-medium"
                      onClick={() => {
                        setSelectedCase(c);
                        setApproveNotes("");
                        setRejectReason("");
                        setActionError(null);
                        setActionSuccess(null);
                      }}
                    >
                      {t("platform.refund.inspectAction")}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ─── Batch approvals tab (maker-checker) ─────────────────────────────────────

function BatchApprovalsTab() {
  const { t, locale } = useLocale();
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "approved" | "rejected">("pending");
  const [selectedCase, setSelectedCase] = useState<PlatformPayoutBatchApprovalCase | null>(null);
  const [showProposeForm, setShowProposeForm] = useState(false);
  const [batchId, setBatchId] = useState("");
  const [evidenceRef, setEvidenceRef] = useState("");
  const [evidenceHash, setEvidenceHash] = useState("");
  const [proposeNotes, setProposeNotes] = useState("");
  const [approveNotes, setApproveNotes] = useState("");
  const [rejectReason, setRejectReason] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [pendingBatchDecision, setPendingBatchDecision] = useState<{ kind: "approve" | "reject"; caseId: string; batchId: string } | null>(null);

  const casesQuery = useQuery({
    queryKey: QUERY_KEYS.platformPayoutBatchApprovalCases(statusFilter),
    queryFn: () => listPlatformPayoutBatchApprovalCases(statusFilter, 50, 0),
  });

  const batchesQuery = useQuery({
    queryKey: QUERY_KEYS.platformPayoutBatches("all"),
    queryFn: () => listPlatformPayoutBatches(undefined, 50, 0),
    enabled: showProposeForm,
  });

  const cases = casesQuery.data?.cases ?? [];
  const batches: PlatformPayoutBatch[] = batchesQuery.data?.batches ?? [];

  const createMut = useMutation({
    mutationFn: () =>
      createPlatformPayoutBatchApprovalCase(batchId, {
        notes: proposeNotes.trim(),
        evidence_ref: evidenceRef.trim(),
        evidence_hash: evidenceHash.trim(),
      }),
    onSuccess: () => {
      setActionError(null);
      setActionSuccess(t("platform.batchApproval.createSuccess"));
      setShowProposeForm(false);
      setBatchId("");
      setEvidenceRef("");
      setEvidenceHash("");
      setProposeNotes("");
      queryClient.invalidateQueries({ queryKey: ["platform", "payouts", "approval-cases"] });
    },
    onError: (err) => setActionError(formatApiError(err, t)),
  });

  const approveMut = useMutation({
    mutationFn: (caseId: string) =>
      approvePlatformPayoutBatchApprovalCase(caseId, approveNotes.trim() || undefined),
    onSuccess: () => {
      setActionError(null);
      setActionSuccess(t("platform.batchApproval.approveSuccess"));
      setSelectedCase(null);
      setApproveNotes("");
      queryClient.invalidateQueries({ queryKey: ["platform", "payouts", "approval-cases"] });
      queryClient.invalidateQueries({ queryKey: ["platform", "payouts", "batches"] });
    },
    onError: (err) => setActionError(formatApiError(err, t)),
  });

  const rejectMut = useMutation({
    mutationFn: (caseId: string) =>
      rejectPlatformPayoutBatchApprovalCase(caseId, rejectReason.trim()),
    onSuccess: () => {
      setActionError(null);
      setActionSuccess(t("platform.batchApproval.rejectSuccess"));
      setSelectedCase(null);
      setRejectReason("");
      queryClient.invalidateQueries({ queryKey: ["platform", "payouts", "approval-cases"] });
    },
    onError: (err) => setActionError(formatApiError(err, t)),
  });

  if (casesQuery.isLoading)
    return (
      <div className="flex justify-center py-8">
        <Loader2 className="animate-spin text-ink-muted" />
      </div>
    );
  if (casesQuery.isError)
    return <ErrorBanner message={formatApiError(casesQuery.error, t)} />;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex gap-2 flex-wrap">
          {(["pending", "approved", "rejected", "all"] as const).map((s) => (
            <button
              key={s}
              type="button"
              className={`rounded-lg px-3 py-1 text-sm border ${
                statusFilter === s
                  ? "bg-ink text-surface border-ink"
                  : "bg-surface text-ink-muted border-hairline hover:text-ink"
              }`}
              onClick={() => {
                setStatusFilter(s);
                setSelectedCase(null);
                setApproveNotes("");
                setRejectReason("");
                setActionError(null);
              }}
            >
              {s}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="rounded-lg border border-hairline bg-surface px-3 py-1.5 text-sm font-medium text-ink hover:bg-bg"
          onClick={() => {
            setShowProposeForm((v) => !v);
            setSelectedCase(null);
            setActionError(null);
            setActionSuccess(null);
          }}
        >
          {showProposeForm ? t("platform.finance.close") : t("platform.batchApproval.proposeBtn")}
        </button>
      </div>

      <p className="text-xs text-ink-muted">{t("platform.batchApproval.makerCheckerHint")}</p>

      {actionSuccess && <SuccessBanner message={actionSuccess} />}
      {actionError && <ErrorBanner message={actionError} />}

      {showProposeForm && (
        <div className="rounded-xl border border-hairline p-4 space-y-3 bg-surface">
          <h4 className="font-semibold text-sm text-ink">{t("platform.batchApproval.proposeTitle")}</h4>
          {batchesQuery.isLoading ? (
            <Loader2 size={14} className="animate-spin text-ink-muted" />
          ) : batchesQuery.isError ? (
            <ErrorBanner message={formatApiError(batchesQuery.error, t)} />
          ) : batches.length === 0 ? (
            <p className="text-xs text-ink-muted">{t("platform.batchApproval.noBatches")}</p>
          ) : (
            <div className="space-y-3">
              <div>
                <label htmlFor="batch-approval-select" className="block text-sm font-medium text-ink mb-1">
                  {t("platform.batchApproval.selectBatch")}
                </label>
                <select
                  id="batch-approval-select"
                  className="w-full rounded-lg border border-hairline bg-bg text-ink px-3 py-2 text-sm"
                  value={batchId}
                  onChange={(e) => setBatchId(e.target.value)}
                >
                  <option value="">{t("platform.batchApproval.selectBatch")}</option>
                  {batches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.batch_number} · {formatPaise(b.total_amount_paise)} · {b.item_count} · {b.status}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="batch-approval-evidence-ref" className="block text-sm font-medium text-ink mb-1">
                  {t("platform.batchApproval.evidenceRef")}
                </label>
                <input
                  id="batch-approval-evidence-ref"
                  type="text"
                  className="w-full rounded-lg border border-hairline bg-bg text-ink px-3 py-2 text-sm"
                  value={evidenceRef}
                  onChange={(e) => setEvidenceRef(e.target.value)}
                  placeholder={t("platform.batchApproval.evidenceRefPlaceholder")}
                />
              </div>
              <div>
                <label htmlFor="batch-approval-evidence-hash" className="block text-sm font-medium text-ink mb-1">
                  {t("platform.batchApproval.evidenceHash")}
                </label>
                <input
                  id="batch-approval-evidence-hash"
                  type="text"
                  className="w-full rounded-lg border border-hairline bg-bg text-ink px-3 py-2 text-sm font-mono"
                  value={evidenceHash}
                  onChange={(e) => setEvidenceHash(e.target.value)}
                  placeholder={t("platform.batchApproval.evidenceHashPlaceholder")}
                />
              </div>
              <div>
                <label htmlFor="batch-approval-notes" className="block text-sm font-medium text-ink mb-1">
                  {t("platform.batchApproval.notes")}
                </label>
                <textarea
                  id="batch-approval-notes"
                  className="w-full rounded-lg border border-hairline bg-bg text-ink p-2 text-sm resize-none"
                  rows={2}
                  value={proposeNotes}
                  onChange={(e) => setProposeNotes(e.target.value)}
                  placeholder={t("platform.batchApproval.notesPlaceholder")}
                />
              </div>
              <button
                type="button"
                className="rounded-lg bg-ink px-4 py-1.5 text-sm text-surface hover:opacity-90 disabled:opacity-50 flex items-center gap-2"
                disabled={
                  createMut.isPending ||
                  !batchId ||
                  !evidenceRef.trim() ||
                  !evidenceHash.trim() ||
                  !proposeNotes.trim()
                }
                onClick={() => {
                  setActionError(null);
                  setActionSuccess(null);
                  createMut.mutate();
                }}
              >
                {createMut.isPending && <Loader2 size={14} className="animate-spin" />}
                {t("platform.batchApproval.submitBtn")}
              </button>
            </div>
          )}
        </div>
      )}

      {cases.length === 0 && !showProposeForm && (
        <p className="text-sm text-ink-muted py-8 text-center">{t("platform.batchApproval.empty")}</p>
      )}

      {selectedCase && (
        <div className="rounded-xl border border-hairline p-4 space-y-4 bg-surface">
          <div className="flex justify-between">
            <h4 className="font-semibold text-sm text-ink">{t("platform.batchApproval.caseDetail")}</h4>
            <button
              type="button"
              className="text-sm text-ink-muted hover:text-ink underline"
              onClick={() => {
                setSelectedCase(null);
                setApproveNotes("");
                setRejectReason("");
                setActionError(null);
                setActionSuccess(null);
              }}
            >
              {t("platform.finance.close")}
            </button>
          </div>
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 text-sm">
            <dt className="text-ink-muted">{t("platform.batchApproval.caseId")}</dt>
            <dd className="font-mono text-xs text-ink break-all">{selectedCase.id}</dd>
            <dt className="text-ink-muted">{t("platform.batchApproval.batchId")}</dt>
            <dd className="font-mono text-xs text-ink break-all">{selectedCase.payout_batch_id}</dd>
            <dt className="text-ink-muted">{t("platform.batchApproval.propertyId")}</dt>
            <dd className="font-mono text-xs text-ink break-all">{selectedCase.property_id}</dd>
            <dt className="text-ink-muted">{t("platform.batchApproval.status")}</dt>
            <dd>
              <StatusBadge status={selectedCase.status} />
            </dd>
            <dt className="text-ink-muted">{t("platform.batchApproval.maker")}</dt>
            <dd className="font-mono text-xs text-ink break-all">{selectedCase.maker_id}</dd>
            <dt className="text-ink-muted">{t("platform.batchApproval.checker")}</dt>
            <dd className="font-mono text-xs text-ink break-all">{selectedCase.checker_id || "—"}</dd>
            <dt className="text-ink-muted">{t("platform.batchApproval.snapshotHash")}</dt>
            <dd className="font-mono text-xs text-ink break-all">{selectedCase.snapshot_hash}</dd>
            <dt className="text-ink-muted">{t("platform.batchApproval.evidenceRef")}</dt>
            <dd className="font-mono text-xs text-ink break-all">{selectedCase.evidence_ref}</dd>
            <dt className="text-ink-muted">{t("platform.batchApproval.evidenceHash")}</dt>
            <dd className="font-mono text-xs text-ink break-all">{selectedCase.evidence_hash}</dd>
            <dt className="text-ink-muted">{t("platform.batchApproval.notes")}</dt>
            <dd className="text-ink">{selectedCase.notes || "—"}</dd>
            {selectedCase.rejection_reason && (
              <>
                <dt className="text-ink-muted">{t("platform.batchApproval.rejectionReason")}</dt>
                <dd className="text-danger">{selectedCase.rejection_reason}</dd>
              </>
            )}
          </dl>

          {selectedCase.status === "pending" && (
            <>
              <div className="space-y-2 border-t border-hairline pt-3">
                <label htmlFor="batch-approve-notes" className="text-sm font-medium text-ink">{t("platform.batchApproval.approveNotes")}</label>
                <textarea
                  id="batch-approve-notes"
                  className="w-full rounded-lg border border-hairline bg-bg text-ink p-2 text-sm resize-none"
                  rows={2}
                  value={approveNotes}
                  onChange={(e) => setApproveNotes(e.target.value)}
                  placeholder={t("platform.batchApproval.optionalNotes")}
                />
                <button
                  type="button"
                  className="rounded-lg bg-success px-4 py-1.5 text-sm text-success-contrast hover:opacity-90 disabled:opacity-50 flex items-center gap-2"
                  disabled={approveMut.isPending || rejectMut.isPending}
                  onClick={() => {
                    setActionError(null);
                    setActionSuccess(null);
                    setPendingBatchDecision({
                      kind: "approve",
                      caseId: selectedCase.id,
                      batchId: selectedCase.payout_batch_id,
                    });
                  }}
                >
                  {approveMut.isPending && <Loader2 size={14} className="animate-spin" />}
                  {t("platform.batchApproval.approveBtn")}
                </button>
              </div>
              <div className="space-y-2">
                <label htmlFor="batch-reject-reason" className="text-sm font-medium text-ink">{t("platform.batchApproval.rejectReason")}</label>
                <textarea
                  id="batch-reject-reason"
                  className="w-full rounded-lg border border-danger/30 bg-bg text-ink p-2 text-sm resize-none"
                  rows={2}
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder={t("platform.batchApproval.rejectReasonPlaceholder")}
                />
                <button
                  type="button"
                  className="rounded-lg bg-danger px-4 py-1.5 text-sm text-danger-contrast hover:opacity-90 disabled:opacity-50 flex items-center gap-2"
                  disabled={
                    approveMut.isPending ||
                    rejectMut.isPending ||
                    rejectReason.trim().length < 3
                  }
                  onClick={() => {
                    setActionError(null);
                    setActionSuccess(null);
                    setPendingBatchDecision({
                      kind: "reject",
                      caseId: selectedCase.id,
                      batchId: selectedCase.payout_batch_id,
                    });
                  }}
                >
                  {rejectMut.isPending && <Loader2 size={14} className="animate-spin" />}
                  {t("platform.batchApproval.rejectBtn")}
                </button>
              </div>
            </>
          )}
          {actionError && <ErrorBanner message={actionError} />}
          <ConfirmDialog
            open={pendingBatchDecision !== null}
            title={
              pendingBatchDecision?.kind === "reject"
                ? t("platform.batchApproval.rejectBtn")
                : t("platform.batchApproval.approveBtn")
            }
            description={
              pendingBatchDecision
                ? `${pendingBatchDecision.kind === "reject" ? t("platform.batchApproval.rejectBtn") : t("platform.batchApproval.approveBtn")} · ${t("platform.batchApproval.batchId")}: ${pendingBatchDecision.batchId} (${t("platform.batchApproval.caseId")}: ${pendingBatchDecision.caseId})`
                : ""
            }
            confirmLabel={
              pendingBatchDecision?.kind === "reject"
                ? t("platform.batchApproval.rejectBtn")
                : t("platform.batchApproval.approveBtn")
            }
            cancelLabel={t("common.cancel")}
            danger={pendingBatchDecision?.kind === "reject"}
            busy={approveMut.isPending || rejectMut.isPending}
            onCancel={() => setPendingBatchDecision(null)}
            onConfirm={() => {
              if (!pendingBatchDecision) return;
              const { kind, caseId } = pendingBatchDecision;
              setPendingBatchDecision(null);
              if (kind === "approve") {
                approveMut.mutate(caseId);
              } else {
                rejectMut.mutate(caseId);
              }
            }}
          />
        </div>
      )}

      {cases.length > 0 && !selectedCase && !showProposeForm && (
        <div className="overflow-x-auto rounded-xl border border-hairline bg-surface">
          <table className="w-full text-sm">
            <thead className="bg-bg text-left">
              <tr>
                <th className="px-3 py-2 font-medium text-ink-muted">{t("platform.batchApproval.caseId")}</th>
                <th className="px-3 py-2 font-medium text-ink-muted">{t("platform.batchApproval.batchId")}</th>
                <th className="px-3 py-2 font-medium text-ink-muted">{t("platform.batchApproval.status")}</th>
                <th className="px-3 py-2 font-medium text-ink-muted">{t("platform.batchApproval.maker")}</th>
                <th className="px-3 py-2 font-medium text-ink-muted">{t("platform.batchApproval.created")}</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline">
              {cases.map((c: PlatformPayoutBatchApprovalCase) => (
                <tr key={c.id} className="hover:bg-bg">
                  <td className="px-3 py-2 font-mono text-xs text-ink max-w-[120px] truncate">{c.id}</td>
                  <td className="px-3 py-2 font-mono text-xs text-ink max-w-[120px] truncate">{c.payout_batch_id}</td>
                  <td className="px-3 py-2">
                    <StatusBadge status={c.status} />
                  </td>
                  <td className="px-3 py-2 font-mono text-xs text-ink">{c.maker_id.slice(0, 8)}…</td>
                  <td className="px-3 py-2 text-xs text-ink-muted">
                    {formatDate(c.created_at, locale)}
                  </td>
                  <td className="px-3 py-2">
                    <button
                      type="button"
                      className="text-accent hover:underline text-xs font-medium"
                      onClick={() => {
                        setSelectedCase(c);
                        setApproveNotes("");
                        setRejectReason("");
                        setActionError(null);
                        setActionSuccess(null);
                      }}
                    >
                      {t("platform.refund.inspectAction")}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ─── Main view ───────────────────────────────────────────────────────────────

type Tab = "refunds" | "exceptions" | "recon" | "batchApprovals";

export function PlatformFinanceView() {
  const { t } = useLocale();
  const [activeTab, setActiveTab] = useState<Tab>("refunds");

  const tabs: { key: Tab; label: string }[] = [
    { key: "refunds", label: t("platform.finance.refundDeadLetters") },
    { key: "exceptions", label: t("platform.finance.payoutExceptions") },
    { key: "recon", label: t("platform.finance.reconciliationCases") },
    { key: "batchApprovals", label: t("platform.finance.batchApprovals") },
  ];

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-5xl mx-auto">
      <SectionHeading>{t("platform.finance.title")}</SectionHeading>

      {/* Tabs */}
      <div className="flex gap-1 border-b border-hairline">
        {tabs.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            className={`px-4 py-2 text-sm font-medium -mb-px border-b-2 transition-colors ${
              activeTab === key
                ? "border-accent text-ink"
                : "border-transparent text-ink-muted hover:text-ink"
            }`}
            onClick={() => setActiveTab(key)}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      <div>
        {activeTab === "refunds" && <RefundDeadLettersTab />}
        {activeTab === "exceptions" && <PayoutExceptionsTab />}
        {activeTab === "recon" && <ReconciliationCasesTab />}
        {activeTab === "batchApprovals" && <BatchApprovalsTab />}
      </div>
    </div>
  );
}

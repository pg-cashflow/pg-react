import React, { useState, useRef } from "react";
import { createIdempotencyKey } from "@/api/finance";
import { Plus, ArrowUpRight, ArrowDownLeft } from "lucide-react";
import { Dialog } from "@/components/shared/Dialog";
import { useCapitalEntries, useCreateCapitalEntry } from "@/lib/useFinance";
import { QueryState } from "@/components/shared/QueryState";
import { AmountBadge } from "@/components/shared/AmountBadge";
import { FinanceNav } from "@/components/owner/FinanceNav";
import { formatDate, rupeesToPaise } from "@/lib/utils";
import type { CapitalKind, CapitalTransaction } from "@pg/types";
import { useLocale } from "@/i18n";

const KIND_LABEL: Record<CapitalKind, string> = {
  initial: "Initial Equity",
  additional: "Capital Injection",
  withdrawal: "Capital Withdrawal",
};

export const FinanceCapitalView: React.FC = () => {
  const { t } = useLocale();
  const [showAdd, setShowAdd] = useState(false);
  const capitalQuery = useCapitalEntries();
  const createMutation = useCreateCapitalEntry();

  const entries: CapitalTransaction[] = capitalQuery.data ?? [];

  const totalInjectedPaise = entries
    .filter((e) => e.kind === "initial" || e.kind === "additional")
    .reduce((acc, e) => acc + e.amount_paise, 0);

  const totalWithdrawnPaise = entries
    .filter((e) => e.kind === "withdrawal")
    .reduce((acc, e) => acc + e.amount_paise, 0);

  const netDeployedPaise = totalInjectedPaise - totalWithdrawnPaise;

  return (
    <div className="space-y-6 pb-24">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="t-h1 tracking-tight text-ink">{t("owner.finance.capitalTitle")}</h1>
          <p className="text-sm text-ink-muted">
            Track equity contributions, property renovations, and capital drawings.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAdd(true)}
          className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-accent text-accent-contrast text-sm font-semibold hover:bg-accent/90 transition-colors shadow-sm self-start sm:self-auto"
        >
          <Plus size={16} /> Record Capital
        </button>
      </div>

      <FinanceNav />

      {/* Aggregate Equity Position */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-surface border border-hairline rounded-2xl p-5 space-y-1">
          <span className="text-xs font-semibold text-ink-muted uppercase tracking-wider">
            Total Capital Injected
          </span>
          <div>
            <AmountBadge amount={totalInjectedPaise} className="t-amount-lg text-ink" />
          </div>
          <p className="text-xs text-ink-muted">{t("owner.finance.capitalSubtitle")}</p>
        </div>

        <div className="bg-surface border border-hairline rounded-2xl p-5 space-y-1">
          <span className="text-xs font-semibold text-ink-muted uppercase tracking-wider">
            Total Capital Withdrawn
          </span>
          <div>
            <AmountBadge amount={totalWithdrawnPaise} className="t-amount-lg text-ink" />
          </div>
          <p className="text-xs text-ink-muted">{t("owner.finance.ownerDistributions")}</p>
        </div>

        <div className="bg-surface border border-hairline rounded-2xl p-5 space-y-1">
          <span className="text-xs font-semibold text-ink-muted uppercase tracking-wider">
            Net Capital Deployed
          </span>
          <div>
            <AmountBadge
              amount={netDeployedPaise}
              variant={netDeployedPaise >= 0 ? "success" : "danger"}
              className="t-amount-lg"
            />
          </div>
          <p className="text-xs text-ink-muted">{t("owner.finance.netEquityCommitted")}</p>
        </div>
      </div>

      <QueryState
        isLoading={capitalQuery.isLoading}
        isError={capitalQuery.isError}
        error={capitalQuery.error}
        isEmpty={entries.length === 0}
        emptyMessage="No capital entries recorded yet. Click 'Record Capital' to record your initial injection."
        onRetry={() => capitalQuery.refetch()}
      >
        <div className="space-y-3">
          {entries.map((tx) => {
            const isWithdrawal = tx.kind === "withdrawal";
            return (
              <div
                key={tx.id}
                className="bg-surface border border-hairline rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div
                    className={`p-2.5 rounded-xl shrink-0 ${
                      isWithdrawal
                        ? "bg-warning/10 text-warning"
                        : "bg-success/10 text-success"
                    }`}
                  >
                    {isWithdrawal ? <ArrowDownLeft size={20} /> : <ArrowUpRight size={20} />}
                  </div>

                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-semibold text-ink truncate">
                        {tx.purpose || KIND_LABEL[tx.kind]}
                      </h3>
                      <span className="px-2 py-0.5 rounded-full t-micro font-semibold bg-surface-muted text-ink-muted border border-hairline">
                        {KIND_LABEL[tx.kind]}
                      </span>
                    </div>
                    <p className="text-xs text-ink-muted">
                      Ref: {tx.reference || tx.id.slice(0, 8)} · {formatDate(tx.occurred_at || tx.created_at)}
                    </p>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <AmountBadge
                    amount={tx.amount_paise}
                    variant={isWithdrawal ? "warning" : "success"}
                    className="text-lg font-semibold"
                  />
                </div>
              </div>
            );
          })}
        </div>
      </QueryState>

      {showAdd && (
        <CapitalModal
          onClose={() => setShowAdd(false)}
          onSubmit={async (input, idempotencyKey) => {
            await createMutation.mutateAsync({ input, idempotencyKey });
            setShowAdd(false);
          }}
          isSubmitting={createMutation.isPending}
          error={createMutation.error as Error | null}
        />
      )}
    </div>
  );
};

function CapitalModal({
  onClose,
  onSubmit,
  isSubmitting,
  error,
}: {
  onClose: () => void;
  onSubmit: (
    input: { kind: CapitalKind; amount_paise: number; purpose: string },
    idempotencyKey?: string
  ) => Promise<void>;
  isSubmitting: boolean;
  error: Error | null;
}) {
  const idempotencyKeyRef = useRef<string>(createIdempotencyKey());
  const { t } = useLocale();
  const [kind, setKind] = useState<CapitalKind>("additional");
  const [amountRupees, setAmountRupees] = useState("");
  const [purpose, setPurpose] = useState("");

  return (
    <Dialog
      open
      onClose={onClose}
      title={t("owner.finance.recordOwnerCapital")}
      size="md"
      busy={isSubmitting}
      closeLabel="Close"
      dismissLabel="Close"
    >
      <form
        className="space-y-4"
        onSubmit={async (ev) => {
          ev.preventDefault();
          await onSubmit(
            {
              kind,
              amount_paise: rupeesToPaise(amountRupees),
              purpose: purpose.trim(),
            },
            idempotencyKeyRef.current
          );
        }}
      >
        <div className="space-y-1.5">
          <label htmlFor="capital-kind" className="t-label font-semibold text-ink-muted uppercase tracking-wider">
            Transaction Type
          </label>
          <select
            id="capital-kind"
            value={kind}
            onChange={(e) => setKind(e.target.value as CapitalKind)}
            className="w-full h-11 px-3 rounded-[10px] border border-border-control bg-surface text-ink text-base sm:t-body font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
          >
            <option value="initial">{t("owner.finance.initialEquityContrib")}</option>
            <option value="additional">{t("owner.finance.additionalCapitalInjection")}</option>
            <option value="withdrawal">{t("owner.finance.capitalWithdrawal")}</option>
          </select>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="capital-amount" className="t-label font-semibold text-ink-muted uppercase tracking-wider">
            Amount (₹)
          </label>
          <input
            id="capital-amount"
            required
            type="number"
            min="0.01"
            step="0.01"
            placeholder="0.00"
            value={amountRupees}
            onChange={(e) => setAmountRupees(e.target.value)}
            className="w-full h-11 px-3 rounded-[10px] border border-border-control bg-surface text-ink text-base sm:t-body font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="capital-purpose" className="t-label font-semibold text-ink-muted uppercase tracking-wider">
            Purpose / Note
          </label>
          <input
            id="capital-purpose"
            required
            placeholder="e.g. Renovation deposit, Solar panel capital, Owner drawdown"
            value={purpose}
            onChange={(e) => setPurpose(e.target.value)}
            className="w-full h-11 px-3 rounded-[10px] border border-border-control bg-surface text-ink text-base sm:t-body focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
          />
        </div>

        {error && <p role="alert" className="t-caption text-danger font-medium">{error.message}</p>}

        <button
          type="submit"
          disabled={isSubmitting || !purpose.trim()}
          className="w-full h-11 rounded-[10px] bg-accent text-accent-contrast t-body font-semibold hover:bg-accent-pressed transition-colors disabled:opacity-50"
        >
          {isSubmitting ? "Recording…" : "Save Capital Entry"}
        </button>
      </form>
    </Dialog>
  );
}

export default FinanceCapitalView;

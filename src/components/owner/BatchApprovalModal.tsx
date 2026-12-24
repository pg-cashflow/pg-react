import React from "react";
import { ShieldAlert, Loader2, AlertCircle } from "lucide-react";
import { formatPaise } from "@/lib/utils";
import { Dialog } from "@/components/shared/Dialog";
import { useLocale } from "@/i18n";
import { usePayoutBatch } from "@/lib/usePayouts";
import type { PayoutBatch } from "@pg/types";

interface BatchApprovalModalProps {
  batch: PayoutBatch;
  isOpen: boolean;
  onClose: () => void;
}

/**
 * Read-only payout batch summary dialog.
 * Under amended ADR-009 (PAYOUT-02), owner self-approval routes are removed:
 * payout batch release requires independent Platform Ops two-person maker-checker approval.
 */
export const BatchApprovalModal: React.FC<BatchApprovalModalProps> = ({
  batch,
  isOpen,
  onClose,
}) => {
  const { t } = useLocale();
  const { data: batchDetails, isLoading, isError } = usePayoutBatch(batch.id);

  if (!isOpen) return null;

  const items = batchDetails?.items ?? [];

  return (
    <Dialog
      open={isOpen}
      onClose={onClose}
      title={batch.batch_number}
      description={/* lint-allow-i18n */ "Platform Ops maker-checker release required (ADR-009)"}
      size="lg"
      closeLabel={t("common.close")}
      dismissLabel={t("common.close")}
    >
      <div className="space-y-4">
        <div
          role="status"
          className="p-3.5 rounded-xl bg-accent-tint border border-accent/20 text-ink text-sm flex items-start gap-2.5"
        >
          <ShieldAlert className="w-4 h-4 text-accent shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-semibold text-accent">{/* lint-allow-i18n */}Platform Ops approval required</p>
            <p className="text-xs text-ink-muted">
              {/* lint-allow-i18n */}Owners cannot self-approve payout batches. An independent Platform Operations maker and checker must verify and approve this batch before dispatch or CSV export is enabled.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 rounded-xl border border-hairline bg-bg p-4">
          <div>
            <p className="t-caption text-ink-muted">{/* lint-allow-i18n */}Total amount</p>
            <p className="t-h3 mt-0.5">{formatPaise(batch.total_amount_paise)}</p>
          </div>
          <div>
            <p className="t-caption text-ink-muted">{/* lint-allow-i18n */}Item count</p>
            <p className="t-h3 mt-0.5">{batch.item_count}</p>
          </div>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-4 text-ink-muted text-sm gap-2">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>{/* lint-allow-i18n */}Loading batch items…</span>
          </div>
        ) : isError ? (
          <div role="alert" className="p-3 rounded-xl bg-danger/10 border border-danger/25 text-danger text-sm flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{/* lint-allow-i18n */}Could not load batch items.</span>
          </div>
        ) : items.length > 0 ? (
          <div className="max-h-56 overflow-y-auto rounded-xl border border-hairline divide-y divide-hairline">
            {items.map((it) => (
              <div key={it.id} className="px-3 py-2.5 flex items-center justify-between text-xs">
                <span className="text-ink-muted truncate">{it.purpose || it.id}</span>
                <span className="font-semibold text-ink">{formatPaise(it.amount_paise)}</span>
              </div>
            ))}
          </div>
        ) : null}

        <div className="flex justify-end pt-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] h-11 px-4 rounded-xl border border-hairline bg-surface text-ink text-sm font-semibold hover:bg-bg transition"
          >
            {t("common.close")}
          </button>
        </div>
      </div>
    </Dialog>
  );
};

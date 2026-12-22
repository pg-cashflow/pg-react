import React, { useState } from "react";
import { X, ShieldAlert, CheckCircle2, Loader2, ArrowRight, AlertCircle, RefreshCw } from "lucide-react";
import { formatPaise, rupeesToPaise } from "@/lib/utils";
import { OtpInput } from "@/components/shared/OtpInput";
import { useLocale } from "@/i18n";
import { useAuth } from "@/auth/context";
import { useRequestPayoutBatchOTP, useApprovePayoutBatch, usePayoutBatch, usePayees } from "@/lib/usePayouts";
import type { PayoutBatch } from "@pg/types";

interface BatchApprovalModalProps {
  batch: PayoutBatch;
  isOpen: boolean;
  onClose: () => void;
  onApproved?: () => void;
}

export const BatchApprovalModal: React.FC<BatchApprovalModalProps> = ({
  batch,
  isOpen,
  onClose,
  onApproved,
}) => {
  const { t } = useLocale();
  const { userId } = useAuth();
  const [itemCountInput, setItemCountInput] = useState("");
  const [rupeesInput, setRupeesInput] = useState("");
  const [otp, setOtp] = useState("");
  const [otpSentInfo, setOtpSentInfo] = useState<{ channel: string; destination: string } | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isMaker = Boolean(userId && batch.created_by && userId === batch.created_by);

  const {
    data: batchDetails,
    isLoading: isBatchLoading,
    isError: isBatchError,
    refetch: refetchBatch,
  } = usePayoutBatch(batch.id);
  const { data: payees = [] } = usePayees();

  const payeeMap = React.useMemo(
    () => new Map(payees.map((p) => [p.id, p])),
    [payees]
  );

  const items = batchDetails?.items || [];
  const itemsFullyLoaded = !isBatchLoading && !isBatchError && Boolean(batchDetails) && items.length === batch.item_count;

  const requestOTPMutation = useRequestPayoutBatchOTP();
  const approveMutation = useApprovePayoutBatch();

  if (!isOpen) return null;

  const expectedPaise = rupeesToPaise(rupeesInput);
  const parsedItemCount = parseInt(itemCountInput, 10);

  const unverifiedPayees = items.filter((it) => {
    const payee = payeeMap.get(it.payee_id);
    return !payee || payee.verification_status !== "provider_verified";
  });
  const hasUnverifiedPayees = unverifiedPayees.length > 0;

  const hasItemCountInput = itemCountInput.trim() !== "";
  const hasRupeesInput = rupeesInput.trim() !== "";
  const isCountMatched = hasItemCountInput && parsedItemCount === batch.item_count;
  const isAmountMatched = hasRupeesInput && expectedPaise === batch.total_amount_paise;
  // Solo owners approve via step-up OTP; multi-owner properties enforce dual-control on the server.
  const canRequestOTP = itemsFullyLoaded && isCountMatched && isAmountMatched && !hasUnverifiedPayees;

  const handleRequestOTP = () => {
    setErrorMessage(null);
    requestOTPMutation.mutate(batch.id, {
      onSuccess: (res) => {
        setOtpSentInfo({ channel: res.channel, destination: res.destination });
      },
      onError: (err: any) => {
        setErrorMessage(err.message || "Failed to send approval OTP");
      },
    });
  };

  const handleApprove = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!isCountMatched || !isAmountMatched) {
      setErrorMessage("Confirmation values must match batch total and count exactly.");
      return;
    }

    if (!otp || otp.length !== 6) {
      setErrorMessage("Please enter the 6-digit approval code.");
      return;
    }

    approveMutation.mutate(
      {
        batchId: batch.id,
        input: {
          expected_item_count: batch.item_count,
          expected_total_paise: batch.total_amount_paise,
          otp,
        },
      },
      {
        onSuccess: () => {
          onApproved?.();
          onClose();
        },
        onError: (err: any) => {
          if (
            err.status === 403 ||
            err.message?.toLowerCase().includes("dual control") ||
            err.message?.toLowerCase().includes("different owner")
          ) {
            setErrorMessage("Dual-control security policy requires this batch to be approved by a different property owner.");
          } else {
            setErrorMessage(err.message || "Batch approval failed.");
          }
        },
      }
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-surface border border-hairline rounded-2xl w-full max-w-2xl max-h-[90vh] shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-hairline flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-warning-tint text-warning">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-ink">{t("owner.batch.approveTitle")}</h2>
              <p className="text-xs text-ink-muted font-mono">{batch.batch_number}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-bg transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleApprove} className="p-6 space-y-6 overflow-y-auto">
          {isMaker && (
            <div className="p-3.5 rounded-xl bg-accent-tint border border-accent/20 text-ink text-xs flex items-start gap-2.5">
              <ShieldAlert className="w-4 h-4 text-accent shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold text-accent">{t("owner.batch.makerCheckerNoticeTitle")}</span>{" "}
                {t("owner.batch.makerCheckerNoticeDesc")}
              </div>
            </div>
          )}

          {errorMessage && (
            <div className="p-3 rounded-xl bg-danger/10 border border-danger/25 text-danger text-sm font-medium">
              {errorMessage}
            </div>
          )}

          {hasUnverifiedPayees && (
            <div className="p-3.5 rounded-xl bg-warning-tint border border-warning/30 text-warning text-sm font-medium flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">{t("owner.batch.unverifiedPayeesTitle")}</p>
                <p className="text-xs text-ink-muted mt-0.5">
                  {t("owner.batch.unverifiedPayeesDesc")}
                </p>
              </div>
            </div>
          )}

          {/* Batch Invariant Summary */}
          <div className="p-4 rounded-xl bg-bg border border-hairline grid grid-cols-2 gap-4">
            <div>
              <p className="text-xs text-ink-muted font-medium uppercase tracking-wider">{t("owner.batch.totalItems")}</p>
              <p className="t-h2 text-ink mt-0.5">{batch.item_count}</p>
            </div>
            <div>
              <p className="text-xs text-ink-muted font-medium uppercase tracking-wider">{t("owner.batch.totalAmount")}</p>
              <p className="t-h2 font-mono text-ink mt-0.5">{formatPaise(batch.total_amount_paise)}</p>
            </div>
          </div>

          {/* Itemized Payout Instructions Table */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-ink uppercase tracking-wider">
                {t("owner.batch.instructionsReview", { count: items.length || batch.item_count })}
              </label>
              <span className="text-xs text-ink-muted">{t("owner.batch.inspectPayeesHint")}</span>
            </div>

            <div className="border border-hairline rounded-xl overflow-hidden bg-bg">
              {isBatchLoading ? (
                <div className="p-6 text-center text-xs text-ink-muted flex items-center justify-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{t("owner.batch.loadingInstructions")}</span>
                </div>
              ) : isBatchError ? (
                <div className="p-6 text-center text-xs text-danger flex flex-col items-center justify-center gap-2">
                  <div className="flex items-center gap-2 font-medium">
                    <AlertCircle className="w-4 h-4" />
                    <span>{t("owner.batch.loadInstructionsError")}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => refetchBatch()}
                    className="mt-1 px-3 py-1 rounded-lg border border-hairline bg-surface text-ink hover:bg-bg inline-flex items-center gap-1.5 transition text-xs"
                  >
                    <RefreshCw className="w-3 h-3" />
                    {t("common.retry")}
                  </button>
                </div>
              ) : items.length === 0 ? (
                <div className="p-6 text-center text-xs text-ink-muted">
                  <span>{t("owner.batch.noItems")}</span>
                </div>
              ) : (
                <div className="max-h-52 overflow-y-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-surface text-ink-muted uppercase font-semibold sticky top-0 border-b border-hairline">
                      <tr>
                        <th className="px-3.5 py-2">{t("owner.payouts.thPayee")}</th>
                        <th className="px-3.5 py-2">{t("owner.payouts.thPaymentDetails")}</th>
                        <th className="px-3.5 py-2">{t("owner.payouts.thPurpose")}</th>
                        <th className="px-3.5 py-2 text-right">{t("owner.payouts.thAmount")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-hairline">
                      {items.map((it) => {
                        const payee = payeeMap.get(it.payee_id);
                        return (
                          <tr key={it.id} className="hover:bg-surface/50">
                            <td className="px-3.5 py-2.5">
                              <div className="font-semibold text-ink">{payee?.name || it.payee_id}</div>
                              {payee && (
                                <span className="t-micro text-ink-muted capitalize">
                                  {payee.payee_type.replace("_", " ")}{" "}
                                  {payee.verification_status === "provider_verified"
                                    ? t("owner.batch.bankVerifiedTag")
                                    : t("owner.batch.attestedTag")}
                                </span>
                              )}
                            </td>
                            <td className="px-3.5 py-2.5 font-mono t-micro text-ink-muted">
                              {payee?.account_number_last4 ? (
                                <div>•••• {payee.account_number_last4} ({payee.ifsc || "Bank"})</div>
                              ) : payee?.upi_vpa ? (
                                <div>UPI: {payee.upi_vpa}</div>
                              ) : (
                                "—"
                              )}
                            </td>
                            <td className="px-3.5 py-2.5">
                              <span className="font-medium text-ink capitalize">{it.purpose}</span>
                              <div className="font-mono t-micro text-ink-muted">{it.reference_number}</div>
                            </td>
                            <td className="px-3.5 py-2.5 text-right font-mono font-semibold text-ink">
                              {formatPaise(it.amount_paise)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* Dual Control Affirmative Inputs */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-ink uppercase tracking-wider">
                Step 1: Affirmative Verification
              </label>
              <span className="text-xs text-ink-muted">{t("owner.batch.dualControlSafety")}</span>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs text-ink-muted mb-1 font-medium">
                  Confirm Item Count ({batch.item_count})
                </label>
                <div className="relative">
                  <input
                    type="number"
                    placeholder={`Type ${batch.item_count}`}
                    value={itemCountInput}
                    onChange={(e) => setItemCountInput(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-bg border border-hairline rounded-xl text-ink text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:border-focus-ring"
                  />
                  {isCountMatched && (
                    <CheckCircle2 className="w-4 h-4 text-success absolute right-3.5 top-1/2 -translate-y-1/2" />
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs text-ink-muted mb-1 font-medium">
                  Confirm Total Rupees ({batch.total_amount_paise / 100})
                </label>
                <div className="relative">
                  <input
                    type="number"
                    step="0.01"
                    placeholder={`Type ${batch.total_amount_paise / 100}`}
                    value={rupeesInput}
                    onChange={(e) => setRupeesInput(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-bg border border-hairline rounded-xl text-ink text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:border-focus-ring"
                  />
                  {isAmountMatched && (
                    <CheckCircle2 className="w-4 h-4 text-success absolute right-3.5 top-1/2 -translate-y-1/2" />
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Step 2: Step-Up OTP */}
          <div className="space-y-4 pt-2 border-t border-hairline">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-ink uppercase tracking-wider">
                Step 2: Step-Up Security Code
              </label>
              {otpSentInfo && (
                <span className="text-xs text-success font-medium">
                  Code sent to {otpSentInfo.destination}
                </span>
              )}
            </div>

            {!otpSentInfo ? (
              <button
                type="button"
                onClick={handleRequestOTP}
                disabled={!canRequestOTP || requestOTPMutation.isPending}
                className="w-full py-2.5 px-4 rounded-xl bg-accent-tint text-accent font-semibold text-sm border border-accent/20 hover:bg-accent hover:text-accent-contrast transition disabled:opacity-50 disabled:pointer-events-none flex items-center justify-center gap-2"
              >
                {requestOTPMutation.isPending ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Sending OTP...
                  </>
                ) : (
                  <>
                    Request Approval OTP
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            ) : (
              <div className="space-y-3">
                <OtpInput
                  value={otp}
                  onChange={setOtp}
                  disabled={approveMutation.isPending}
                  autoFocus
                />
                <div className="flex justify-between items-center text-xs">
                  <span className="text-ink-muted">{t("owner.batch.enterOtpCode")}</span>
                  <button
                    type="button"
                    onClick={handleRequestOTP}
                    disabled={requestOTPMutation.isPending}
                    className="text-accent hover:underline font-medium"
                  >
                    Resend code
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Action Buttons */}
          <div className="pt-4 border-t border-hairline flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={approveMutation.isPending}
              className="px-4 py-2.5 rounded-xl border border-hairline text-ink text-sm font-medium hover:bg-bg transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!canRequestOTP || !otpSentInfo || otp.length !== 6 || approveMutation.isPending}
              className="px-5 py-2.5 rounded-xl bg-accent text-accent-contrast text-sm font-semibold hover:opacity-90 transition disabled:opacity-50 disabled:pointer-events-none flex items-center gap-2 shadow-sm"
            >
              {approveMutation.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Approving...
                </>
              ) : (
                "Authorize Payout Batch"
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

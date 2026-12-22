import React, { useEffect, useState, useRef } from "react";
import { Copy, Check, ExternalLink, Loader2, Download, AlertCircle, CheckCircle2, RefreshCw, Phone, ShieldAlert, ShieldCheck } from "lucide-react";
import { getTenantDuePay, getPayQrBlob } from "@/api/pay";
import { formatPaise } from "@/lib/utils";
import { DuePaymentTimeline } from "@/components/shared/DuePaymentTimeline";
import { CopyButton } from "@/components/shared/CopyButton";
import { ProofUploadForm } from "@/components/shared/ProofUploadForm";
import { usePayDue } from "@/lib/usePayDue";
import { Link } from "@tanstack/react-router";
import type { PayIntent } from "@pg/types";
import { useLocale, formatApiError } from "@/i18n";
import { ApiError } from "@/api/client";
import { TenantKYCCard } from "@/components/shared/TenantKYCCard";

export const PayPanel: React.FC<{ dueId: string; onDone?: () => void }> = ({ dueId, onDone }) => {
  const { t } = useLocale();
  const [pay, setPay] = useState<PayIntent | null>(null);
  const [qrUrl, setQrUrl] = useState<string | null>(null);
  const [initialError, setInitialError] = useState<string | null>(null);
  const [isKycRequired, setIsKycRequired] = useState(false);
  const [showKycModal, setShowKycModal] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [copied, setCopied] = useState<string | null>(null);
  const [submittedManual, setSubmittedManual] = useState(false);
  const [showFallbackForm, setShowFallbackForm] = useState(false);

  const { state: gatewayState, error: gatewayError, startPayment, checkAgain } = usePayDue(dueId, {
    onPaid: () => onDone?.(),
    paymentMode: pay ? (pay.mode === "manual" ? "manual" : "cashfree") : undefined,
  });

  const qrUrlRef = useRef<string | null>(null);

  useEffect(() => {
    let isCancelled = false;
    let localCreatedUrl: string | null = null;
    setInitialError(null);
    setIsKycRequired(false);

    getTenantDuePay(dueId)
      .then(async (p) => {
        if (isCancelled) return;
        setPay(p);
        if (p.mode === "manual" && p.payable && p.qr_png_url) {
          try {
            const blob = await getPayQrBlob(p.qr_png_url);
            if (isCancelled) return;
            const url = URL.createObjectURL(blob);
            localCreatedUrl = url;
            if (qrUrlRef.current) {
              URL.revokeObjectURL(qrUrlRef.current);
            }
            qrUrlRef.current = url;
            setQrUrl(url);
          } catch (err) {
            if (!isCancelled) {
              setInitialError(formatApiError(err, t));
            }
          }
        }
      })
      .catch((err: unknown) => {
        if (isCancelled) return;
        const isKyc =
          err instanceof ApiError &&
          (err.status === 403 || err.code === "auth.forbidden") &&
          /kyc/i.test(err.message || "");
        if (isKyc) {
          setIsKycRequired(true);
        }
        setInitialError(formatApiError(err, t));
      });

    return () => {
      isCancelled = true;
      if (localCreatedUrl) {
        URL.revokeObjectURL(localCreatedUrl);
      }
      if (qrUrlRef.current && qrUrlRef.current === localCreatedUrl) {
        qrUrlRef.current = null;
      }
    };
  }, [dueId, reloadKey, t]);

  useEffect(() => {
    return () => {
      if (qrUrlRef.current) {
        URL.revokeObjectURL(qrUrlRef.current);
        qrUrlRef.current = null;
      }
    };
  }, []);

  const copy = async (label: string, value?: string) => {
    if (!value) return;
    await navigator.clipboard.writeText(value);
    setCopied(label);
    setTimeout(() => setCopied(null), 2000);
  };

  if (initialError && !pay) {
    if (isKycRequired) {
      return (
        <div className="p-4 rounded-[14px] bg-warning-tint/30 border border-warning/20 space-y-3">
          <div className="flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-warning shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="t-body font-semibold text-ink">
                {t("tenant.dashboard.kycRequiredTitle")}
              </p>
              <p className="t-body-sm text-ink-muted">
                {t("tenant.dashboard.kycRequiredDesc")}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowKycModal(true)}
            className="h-10 px-4 rounded-[10px] bg-accent text-accent-contrast t-body-sm font-semibold flex items-center gap-2 hover:opacity-95 transition"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>{t("kyc.card.title")}</span>
          </button>
          {showKycModal && (
            <TenantKYCCard
              isModal
              onClose={() => setShowKycModal(false)}
              onSuccess={() => {
                setShowKycModal(false);
                setReloadKey((k) => k + 1);
              }}
            />
          )}
        </div>
      );
    }
    return <p className="t-body-sm text-danger">{initialError}</p>;
  }
  if (!pay) return <Loader2 className="w-5 h-5 animate-spin text-ink-muted my-6 mx-auto" />;
  if (!pay.payable && gatewayState !== "PAID" && gatewayState !== "WAIVED") {
    if (pay.availability_status === "KYC_REQUIRED") {
      return (
        <div className="p-4 rounded-[14px] bg-warning-tint/30 border border-warning/20 space-y-3">
          <div className="flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-warning shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="t-body font-semibold text-ink">
                {t("tenant.dashboard.kycRequiredTitle")}
              </p>
              <p className="t-body-sm text-ink-muted">
                {t("tenant.dashboard.kycRequiredDesc")}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowKycModal(true)}
            className="h-10 px-4 rounded-[10px] bg-accent text-accent-contrast t-body-sm font-semibold flex items-center gap-2 hover:opacity-95 transition"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>{t("kyc.card.title")}</span>
          </button>
          {showKycModal && (
            <TenantKYCCard
              isModal
              onClose={() => setShowKycModal(false)}
              onSuccess={() => {
                setShowKycModal(false);
                setReloadKey((k) => k + 1);
              }}
            />
          )}
        </div>
      );
    }
    if (
      pay.availability_status === "GUARDIAN_CONSENT_REQUIRED" ||
      pay.availability_status === "AGE_VERIFICATION_REQUIRED" ||
      pay.availability_status === "TEMPORARILY_UNAVAILABLE"
    ) {
      const titleKey =
        pay.availability_status === "GUARDIAN_CONSENT_REQUIRED"
          ? "paypanel.guardianConsentTitle"
          : pay.availability_status === "AGE_VERIFICATION_REQUIRED"
            ? "paypanel.ageVerificationTitle"
            : "paypanel.temporarilyUnavailableTitle";
      const descKey =
        pay.availability_status === "GUARDIAN_CONSENT_REQUIRED"
          ? "paypanel.guardianConsentDesc"
          : pay.availability_status === "AGE_VERIFICATION_REQUIRED"
            ? "paypanel.ageVerificationDesc"
            : "paypanel.temporarilyUnavailableDesc";
      return (
        <div className="p-4 rounded-[14px] bg-warning-tint/30 border border-warning/20 space-y-2">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-warning shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="t-body font-semibold text-ink">
                {t(titleKey)}
              </p>
              <p className="t-body-sm text-ink-muted">
                {t(descKey)}
              </p>
            </div>
          </div>
        </div>
      );
    }
  }
  if (gatewayState === "WAIVED" || pay.availability_status === "WAIVED") {
    return (
      <div className="p-4 rounded-[14px] bg-surface border border-hairline space-y-2">
        <div className="flex items-center gap-2">
          <CheckCircle2 className="w-5 h-5 text-accent-text shrink-0" />
          <p className="t-h3 text-ink">{t("payreturn.waived")}</p>
        </div>
        <p className="t-body-sm text-ink-muted">{t("payreturn.waivedDesc")}</p>
      </div>
    );
  }
  if (!pay.payable || gatewayState === "PAID") {
    return (
      <div className="p-4 rounded-[14px] bg-success-tint border border-success/20 text-success space-y-3">
        <div className="flex items-center gap-2">
          <CheckCircle2 className="w-5 h-5 text-success shrink-0" />
          <p className="t-h3 text-success">{t("paypanel.alreadyPaidTitle")}</p>
        </div>
        <p className="t-body-sm text-ink-muted">
          {t("paypanel.alreadyPaidDesc")}
        </p>
      </div>
    );
  }

  // Submitted manual UTR
  if (submittedManual) {
    return (
      <div className="p-4 rounded-[14px] bg-success-tint border border-success/20 text-success space-y-3">
        <p className="t-h3">{t("paypanel.utrSubmitted")}</p>
        <p className="t-body-sm text-ink-muted">
          {t("paypanel.utrSubmittedDesc")}
        </p>
        <DuePaymentTimeline
          due={{
            id: dueId,
            due_code: pay.due_code,
            tenant_id: "",
            property_id: "",
            kind: "rent",
            amount: pay.amount_paise,
            original_amount: pay.amount_paise,
            period_start: "",
            period_end: "",
            due_date: new Date().toISOString(),
            status: "pending",
            created_at: "",
            updated_at: "",
          }}
          utrSubmitted
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Due Summary Card */}
      <div className="rounded-[14px] border border-hairline bg-bg p-4">
        <p className="t-caption text-ink-muted">{t("paypanel.amountToPay")}</p>
        <p className="t-amount-lg mt-1">{formatPaise(pay.amount_paise)}</p>
        {pay.note && (
          <div className="mt-3 flex items-center justify-between gap-2">
            <span className="t-caption text-ink-muted">{t("paypanel.dueCodeLabel")}</span>
            <span className="flex items-center gap-1">
              <span className="t-code font-medium">{pay.note}</span>
              <CopyButton value={pay.note} label={t("paypanel.copyDueCode")} />
            </span>
          </div>
        )}
      </div>

      {/* ── Cashfree Fallback Banner ─────────────────────────────── */}
      {pay.mode === "manual" && pay.fallback_reason === "missing_phone" && (
        <div className="p-3.5 rounded-[12px] bg-warning-tint/30 border border-warning/20 flex items-start gap-3">
          <Phone className="w-4 h-4 text-warning shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <p className="t-body-sm font-semibold text-warning">
              {t("paypanel.phoneRequiredTitle")}
            </p>
            <p className="t-caption text-ink-muted mt-0.5">
              {t("paypanel.phoneRequiredDesc")}
            </p>
            <Link
              to="/tenant/profile"
              className="inline-flex items-center gap-1 mt-2 text-xs font-semibold text-warning underline underline-offset-2"
            >
              {t("paypanel.updateProfile")}
            </Link>
          </div>
        </div>
      )}

      {pay.mode === "manual" && pay.fallback_reason === "gateway_down" && (
        <div className="p-3.5 rounded-[12px] bg-warning-tint/30 border border-warning/20 flex items-start gap-3">
          <AlertCircle className="w-4 h-4 text-warning shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <p className="t-body-sm font-semibold text-warning">
              {t("paypanel.gatewayDownTitle")}
            </p>
            <p className="t-caption text-ink-muted mt-0.5">
              {t("paypanel.gatewayDownDesc")}
            </p>
          </div>
        </div>
      )}
      {/* ──────────────────────────────────────────────────────────── */}

      {pay.mode === "cashfree" ? (
        <div className="space-y-4">
          {showFallbackForm ? (
            <div className="rounded-[14px] border border-hairline bg-surface p-4 space-y-3">
              <p className="t-h3">{t("paypanel.submitProof")}</p>
              <p className="t-caption text-ink-muted">
                {t("paypanel.submitProofDesc")}
              </p>
              <ProofUploadForm
                dueId={dueId}
                dueCode={pay.due_code}
                amountPaise={pay.amount_paise}
                onSuccess={() => {
                  setShowFallbackForm(false);
                  setSubmittedManual(true);
                }}
                onCancel={() => setShowFallbackForm(false)}
              />
            </div>
          ) : gatewayState === "CONFIRMING" || gatewayState === "CHECKING" ? (
            <div className="rounded-[14px] border border-hairline bg-surface p-4 space-y-4">
              <div className="flex items-center gap-3">
                <Loader2 className="w-6 h-6 animate-spin text-accent-text shrink-0" />
                <div>
                  <p className="t-h3 font-semibold text-ink">{t("paypanel.bankConfirming")}</p>
                  <p className="t-caption text-ink-muted mt-0.5">
                    {t("paypanel.bankConfirmingDesc")}
                  </p>
                </div>
              </div>

              <div className="pt-0.5">
                <DuePaymentTimeline
                  due={{
                    id: dueId,
                    due_code: pay.due_code,
                    tenant_id: "",
                    property_id: "",
                    kind: "rent",
                    amount: pay.amount_paise,
                    original_amount: pay.amount_paise,
                    period_start: "",
                    period_end: "",
                    due_date: new Date().toISOString(),
                    status: "pending",
                    created_at: "",
                    updated_at: "",
                  }}
                  mode="cashfree"
                  cashfreeStep="confirming"
                />
              </div>

              {/* Explicit re-check — helps when webhook is delayed */}
              <div className="pt-2 border-t border-hairline">
                <button
                  type="button"
                  onClick={checkAgain}
                  className="w-full h-11 rounded-[10px] border border-hairline bg-surface text-ink font-semibold t-body-sm flex items-center justify-center gap-2 hover:bg-bg transition"
                >
                  <RefreshCw className="w-4 h-4" />
                  {t("paypanel.alreadyPaidCheckNow")}
                </button>
              </div>
            </div>
          ) : gatewayState === "STILL_PENDING" ? (
            <div className="rounded-[14px] border border-hairline bg-surface p-4 space-y-4">
              <div className="flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-accent-text shrink-0 mt-0.5" />
                <div>
                  <p className="t-h3 font-semibold text-ink">{t("paypanel.bankDelayedTitle")}</p>
                  <p className="t-body-sm text-ink-muted mt-1">
                    {t("paypanel.bankDelayedDesc")}
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={checkAgain}
                  className="w-full h-12 rounded-[10px] bg-accent text-accent-contrast font-semibold t-body-sm flex items-center justify-center gap-2 hover:bg-accent/90 transition"
                >
                  <RefreshCw className="w-4 h-4" /> {t("paypanel.checkAgainBtn")}
                </button>
              </div>

              <p className="t-caption text-ink-muted text-center">
                {t("paypanel.autoUpdateNotice")}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <button
                type="button"
                disabled={gatewayState === "OPENING" || gatewayState === "CHECKOUT_OPEN"}
                onClick={startPayment}
                className="w-full h-12 rounded-[10px] bg-accent text-accent-contrast font-semibold flex items-center justify-center gap-2 hover:bg-accent/90 disabled:opacity-60 transition"
              >
                {gatewayState === "OPENING" ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" /> {t("paypanel.startingCheckout")}
                  </>
                ) : (
                  t("paypanel.payViaCashfree", { amount: formatPaise(pay.amount_paise) })
                )}
              </button>

              <div className="text-center">
                <button
                  type="button"
                  onClick={() => setShowFallbackForm(true)}
                  className="t-caption text-ink-muted hover:text-ink min-h-[44px] inline-flex items-center"
                >
                  {t("paypanel.paidNotShowing")}
                </button>
              </div>
            </div>
          )}

          {gatewayError && (
            <div className="p-3 rounded-[10px] bg-danger-tint text-danger t-body-sm flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{gatewayError}</span>
            </div>
          )}

          {/* Optional manual fallback form */}
          {showFallbackForm && (
            <div className="mt-4 p-4 rounded-[14px] border border-hairline bg-bg space-y-3">
              <div className="flex justify-between items-center">
                <p className="t-caption font-semibold text-ink">{t("paypanel.fallbackReceiptTitle")}</p>
                <button
                  type="button"
                  onClick={() => setShowFallbackForm(false)}
                  className="t-caption text-ink-muted hover:text-ink min-h-[44px] min-w-[44px] flex items-center justify-end"
                >
                  {t("common.cancel")}
                </button>
              </div>
              <p className="t-caption text-ink-muted">
                {t("paypanel.fallbackReceiptDesc")}
              </p>
              <ProofUploadForm
                dueId={dueId}
                dueCode={pay.due_code}
                amountPaise={pay.amount_paise}
                onSuccess={() => {
                  setSubmittedManual(true);
                  setShowFallbackForm(false);
                }}
              />
            </div>
          )}
        </div>
      ) : (
        /* Manual Mode (QR / UPI Intent / Fallback) */
        <div className="space-y-4">
          {pay.upi_link && (
            <a
              href={pay.upi_link}
              className="w-full h-12 rounded-[10px] bg-accent text-accent-contrast font-semibold flex items-center justify-center gap-2 hover:bg-accent/90 transition shadow-sm"
            >
              <ExternalLink className="w-4 h-4" />
              {t("paypanel.openUPIApp")} ({formatPaise(pay.amount_paise)})
            </a>
          )}

          {qrUrl && (
            <div className="bg-surface border border-hairline p-4 rounded-[14px] text-center space-y-3">
              <img src={qrUrl} alt="UPI QR" className="w-44 h-44 mx-auto bg-white rounded-[10px] p-2" />
              <div className="flex flex-wrap gap-2 justify-center">
                {pay.vpa && (
                  <button
                    type="button"
                    onClick={() => copy("vpa", pay.vpa)}
                    className="px-3 py-1.5 rounded-[10px] border border-hairline t-caption"
                  >
                    {copied === "vpa" ? <Check className="w-3.5 h-3.5 inline text-success" /> : <Copy className="w-3.5 h-3.5 inline" />}{" "}
                    {copied === "vpa" ? t("paypanel.copied") : t("paypanel.copyUPI")}
                  </button>
                )}
                <a href={qrUrl} download={`rent-${pay.due_code}.png`} className="px-3 py-1.5 rounded-[10px] border border-hairline t-caption">
                  <Download className="w-3.5 h-3.5 inline" /> {t("paypanel.downloadQR")}
                </a>
              </div>
            </div>
          )}

          <div className="rounded-[14px] border border-hairline bg-surface p-4">
            <p className="t-caption font-semibold text-ink mb-3">{t("paypanel.submitUTR")}</p>
            <ProofUploadForm
              dueId={dueId}
              dueCode={pay.due_code}
              amountPaise={pay.amount_paise}
              onSuccess={() => setSubmittedManual(true)}
            />
          </div>
        </div>
      )}

      {initialError && (
        <div className="p-3 rounded-[10px] bg-danger-tint text-danger t-body-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{initialError}</span>
        </div>
      )}
    </div>
  );
};

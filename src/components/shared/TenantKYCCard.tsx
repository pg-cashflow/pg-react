import React, { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ShieldCheck,
  Clock,
  AlertTriangle,
  FileText,
  Upload,
  QrCode,
  Loader2,
  CheckCircle2,
  Lock,
  X,
  ExternalLink,
} from "lucide-react";
import {
  getTenantKYCStatus,
  submitKYCConsent,
  initiateDigiLocker,
  verifySecureQR,
  uploadKYCDocument,
  revokeKYCConsent,
} from "@/api/kyc";
import { QUERY_KEYS } from "@/lib/queryKeys";
import { formatDate } from "@/lib/utils";
import { useLocale, formatKYCError } from "@/i18n";

export interface TenantKYCCardProps {
  isModal?: boolean;
  onClose?: () => void;
  onSuccess?: () => void;
  defaultTab?: "upload" | "qr" | "digilocker";
}

export const TenantKYCCard: React.FC<TenantKYCCardProps> = ({
  isModal,
  onClose,
  onSuccess,
  defaultTab,
}) => {
  const { t, locale } = useLocale();
  const queryClient = useQueryClient();
  // The tab the tenant picked (or the caller requested). Null means "use the best method".
  const [pickedTab, setActiveTab] = useState<"upload" | "qr" | "digilocker" | null>(
    defaultTab ?? null
  );

  // Form states
  const [qrInput, setQrInput] = useState("");
  const [consentChecked, setConsentChecked] = useState(false);
  const [consentRecorded, setConsentRecorded] = useState(false);
  const [selectedDocType, setSelectedDocType] = useState<
    "aadhaar" | "pan" | "passport" | "voter_id" | "driving_licence"
  >("aadhaar");
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [compressing, setCompressing] = useState(false);
  const [uiError, setUiError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [showRevokeConfirm, setShowRevokeConfirm] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: QUERY_KEYS.tenantKYCStatus,
    queryFn: getTenantKYCStatus,
  });

  useEffect(() => {
    if (data?.has_consent) {
      setConsentChecked(true);
      setConsentRecorded(true);
    }
  }, [data?.has_consent]);

  // Fail-closed: only treat DigiLocker as enabled when the server explicitly advertises it.
  const digiLockerEnabled = data?.methods?.digilocker === true;
  // DigiLocker is an automated fast path, voluntary under Indian regulations (KYC-ADR-01).
  // Default to digilocker if enabled, while offering Document Upload and Secure QR as voluntary alternate routes.
  const activeTab: "upload" | "qr" | "digilocker" =
    pickedTab === "digilocker" && !digiLockerEnabled
      ? "upload"
      : (pickedTab ?? (digiLockerEnabled ? "digilocker" : "upload"));

  const kyc = data?.verification;
  const isVerified = kyc?.status === "verified";
  const isPendingReview = kyc?.status === "pending_manual_review";
  const isRejected = kyc?.status === "rejected";
  const isRevoked = kyc?.status === "revoked";
  const failureReasonUpper = (kyc?.failure_reason ?? "").toUpperCase();
  const isDigiLockerExpired =
    kyc?.method === "digilocker" &&
    (kyc.status === "expired" ||
      (kyc.status === "failed" &&
        (failureReasonUpper === "LINK_EXPIRED" ||
          failureReasonUpper === "CONSENT_EXPIRED" ||
          failureReasonUpper === "CONSENT_WINDOW_EXPIRED")));

  const refreshKYC = () => {
    queryClient.invalidateQueries({ queryKey: QUERY_KEYS.tenantKYCStatus });
    queryClient.invalidateQueries({ queryKey: QUERY_KEYS.tenantProfile });
  };

  // Mutations
  const consentMutation = useMutation({
    mutationFn: () =>
      submitKYCConsent({
        purpose: "residency_verification_and_kyc",
        consent_version: "v1.0",
        locale,
      }),
  });

  const ensureConsent = async () => {
    if (data?.has_consent || consentRecorded) {
      return;
    }
    await consentMutation.mutateAsync();
    setConsentRecorded(true);
  };

  const digiLockerMutation = useMutation({
    mutationFn: async () => {
      setUiError(null);
      setSuccessMsg(null);
      await ensureConsent();
      return initiateDigiLocker();
    },
    onSuccess: (res) => {
      if (res?.redirect_url) {
        try {
          const parsed = new URL(res.redirect_url);
          if (parsed.protocol === "https:") {
            window.location.href = parsed.toString();
            return;
          }
        } catch {
          // Invalid redirect URL; fall through to error state.
        }
      }
      setUiError(t("kyc.digilocker.failed"));
    },
    onError: (err: unknown) => {
      setUiError(formatKYCError(err, t, "kyc.digilocker.failed"));
    },
  });

  const verifyQrMutation = useMutation({
    mutationFn: async (payload: string) => {
      setUiError(null);
      setSuccessMsg(null);
      await ensureConsent();
      return verifySecureQR(payload.trim());
    },
    onSuccess: (res) => {
      if (res && (res as any).status === "failed") {
        const reason = String((res as any).failure_reason ?? "").toUpperCase();
        if (reason === "LINK_EXPIRED" || reason === "CONSENT_EXPIRED" || reason === "CONSENT_WINDOW_EXPIRED") {
          setUiError(t("kyc.digilocker.expiredReturnDesc"));
        } else if (reason.includes("MINOR") || reason.includes("AGE")) {
          setUiError(t("paypanel.guardianConsentDesc"));
        } else {
          setUiError(t("error.kyc.qr_invalid"));
        }
        return;
      }
      setSuccessMsg(t("kyc.card.qrVerifiedSuccess"));
      setQrInput("");
      refreshKYC();
      onSuccess?.();
    },
    onError: (err: unknown) => {
      setUiError(formatKYCError(err, t, "kyc.card.unableToLoad"));
    },
  });

  const uploadMutation = useMutation({
    mutationFn: async (file: File) => {
      setUiError(null);
      setSuccessMsg(null);
      setUploadProgress(0);
      await ensureConsent();
      return uploadKYCDocument(file, {
        documentType: selectedDocType,
        onProgress: (percent) => setUploadProgress(percent),
      });
    },
    onSuccess: () => {
      setSuccessMsg(t("kyc.card.docSubmittedSuccess"));
      setUploadFile(null);
      setUploadProgress(null);
      refreshKYC();
      onSuccess?.();
    },
    onError: (err: unknown) => {
      setUploadProgress(null);
      setUiError(formatKYCError(err, t, "kyc.card.uploadFailed"));
    },
  });

  const revokeMutation = useMutation({
    mutationFn: revokeKYCConsent,
    onSuccess: () => {
      setShowRevokeConfirm(false);
      setConsentChecked(false);
      setConsentRecorded(false);
      setSuccessMsg(t("kyc.card.consentRevokedSuccess"));
      refreshKYC();
    },
    onError: (err: unknown) => {
      setUiError(err instanceof Error ? err.message : t("error.kyc.revocationFailed"));
    },
  });

  const compressImage = async (file: File, maxDim = 1600, quality = 0.85): Promise<File> => {
    if (!file.type.startsWith("image/") || file.type.includes("svg")) {
      return file;
    }

    // Modern async off-thread decoding via createImageBitmap & OffscreenCanvas
    if (typeof createImageBitmap === "function") {
      try {
        const bitmap = await createImageBitmap(file);
        let { width, height } = bitmap;
        if (width <= maxDim && height <= maxDim && file.size <= 2 * 1024 * 1024) {
          bitmap.close();
          return file;
        }
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        let blob: Blob | null = null;
        if (typeof OffscreenCanvas !== "undefined") {
          const offscreen = new OffscreenCanvas(width, height);
          const ctx = offscreen.getContext("2d");
          if (ctx) {
            ctx.drawImage(bitmap, 0, 0, width, height);
            bitmap.close();
            blob = await offscreen.convertToBlob({ type: "image/jpeg", quality });
          }
        }
        if (!blob) {
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.drawImage(bitmap, 0, 0, width, height);
            bitmap.close();
            blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", quality));
          } else {
            bitmap.close();
          }
        }
        if (blob) {
          return new File([blob], file.name.replace(/\.[^/.]+$/, ".jpg"), {
            type: "image/jpeg",
            lastModified: Date.now(),
          });
        }
      } catch {
        // Fall back to Image pipeline below on decoding error
      }
    }

    return new Promise((resolve) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(url);
        let { width, height } = img;
        if (width <= maxDim && height <= maxDim && file.size <= 2 * 1024 * 1024) {
          resolve(file);
          return;
        }
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(file);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              resolve(file);
              return;
            }
            const compressed = new File([blob], file.name.replace(/\.[^/.]+$/, ".jpg"), {
              type: "image/jpeg",
              lastModified: Date.now(),
            });
            resolve(compressed);
          },
          "image/jpeg",
          quality
        );
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve(file);
      };
      img.src = url;
    });
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Reset the input so selecting the same file again triggers onChange (C3-FE-06).
    e.target.value = "";
    if (!file) return;

    setUploadProgress(null);

    if (file.type.startsWith("image/")) {
      setCompressing(true);
      setUiError(null);
      try {
        const processed = await compressImage(file);
        if (processed.size > 5 * 1024 * 1024) {
          setUiError(t("kyc.card.docSizeExceeded"));
          setUploadFile(null);
          return;
        }
        setUploadFile(processed);
      } catch {
        if (file.size > 5 * 1024 * 1024) {
          setUiError(t("kyc.card.docSizeExceeded"));
          setUploadFile(null);
          return;
        }
        setUploadFile(file);
      } finally {
        setCompressing(false);
      }
    } else {
      if (file.size > 5 * 1024 * 1024) {
        setUiError(t("kyc.card.docSizeExceeded"));
        setUploadFile(null);
        return;
      }
      setUploadFile(file);
      setUiError(null);
    }
  };

  if (isLoading) {
    return (
      <section className="rounded-[14px] border border-hairline bg-surface p-4 flex items-center justify-center min-h-[140px]">
        <Loader2 className="w-5 h-5 animate-spin text-ink-muted" />
      </section>
    );
  }

  if (isError) {
    return (
      <section className="rounded-[14px] border border-hairline bg-surface p-4 space-y-2">
        <p className="t-body-sm text-danger">{t("kyc.card.unableToLoad")}</p>
        <button
          type="button"
          onClick={() => refetch()}
          className="t-caption font-semibold text-accent hover:underline"
        >
          {t("common.retry")}
        </button>
      </section>
    );
  }

  const content = (
    <section className={`rounded-[14px] ${isModal ? "" : "border border-hairline bg-surface p-4"} space-y-4`}>
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="p-2 rounded-xl bg-accent-tint text-accent">
            <Lock className="w-4 h-4" />
          </div>
          <div>
            <h2 className="t-h3">{t("kyc.card.title")}</h2>
            <p className="t-caption text-ink-muted">{t("kyc.card.subtitle")}</p>
          </div>
        </div>

        {isVerified && (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-success-tint text-success t-caption font-semibold">
            <ShieldCheck className="w-3.5 h-3.5" />
            {t("kyc.card.verifiedBadge")}
          </span>
        )}
        {isPendingReview && (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-warning-tint text-warning t-caption font-semibold">
            <Clock className="w-3.5 h-3.5" />
            {t("kyc.card.underReviewBadge")}
          </span>
        )}
        {isRejected && (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-danger-tint text-danger t-caption font-semibold">
            <AlertTriangle className="w-3.5 h-3.5" />
            {t("kyc.card.rejectedBadge")}
          </span>
        )}
      </div>

      {/* Verified View */}
      {isVerified && (
        <div className="rounded-[10px] bg-bg border border-hairline p-3.5 space-y-2.5">
          <div className="flex items-start justify-between">
            <div className="space-y-1">
              <span className="t-caption text-ink-faint block">{t("kyc.card.idRecord")}</span>
              <p className="t-code font-semibold text-ink">
                {kyc?.masked_uid ? `**** **** ${kyc.masked_uid}` : t("kyc.card.uidaiVerified")}
              </p>
            </div>
            <div className="text-right space-y-1">
              <span className="t-caption text-ink-faint block">{t("kyc.card.method")}</span>
              <span className="t-caption font-medium uppercase tracking-wider text-ink-muted">
                {kyc?.method === "digilocker"
                  ? t("kyc.card.methodDigiLocker")
                  : kyc?.method === "aadhaar_otp"
                  ? t("kyc.card.methodDirectOtp")
                  : kyc?.method === "ocr"
                  ? t("kyc.card.methodManual")
                  : t("kyc.card.methodQr")}
              </span>
            </div>
          </div>

          {kyc?.verified_at && (
            <div className="flex items-center justify-between pt-2 border-t border-hairline t-caption text-ink-muted">
              <span>{t("kyc.card.verifiedOn", { date: formatDate(kyc.verified_at) })}</span>
              <span className="flex items-center gap-1 text-success">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {t("kyc.card.dpdpCompliant")}
              </span>
            </div>
          )}

          <div className="pt-2 flex justify-end">
            <button
              type="button"
              onClick={() => setShowRevokeConfirm(true)}
              className="t-caption text-ink-faint hover:text-danger transition"
            >
              {t("kyc.card.revokePrivacy")}
            </button>
          </div>
        </div>
      )}

      {/* Pending Manual Review View */}
      {isPendingReview && (
        <div className="rounded-[10px] bg-warning-tint/30 border border-warning/20 p-3.5 space-y-2">
          <div className="flex items-center gap-2 text-warning">
            <Clock className="w-4 h-4 shrink-0" />
            <h3 className="t-body font-semibold">{t("kyc.card.pendingTitle")}</h3>
          </div>
          <p className="t-caption text-ink-muted leading-relaxed">
            {t("kyc.card.pendingDesc")}
          </p>
          {kyc?.created_at && (
            <p className="t-caption text-ink-faint">{t("kyc.card.submittedOn", { date: formatDate(kyc.created_at) })}</p>
          )}
        </div>
      )}

      {/* Revoked View (C3-FE-08) */}
      {isRevoked && (
        <div className="rounded-[10px] bg-warning-tint/30 border border-warning/30 p-3.5 space-y-2">
          <div className="flex items-center gap-2 text-warning">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <h3 className="t-body font-semibold">{t("kyc.digilocker.revokedReturnTitle")}</h3>
          </div>
          <p className="t-caption text-ink-muted">
            {t("kyc.digilocker.revokedReturnDesc")}
          </p>
        </div>
      )}

      {/* Rejected View */}
      {isRejected && (
        <div className="rounded-[10px] bg-danger-tint/30 border border-danger/20 p-3.5 space-y-2">
          <div className="flex items-center gap-2 text-danger">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <h3 className="t-body font-semibold">{t("kyc.card.rejectedTitle")}</h3>
          </div>
          {kyc?.rejection_reason && (
            <p className="t-body-sm text-ink font-medium bg-bg/80 p-2.5 rounded-lg border border-hairline">
              {t("kyc.card.rejectionReason", { reason: kyc.rejection_reason })}
            </p>
          )}
          <p className="t-caption text-ink-muted">
            {t("kyc.card.rejectedHelp")}
          </p>
        </div>
      )}

      {/* Action View: Unverified or Rejected */}
      {(!isVerified && !isPendingReview) && (
        <div className="space-y-3 pt-1">
          {/* Verification Options: Document Upload (fallback OCR), Secure QR (fallback), DigiLocker (primary when enabled) */}
          <div className={`grid ${digiLockerEnabled ? "grid-cols-3" : "grid-cols-2"} gap-1.5 sm:gap-2`}>
            {digiLockerEnabled && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab("digilocker");
                  setUiError(null);
                }}
                className={`py-2 px-2 rounded-xl t-caption font-semibold flex items-center justify-center gap-1.5 transition border ${
                  activeTab === "digilocker"
                    ? "bg-accent text-accent-contrast border-accent shadow-sm"
                    : "bg-surface text-ink border-hairline hover:bg-hairline/20"
                }`}
              >
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span className="truncate">{t("kyc.card.tabDigiLocker")}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setActiveTab("upload");
                setUiError(null);
              }}
              className={`py-2 px-2 rounded-xl t-caption font-semibold flex items-center justify-center gap-1.5 transition border ${
                activeTab === "upload"
                  ? "bg-accent text-accent-contrast border-accent shadow-sm"
                  : "bg-surface text-ink border-hairline hover:bg-hairline/20"
              }`}
            >
              <Upload className="w-4 h-4 shrink-0" />
              <span className="truncate">{t("kyc.card.tabUpload")}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab("qr");
                setUiError(null);
              }}
              className={`py-2 px-2 rounded-xl t-caption font-semibold flex items-center justify-center gap-1.5 transition border ${
                activeTab === "qr"
                  ? "bg-accent text-accent-contrast border-accent shadow-sm"
                  : "bg-surface text-ink border-hairline hover:bg-hairline/20"
              }`}
            >
              <QrCode className="w-4 h-4 shrink-0" />
              <span className="truncate">{t("kyc.card.tabQr")}</span>
            </button>
          </div>

          {/* Tab 1: Manual Upload (Primary Document Upload / OCR) */}
          {activeTab === "upload" && (
            <div className="space-y-3 rounded-xl border border-hairline bg-bg p-3.5">
              <div>
                <span className="t-caption font-semibold text-ink flex items-center gap-1">
                  <FileText className="w-4 h-4 text-ink-muted" />
                  {t("kyc.card.uploadHeading")}
                </span>
                <p className="t-caption text-ink-muted mt-0.5">
                  {t("kyc.card.uploadSubtitle")}
                </p>
              </div>

              <div className="p-2.5 rounded-lg bg-accent-tint/40 border border-accent/20 flex items-start gap-2 text-ink-muted t-caption">
                <Clock className="w-4 h-4 text-accent shrink-0 mt-0.5" />
                <span>
                  {t("tenant.dashboard.kycReviewDesc")}
                </span>
              </div>

              {/* Document Type Selector (Voluntary Non-Aadhaar Route per Aadhaar Act) */}
              <div className="space-y-1.5">
                <span className="t-caption font-semibold text-ink block text-xs">
                  {t("kyc.card.documentType")}
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  {[
                    { id: "aadhaar", label: t("kyc.document.aadhaar") },
                    { id: "pan", label: t("kyc.document.pan") },
                    { id: "passport", label: t("kyc.document.passport") },
                    { id: "voter_id", label: t("kyc.document.voterId") },
                    { id: "driving_licence", label: t("kyc.document.drivingLicence") },
                  ].map((doc) => (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => setSelectedDocType(doc.id as any)}
                      className={`px-2 py-1.5 rounded-lg border t-caption text-center font-medium transition text-xs ${
                        selectedDocType === doc.id
                          ? "bg-accent-tint text-accent border-accent font-semibold"
                          : "bg-surface text-ink-muted border-hairline hover:bg-hairline/20"
                      }`}
                    >
                      {doc.label}
                    </button>
                  ))}
                </div>
                <p className="t-micro text-ink-faint leading-tight">
                  {t("kyc.card.aadhaarVoluntaryNotice")}
                </p>
              </div>

              <div className="border border-dashed border-hairline rounded-xl p-3 flex items-center justify-between">
                <div className="flex items-center gap-2 text-ink truncate min-w-0 pr-2">
                  <Upload className="w-4 h-4 text-ink-muted shrink-0" />
                  <span className="t-caption text-ink-muted truncate">
                    {compressing
                      ? t("kyc.card.optimizingImage")
                      : uploadFile
                      ? uploadFile.name
                      : t("kyc.card.chooseDoc")}
                  </span>
                </div>
                <label className="px-3 py-1.5 rounded-lg bg-surface border border-hairline text-ink t-caption font-semibold cursor-pointer shrink-0 hover:bg-surface/80 transition">
                  {uploadFile ? t("kyc.card.change") : t("kyc.card.browse")}
                  <input
                    type="file"
                    accept=".pdf,application/pdf,.jpg,.jpeg,image/jpeg,.png,image/png"
                    capture="environment"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </label>
              </div>

              {uploadMutation.isPending && uploadProgress !== null && (
                <div
                  className="space-y-1.5 pt-1"
                  role="progressbar"
                  aria-valuenow={uploadProgress}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <div className="flex items-center justify-between t-caption text-ink-muted">
                    <span>{t("kyc.card.uploadingProgress", { percent: uploadProgress })}</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-surface border border-hairline overflow-hidden">
                    <div
                      className="h-full bg-accent transition-all duration-150 ease-out"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                </div>
              )}

              <button
                type="button"
                disabled={!uploadFile || !consentChecked || uploadMutation.isPending || compressing}
                onClick={() => uploadFile && uploadMutation.mutate(uploadFile)}
                className="w-full h-11 rounded-[10px] bg-accent text-accent-contrast t-body-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-50 transition"
              >
                {uploadMutation.isPending || compressing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>
                      {compressing
                        ? t("kyc.card.optimizingImage")
                        : uploadProgress !== null
                        ? `${uploadProgress}%`
                        : t("kyc.card.submitReviewBtn")}
                    </span>
                  </>
                ) : (
                  t("kyc.card.submitReviewBtn")
                )}
              </button>
            </div>
          )}

          {/* Tab 2: Offline Secure QR */}
          {activeTab === "qr" && (
            <div className="space-y-3 rounded-xl border border-hairline bg-bg p-3.5">
              <div>
                <span className="t-caption font-semibold text-ink flex items-center gap-1">
                  <QrCode className="w-4 h-4 text-accent" />
                  {t("kyc.card.qrHeading")}
                </span>
                <p className="t-caption text-ink-muted mt-0.5">
                  {t("kyc.card.qrSubtitle")}
                </p>
              </div>

              <div className="space-y-2">
                <textarea
                  rows={3}
                  value={qrInput}
                  onChange={(e) => setQrInput(e.target.value)}
                  placeholder={t("kyc.card.qrInputPlaceholder")}
                  className="w-full p-2.5 rounded-[10px] border border-hairline bg-surface t-code text-xs text-ink placeholder:text-ink-faint focus:outline-none focus:ring-1 focus:ring-accent resize-none"
                />
                <p className="t-caption text-ink-faint">
                  {t("kyc.card.qrHelp")}
                </p>
                <button
                  type="button"
                  disabled={
                    !qrInput.trim() ||
                    !consentChecked ||
                    verifyQrMutation.isPending
                  }
                  onClick={() => verifyQrMutation.mutate(qrInput)}
                  className="w-full h-11 rounded-[10px] bg-accent text-accent-contrast t-body-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-50 transition"
                >
                  {verifyQrMutation.isPending ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    t("kyc.card.qrVerifyBtn")
                  )}
                </button>
              </div>
            </div>
          )}

          {/* Tab: DigiLocker (primary verification method when enabled) */}
          {activeTab === "digilocker" && digiLockerEnabled && (
            <div className="space-y-3 rounded-xl border border-hairline bg-bg p-3.5">
              <div>
                <span className="t-caption font-semibold text-ink flex items-center gap-1">
                  <ShieldCheck className="w-4 h-4 text-accent" />
                  {t("kyc.digilocker.heading")}
                </span>
                <p className="t-caption text-ink-muted mt-0.5">
                  {t("kyc.digilocker.description")}
                </p>
              </div>

              <div className="p-3 rounded-lg bg-surface border border-hairline space-y-2">
                <div className="flex items-center gap-2 text-ink t-caption font-medium">
                  <CheckCircle2 className="w-4 h-4 text-success shrink-0" />
                  <span>{t("kyc.digilocker.featureInstant")}</span>
                </div>
                <div className="flex items-center gap-2 text-ink t-caption font-medium">
                  <CheckCircle2 className="w-4 h-4 text-success shrink-0" />
                  <span>{t("kyc.digilocker.featureOfficial")}</span>
                </div>
                <div className="flex items-start gap-2 text-ink-muted t-caption">
                  <Clock className="w-4 h-4 text-accent shrink-0 mt-0.5" />
                  <span>{t("kyc.digilocker.expiryNotice")}</span>
                </div>
              </div>

              {isDigiLockerExpired && (
                <div className="p-3 rounded-lg border border-warning/30 bg-warning-tint/30 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-warning shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <p className="t-caption font-semibold text-warning">{t("kyc.digilocker.sessionExpiredTitle")}</p>
                    <p className="t-caption text-ink-muted">{t("kyc.digilocker.sessionExpiredDesc")}</p>
                  </div>
                </div>
              )}

              <p className="t-micro text-ink-faint text-center">
                {t("kyc.digilocker.aadhaarLinkedNotice")}
              </p>

              <p className="t-micro text-ink-faint text-center">
                {t("kyc.digilocker.voluntaryNotice")}
              </p>

              <button
                type="button"
                disabled={!consentChecked || digiLockerMutation.isPending}
                onClick={() => digiLockerMutation.mutate()}
                className="w-full h-11 rounded-[10px] bg-accent text-accent-contrast t-body-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-50 transition"
              >
                {digiLockerMutation.isPending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <>
                    <ExternalLink className="w-4 h-4" />
                    <span>{isDigiLockerExpired ? t("kyc.digilocker.startNewSession") : t("kyc.digilocker.button")}</span>
                  </>
                )}
              </button>
            </div>
          )}

          {/* DPDP Consent Checkbox */}
          <label className="flex items-start gap-2 pt-1 cursor-pointer">
            <input
              type="checkbox"
              checked={consentChecked}
              onChange={(e) => setConsentChecked(e.target.checked)}
              className="mt-0.5 rounded border-hairline text-accent focus:ring-accent"
            />
            <span className="t-caption text-ink-muted leading-tight">
              {t("kyc.card.consentText")}
            </span>
          </label>
        </div>
      )}

      {/* Messages */}
      {uiError && (
        <div className="rounded-xl border border-danger/30 bg-danger-tint/20 p-3 space-y-2 text-left">
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-danger shrink-0 mt-0.5" />
            <div className="space-y-1 flex-1">
              <p className="t-caption font-semibold text-danger">{uiError}</p>
            </div>
          </div>
        </div>
      )}
      {successMsg && <p className="t-caption text-success font-medium">{successMsg}</p>}

      {/* Revocation Modal */}
      {showRevokeConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-surface border border-hairline rounded-2xl p-5 max-w-sm w-full space-y-3">
            <h3 className="t-h3 text-danger">{t("kyc.card.revokeTitle")}</h3>
            <p className="t-body-sm text-ink-muted">
              {t("kyc.card.revokeDesc")}
            </p>
            <div className="flex gap-2 justify-end pt-2">
              <button
                type="button"
                onClick={() => setShowRevokeConfirm(false)}
                className="h-10 px-3 rounded-[10px] border border-hairline t-caption font-semibold"
              >
                {t("common.cancel")}
              </button>
              <button
                type="button"
                disabled={revokeMutation.isPending}
                onClick={() => revokeMutation.mutate()}
                className="h-10 px-4 rounded-[10px] bg-danger text-danger-contrast t-caption font-semibold flex items-center gap-1.5"
              >
                {revokeMutation.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : t("kyc.card.revokeBtn")}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );

  if (isModal) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
        <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl bg-surface border border-hairline p-5 sm:p-6 shadow-2xl relative space-y-4">
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="absolute top-4 right-4 p-2 rounded-xl text-ink-muted hover:text-ink hover:bg-hairline/20 transition z-10"
              aria-label={t("common.close")}
            >
              <X className="w-5 h-5" />
            </button>
          )}
          {content}
        </div>
      </div>
    );
  }

  return content;
};

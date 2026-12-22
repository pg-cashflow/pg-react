import React, { useEffect, useState } from "react";
import { Copy, Check, ExternalLink, QrCode, Loader2, MessageCircle } from "lucide-react";
import { useLocale } from "@/i18n";
import { Dialog } from "@/components/shared/Dialog";

interface QRModalProps {
  paymentUrl?: string;
  qrImageUrl?: string;
  waMe?: string;
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  isLoading?: boolean;
}

export const QRModal: React.FC<QRModalProps> = ({
  paymentUrl,
  qrImageUrl,
  waMe,
  isOpen,
  onClose,
  title,
  isLoading = false,
}) => {
  const { t } = useLocale();
  const modalTitle = title || t("qrmodal.title");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen) setCopied(false);
  }, [isOpen]);

  if (!isOpen) return null;

  const handleCopy = async () => {
    if (!paymentUrl) return;
    try {
      await navigator.clipboard.writeText(paymentUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error("Failed to copy link", err);
    }
  };

  return (
    <Dialog
      open={isOpen}
      onClose={onClose}
      title={modalTitle}
      size="sm"
      closeLabel={t("common.close")}
      dismissLabel={t("common.close")}
    >
      <div className="flex items-center gap-2 mb-3">
        <div className="p-2 rounded-[10px] bg-accent-tint text-accent-text">
          <QrCode className="w-5 h-5" aria-hidden />
        </div>
        <p className="t-caption text-ink-muted">
          {t("qrmodal.scanInstructions")}
        </p>
      </div>

      <div className="bg-surface border border-hairline p-3 rounded-[10px] flex items-center justify-center mx-auto my-3 max-w-[240px] min-h-[240px]">
        {isLoading ? (
          <Loader2 className="w-8 h-8 animate-spin text-ink-muted" aria-hidden />
        ) : qrImageUrl ? (
          <img src={qrImageUrl} alt="Payment QR Code" className="w-48 h-48 rounded" />
        ) : (
          <p className="t-caption text-ink-muted text-center px-2">{t("qrmodal.qrUnavailable")}</p>
        )}
      </div>

      {paymentUrl && (
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2 p-2 rounded-[10px] bg-surface-muted border border-hairline t-caption font-mono text-ink break-all select-all">
            <span className="truncate flex-1">{paymentUrl}</span>
            <button
              type="button"
              onClick={handleCopy}
              className="p-1.5 rounded-md hover:bg-surface text-ink hover:text-accent-text transition flex-shrink-0"
              aria-label={t("qrmodal.copyLink")}
              title={t("qrmodal.copyLink")}
            >
              {copied ? <Check className="w-4 h-4 text-success" aria-hidden /> : <Copy className="w-4 h-4" aria-hidden />}
            </button>
          </div>

          <a
            href={paymentUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 w-full min-h-[44px] py-2.5 px-4 rounded-[10px] bg-accent text-accent-contrast font-medium t-body hover:bg-accent-pressed transition"
          >
            {t("qrmodal.openPaymentPage")}
            <ExternalLink className="w-4 h-4" aria-hidden />
          </a>

          {waMe && (
            <a
              href={waMe}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 w-full min-h-[44px] py-2.5 px-4 rounded-[10px] bg-success-tint border border-success/30 text-success font-medium t-body hover:opacity-90 transition"
            >
              {t("qrmodal.shareWhatsapp")}
              <MessageCircle className="w-4 h-4" aria-hidden />
            </a>
          )}
        </div>
      )}
    </Dialog>
  );
};

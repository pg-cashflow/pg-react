import React, { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  RefreshCw,
  ShieldAlert,
  X,
} from "lucide-react";
import {
  issueOwnerManagerMfaBootstrap,
  type OwnerManagerMfaBootstrapResponse,
} from "@/api/gamification";
import { useLocale } from "@/i18n";
import { formatDateTime } from "@/lib/utils";

export interface ManagerMfaBootstrapModalProps {
  manager: { id: string; phone: string } | null;
  propertyId: string;
  onClose: () => void;
}

export const ManagerMfaBootstrapModal: React.FC<ManagerMfaBootstrapModalProps> = ({
  manager,
  propertyId,
  onClose,
}) => {
  const { locale } = useLocale();
  const [issued, setIssued] = useState<OwnerManagerMfaBootstrapResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uncertainOutcome, setUncertainOutcome] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [copied, setCopied] = useState(false);

  const prevPropertyRef = useRef(propertyId);
  const requestSeqRef = useRef(0);

  const clearEphemeralState = () => {
    setIssued(null);
    setError(null);
    setUncertainOutcome(false);
    setRevealed(false);
    setCopied(false);
    setLoading(false);
  };

  // Clear all sensitive state on unmount.
  useEffect(() => {
    return () => {
      requestSeqRef.current += 1;
      clearEphemeralState();
    };
  }, []);

  // Immediately clear and close if the active property changes.
  useEffect(() => {
    if (prevPropertyRef.current !== propertyId) {
      prevPropertyRef.current = propertyId;
      requestSeqRef.current += 1;
      clearEphemeralState();
      if (manager) {
        onClose();
      }
    }
  }, [propertyId, manager, onClose]);

  const requestToken = async (targetManagerId: string, targetPropertyId: string) => {
    const seq = ++requestSeqRef.current;
    setLoading(true);
    setError(null);
    setUncertainOutcome(false);
    setIssued(null);
    setRevealed(false);
    setCopied(false);

    try {
      const res = await issueOwnerManagerMfaBootstrap(targetPropertyId, targetManagerId);
      if (requestSeqRef.current !== seq) {
        return;
      }
      setIssued(res);
    } catch (err) {
      if (requestSeqRef.current !== seq) {
        return;
      }
      const message = err instanceof Error ? err.message : "Failed to issue bootstrap token";
      const isNetworkOrTimeout =
        err instanceof TypeError ||
        /network|timeout|aborted|fetch/i.test(message);
      setUncertainOutcome(isNetworkOrTimeout);
      setError(
        isNetworkOrTimeout
          ? "Request timed out or failed before a response was received. The token may have been issued on the server; do not assume it failed. Use Reissue Token to revoke any prior unconsumed token and generate a new one."
          : message
      );
    } finally {
      if (requestSeqRef.current === seq) {
        setLoading(false);
      }
    }
  };

  // Trigger exactly one issuance when opened for a manager; never auto-retry.
  const managerId = manager?.id ?? null;
  useEffect(() => {
    if (!managerId || !propertyId) {
      clearEphemeralState();
      return;
    }
    void requestToken(managerId, propertyId);
  }, [managerId, propertyId]);

  if (!manager) {
    return null;
  }

  const handleClose = () => {
    requestSeqRef.current += 1;
    clearEphemeralState();
    onClose();
  };

  const handleCopy = async () => {
    if (!issued?.bootstrap_token || !navigator.clipboard?.writeText) {
      return;
    }
    await navigator.clipboard.writeText(issued.bootstrap_token);
    setCopied(true);
  };

  const expiresLabel = issued?.expires_at
    ? formatDateTime(issued.expires_at, locale)
    : "";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="mfa-bootstrap-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
    >
      <div className="w-full max-w-md rounded-2xl border border-hairline bg-surface p-5 shadow-xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <KeyRound className="w-5 h-5 text-accent" />
            <div>
              <h3 id="mfa-bootstrap-modal-title" className="text-sm font-semibold text-ink">
                Manager MFA Enrollment Token
              </h3>
              <p className="t-micro text-ink-muted font-mono">{manager.phone}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close"
            className="p-1 rounded-lg text-ink-muted hover:text-ink hover:bg-bg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {loading && (
          <div className="py-6 flex flex-col items-center justify-center gap-2 text-xs text-ink-muted">
            <Loader2 className="w-5 h-5 animate-spin text-accent" />
            <span>Issuing single-use enrollment token…</span>
          </div>
        )}

        {!loading && error && (
          <div className="space-y-3">
            <div className="p-3 rounded-xl bg-danger-tint border border-danger/20 text-danger text-xs flex items-start gap-2">
              {uncertainOutcome ? (
                <ShieldAlert className="w-4 h-4 flex-shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
              )}
              <span>{error}</span>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={handleClose}
                className="px-3 py-2 rounded-xl border border-hairline text-xs font-semibold text-ink hover:bg-bg"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => void requestToken(manager.id, propertyId)}
                className="px-3 py-2 rounded-xl bg-accent text-accent-contrast text-xs font-semibold flex items-center gap-1.5 hover:bg-accent/90"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Reissue Token
              </button>
            </div>
          </div>
        )}

        {!loading && issued && (
          <div className="space-y-3">
            <div className="p-3 rounded-xl border border-hairline bg-bg space-y-2">
              <div className="flex items-center justify-between">
                <span className="t-micro font-semibold text-ink-muted uppercase tracking-wide">
                  Single-Use Bootstrap Token
                </span>
                <button
                  type="button"
                  onClick={() => setRevealed((v) => !v)}
                  className="t-micro font-semibold text-accent flex items-center gap-1 hover:underline"
                >
                  {revealed ? (
                    <>
                      <EyeOff className="w-3 h-3" /> Hide
                    </>
                  ) : (
                    <>
                      <Eye className="w-3 h-3" /> Reveal
                    </>
                  )}
                </button>
              </div>
              <div
                data-testid="mfa-bootstrap-token-value"
                className="font-mono text-sm font-semibold text-ink break-all select-all"
              >
                {revealed ? issued.bootstrap_token : "••••••••••••••••••••••••"}
              </div>
              <div className="t-micro text-ink-muted">
                Expires at: <span className="font-semibold text-ink">{expiresLabel}</span> (Single use)
              </div>
            </div>

            <p className="t-micro text-ink-muted leading-relaxed">
              Share this token securely with the manager so they can complete TOTP enrollment.
              This token is shown once and cannot be recovered after closing. Closing clears it
              from app memory (your device clipboard is managed by your OS).
            </p>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={handleCopy}
                className="px-3 py-2 rounded-xl border border-hairline text-xs font-semibold text-ink flex items-center gap-1.5 hover:bg-bg"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-success" /> Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" /> Copy token
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleClose}
                className="px-4 py-2 rounded-xl bg-accent text-accent-contrast text-xs font-semibold hover:bg-accent/90"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

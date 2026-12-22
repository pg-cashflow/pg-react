import React, { useState } from "react";
import { ShieldCheck, KeyRound, AlertCircle, Loader2, LogOut } from "lucide-react";
import {
  beginMfaEnroll,
  confirmMfaEnroll,
  verifyMfaTotp,
  verifyMfaRecovery,
} from "@/api/auth";
import { useAuth } from "@/auth/context";

export const MfaChallengePanel: React.FC = () => {
  const { mfaEnrolled, completeMfaElevation, logout, user } = useAuth();
  const [mode, setMode] = useState<"totp" | "recovery" | "enroll">(() =>
    mfaEnrolled === false ? "enroll" : "totp"
  );
  const [code, setCode] = useState("");
  const [recoveryCode, setRecoveryCode] = useState("");
  const [bootstrapToken, setBootstrapToken] = useState("");
  const [enrollSecret, setEnrollSecret] = useState<string | null>(null);
  const [enrollUri, setEnrollUri] = useState<string | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [pendingToken, setPendingToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const effectiveMode = mfaEnrolled === false ? "enroll" : mode;

  const handleVerifyTotp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || loading) return;
    try {
      setLoading(true);
      setError(null);
      const res = await verifyMfaTotp(code.trim());
      completeMfaElevation(res.token, res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid TOTP code");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recoveryCode.trim() || loading) return;
    try {
      setLoading(true);
      setError(null);
      const res = await verifyMfaRecovery(recoveryCode.trim());
      completeMfaElevation(res.token, res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid recovery code");
    } finally {
      setLoading(false);
    }
  };

  const handleBeginEnroll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bootstrapToken.trim() || loading) return;
    try {
      setLoading(true);
      setError(null);
      const res = await beginMfaEnroll(bootstrapToken.trim());
      setEnrollSecret(res.secret);
      setEnrollUri(res.otpauth_uri);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start MFA enrollment");
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmEnroll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || loading) return;
    try {
      setLoading(true);
      setError(null);
      const res = await confirmMfaEnroll(code.trim());
      if (res.recovery_codes && res.recovery_codes.length > 0) {
        setRecoveryCodes(res.recovery_codes);
        setPendingToken(res.token);
      } else {
        completeMfaElevation(res.token, res.user);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid authenticator code");
    } finally {
      setLoading(false);
    }
  };

  if (recoveryCodes && pendingToken && user) {
    return (
      <div className="space-y-4">
        <div className="flex items-center gap-2 text-ink font-semibold text-sm">
          <KeyRound className="w-4 h-4 text-accent" />
          <span>Save your single-use recovery codes</span>
        </div>
        <p className="text-xs text-ink-muted">
          Store these codes in a safe place. Each code can be used once if you lose access to your authenticator app.
        </p>
        <div className="grid grid-cols-2 gap-2 p-3 rounded-xl bg-surface-muted border border-border-control font-mono text-xs">
          {recoveryCodes.map((rc) => (
            <div key={rc} className="px-2 py-1 rounded bg-surface border border-hairline text-center">
              {rc}
            </div>
          ))}
        </div>
        <button
          type="button"
          onClick={() => completeMfaElevation(pendingToken, user)}
          className="w-full py-2.5 rounded-xl bg-accent text-accent-contrast text-sm font-medium"
        >
          I have saved these codes — Continue
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-ink font-semibold text-sm">
          <ShieldCheck className="w-4 h-4 text-accent" />
          <span>
            {effectiveMode === "enroll"
              ? "Set up Authenticator (TOTP)"
              : effectiveMode === "recovery"
                ? "Use Recovery Code"
                : "Two-Factor Verification"}
          </span>
        </div>
        <button
          type="button"
          onClick={logout}
          className="inline-flex items-center gap-1 text-xs text-ink-muted hover:text-ink"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign out
        </button>
      </div>

      {error && (
        <div role="alert" className="p-3 rounded-xl bg-danger-tint border border-danger/20 text-danger text-xs flex items-start gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" aria-hidden />
          <span>{error}</span>
        </div>
      )}

      {effectiveMode === "enroll" && !enrollSecret && (
        <form onSubmit={handleBeginEnroll} className="space-y-3">
          <p className="text-xs text-ink-muted">
            Enter the single-use enrollment bootstrap token issued by your administrator or property owner.
          </p>
          <input
            type="password"
            value={bootstrapToken}
            onChange={(e) => setBootstrapToken(e.target.value)}
            placeholder="Enrollment bootstrap token"
            aria-label="Enrollment bootstrap token"
            className="w-full px-3 py-2 rounded-xl border border-border-control bg-surface-muted text-sm"
            required
          />
          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded-xl bg-accent text-accent-contrast text-sm font-medium flex items-center justify-center gap-2"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            Start TOTP Setup
          </button>
        </form>
      )}

      {effectiveMode === "enroll" && enrollSecret && (
        <form onSubmit={handleConfirmEnroll} className="space-y-3">
          <p className="text-xs text-ink-muted">
            Add this secret key to your authenticator app, then enter the 6-digit code to activate MFA.
          </p>
          <div className="p-3 rounded-xl bg-surface-muted border border-border-control text-xs space-y-1 break-all">
            <div className="font-mono font-semibold">{enrollSecret}</div>
            {enrollUri && <div className="text-ink-muted t-micro">{enrollUri}</div>}
          </div>
          <input
            type="text"
            inputMode="numeric"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="6-digit authenticator code"
            aria-label="6-digit authenticator code"
            className="w-full px-3 py-2 rounded-xl border border-border-control bg-surface-muted text-sm tracking-widest text-center font-mono"
            required
          />
          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded-xl bg-accent text-accent-contrast text-sm font-medium flex items-center justify-center gap-2"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            Confirm &amp; Activate MFA
          </button>
        </form>
      )}

      {effectiveMode === "totp" && (
        <form onSubmit={handleVerifyTotp} className="space-y-3">
          <p className="text-xs text-ink-muted">
            Enter the 6-digit code from your authenticator app to unlock your privileged session.
          </p>
          <input
            type="text"
            inputMode="numeric"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="000000"
            aria-label="6-digit verification code"
            className="w-full px-3 py-2 rounded-xl border border-border-control bg-surface-muted text-sm tracking-widest text-center font-mono"
            required
          />
          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded-xl bg-accent text-accent-contrast text-sm font-medium flex items-center justify-center gap-2"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            Verify Code
          </button>
          <button
            type="button"
            onClick={() => {
              setError(null);
              setMode("recovery");
            }}
            className="w-full text-xs text-ink-muted hover:text-ink underline"
          >
            Lost authenticator? Use a single-use recovery code
          </button>
        </form>
      )}

      {effectiveMode === "recovery" && (
        <form onSubmit={handleVerifyRecovery} className="space-y-3">
          <p className="text-xs text-ink-muted">
            Enter one of your single-use recovery codes (e.g. ABCD-EFGH).
          </p>
          <input
            type="text"
            value={recoveryCode}
            onChange={(e) => setRecoveryCode(e.target.value)}
            placeholder="ABCD-EFGH"
            aria-label="Single-use recovery code"
            className="w-full px-3 py-2 rounded-xl border border-border-control bg-surface-muted text-sm text-center font-mono uppercase"
            required
          />
          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded-xl bg-accent text-accent-contrast text-sm font-medium flex items-center justify-center gap-2"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            Verify Recovery Code
          </button>
          <button
            type="button"
            onClick={() => {
              setError(null);
              setMode("totp");
            }}
            className="w-full text-xs text-ink-muted hover:text-ink underline"
          >
            Back to authenticator code
          </button>
        </form>
      )}
    </div>
  );
};

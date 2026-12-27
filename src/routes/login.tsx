import React, { useState, useEffect } from "react";
import { useAuth } from "@/auth/context";
import { getInviteCode, setInviteCode } from "@/auth/storage";
import { Building2, ArrowRight, Phone, AlertCircle, Loader2, Sparkles, X } from "lucide-react";
import { ThemeToggle } from "@/components/common/ThemeToggle";
import AuthLayout from "@/components/layout/AuthLayout";
import { useLocale, formatAuthFlowError } from "@/i18n";
import { OtpInput } from "@/components/shared/OtpInput";
import { MfaChallengePanel } from "@/components/auth/MfaChallengePanel";
import { isEmbeddedWebView } from "@/auth/firebaseGoogle";

const GoogleMark: React.FC = () => (
  <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.46a5.52 5.52 0 0 1-2.4 3.62v3.01h3.88c2.26-2.08 3.55-5.14 3.55-8.66z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.96-1.07 7.95-2.9l-3.88-3.01c-1.08.72-2.47 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.96H1.27v3.11A12 12 0 0 0 12 24z"
    />
    <path
      fill="#FBBC05"
      d="M5.27 14.28A7.2 7.2 0 0 1 4.89 12c0-.79.14-1.56.38-2.28V6.61H1.27A12 12 0 0 0 0 12c0 1.94.46 3.77 1.27 5.39l4-3.11z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.76 0 3.34.6 4.59 1.79l3.44-3.44C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.69 1.27 6.61l4 3.11C6.22 6.86 8.87 4.75 12 4.75z"
    />
  </svg>
);

export const LoginPage: React.FC = () => {
  const { t } = useLocale();
  const { sendPhoneOtp, confirmPhoneOtp, loginWithGoogle, redirectError, clearRedirectError, mfaPending } = useAuth();
  const [invite, setInvite] = useState<string | null>(() => getInviteCode() || null);
  const [step, setStep] = useState<"phone" | "otp">("phone");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);
  const [showTestHelper, setShowTestHelper] = useState(false);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [showLostPhoneHelp, setShowLostPhoneHelp] = useState(false);
  const onLocalhost = typeof window !== "undefined" && window.location.hostname === "localhost";

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1)); // lint-allow-i18n
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  useEffect(() => {
    if (!redirectError) return;
    setError(formatAuthFlowError(redirectError, t));
    setSessionNotice(null);
    clearRedirectError();
  }, [redirectError, clearRedirectError, t]);

  useEffect(() => {
    const handleUnauthorized = (e: Event) => {
      const custom = e as CustomEvent<{ reason?: string }>;
      if (custom.detail?.reason === "biometric_failed") {
        setSessionNotice(t("auth.biometricFailed"));
      } else if (
        custom.detail?.reason === "access_revoked" ||
        custom.detail?.reason === "session_ended"
      ) {
        setSessionNotice(t("auth.sessionExpired"));
      }
    };
    window.addEventListener("pg:unauthorized", handleUnauthorized);
    return () => window.removeEventListener("pg:unauthorized", handleUnauthorized);
  }, [t]);

  const phonePrompt = t("auth.loginSubtitle");

  const isValidIndianPhone = (raw: string): boolean => {
    const cleaned = raw.replace(/[\s()-]/g, "");
    return /^(?:\+91)?[6-9]\d{9}$/.test(cleaned);
  };

  const handlePhoneBlur = () => {
    const trimmed = phone.trim();
    if (!trimmed) {
      setPhoneError(null);
      return;
    }
    if (!isValidIndianPhone(trimmed)) {
      setPhoneError(t("auth.err.invalidPhone"));
    } else {
      setPhoneError(null);
    }
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = phone.trim();
    if (!trimmed) {
      setPhoneError(t("auth.err.missingPhone"));
      return;
    }
    if (!isValidIndianPhone(trimmed)) {
      setPhoneError(t("auth.err.invalidPhone"));
      return;
    }

    try {
      setLoading(true);
      setError(null);
      setPhoneError(null);
      setSessionNotice(null);
      await sendPhoneOtp(trimmed);
      setResendCooldown(30);
      setStep("otp");
    } catch (err: unknown) {
      setError(formatAuthFlowError(err, t));
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e?: React.FormEvent, codeOverride?: string) => {
    if (e) e.preventDefault();
    const codeToVerify = codeOverride ?? otp;
    if (codeToVerify.length !== 6 || loading) return;

    try {
      setLoading(true);
      setError(null);
      setSessionNotice(null);
      await confirmPhoneOtp(codeToVerify);
    } catch (err: unknown) {
      setError(formatAuthFlowError(err, t));
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (!phone.trim() || resendCooldown > 0 || loading) return;
    try {
      setLoading(true);
      setError(null);
      setSessionNotice(null);
      await sendPhoneOtp(phone.trim());
      setResendCooldown(30);
    } catch (err: unknown) {
      setError(formatAuthFlowError(err, t));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    try {
      setLoading(true);
      setError(null);
      setSessionNotice(null);
      await loginWithGoogle();
    } catch (err: unknown) {
      setError(formatAuthFlowError(err, t));
    } finally {
      setLoading(false);
    }
  };

  const fillTestNumber = (testPhone: string, testOtp?: string) => {
    setPhone(testPhone);
    if (testOtp) setOtp(testOtp);
    setError(null);
    setSessionNotice(null);
  };

  const handleClearInvite = () => {
    setInviteCode("");
    setInvite(null);
  };

  const subtitle = invite ? (
    <span className="inline-flex items-center gap-1.5 flex-wrap justify-center">
      <span>{t("auth.inviteCodeNotice", { code: invite })}</span>
      <button
        type="button"
        onClick={handleClearInvite}
        className="inline-flex items-center gap-0.5 text-xs text-ink-muted hover:text-danger transition underline cursor-pointer"
        title="Remove invite code"
      >
        <X className="w-3 h-3" aria-hidden /> {t("auth.clearInvite")}
      </button>
    </span>
  ) : step === "phone" ? (
    phonePrompt
  ) : (
    t("auth.codeSentTo", { phone })
  );

  return (
    <div className="relative">
      <div className="absolute top-4 right-4 z-20">
        <ThemeToggle />
      </div>
      <AuthLayout
        icon={Building2}
        title={t("auth.loginTitle")}
        subtitle={subtitle}
        footer={
          invite ? (
            <button
              type="button"
              onClick={handleClearInvite}
              className="inline-flex items-center min-h-[24px] text-xs text-ink-muted hover:text-ink transition underline cursor-pointer"
            >
              {t("auth.clearInvite")}
            </button>
          ) : undefined
        }
      >

        {onLocalhost && (
          <div className="mb-4 p-3 rounded-xl bg-accent-tint border border-accent/20 text-accent text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>
              Phone OTP fails on localhost. Open{" "}
              <a className="underline font-semibold" href="http://127.0.0.1:5173">
                http://127.0.0.1:5173
              </a>
              .
            </span>
          </div>
        )}

        {/* Spark testing guidance */}
        {import.meta.env.DEV && (
        <div className="mb-5 p-3 rounded-xl bg-accent-tint border border-accent/25 text-xs space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 font-medium text-accent-text">
              <Sparkles className="w-3.5 h-3.5" aria-hidden />
              Firebase Spark Testing Tip
            </span>
            <button
              type="button"
              onClick={() => setShowTestHelper(!showTestHelper)}
              className="inline-flex items-center min-h-[24px] t-micro underline text-accent-text hover:opacity-80"
            >
              {showTestHelper ? "Hide" : "Show test numbers"}
            </button>
          </div>
          <p className="t-micro text-ink-muted leading-relaxed">
            Real SMS requires Firebase Blaze. On the free Spark plan, use your Firebase test phone numbers configured in Console.
          </p>
          {showTestHelper && (
            <div className="pt-2 border-t border-accent/15 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => fillTestNumber("+910000000000", "123456")}
                className="px-2.5 py-1 rounded-lg bg-surface border border-hairline t-micro text-ink font-mono hover:bg-accent-tint transition"
              >
                Owner: +91 00000 00000
              </button>
              <button
                type="button"
                onClick={() => fillTestNumber("+919000000000", "123456")}
                className="px-2.5 py-1 rounded-lg bg-surface border border-hairline t-micro text-ink font-mono hover:bg-accent-tint transition"
              >
                Tenant: +91 90000 00000
              </button>
              <button
                type="button"
                onClick={() => fillTestNumber("+919111111111", "123456")}
                className="px-2.5 py-1 rounded-lg bg-surface border border-hairline t-micro text-ink font-mono hover:bg-accent-tint transition"
              >
                Warden: +91 91111 11111
              </button>
            </div>
          )}
        </div>
        )}

        {sessionNotice && !error && (
          <div
            role="status"
            aria-live="polite"
            className="mb-4 p-3 rounded-xl bg-danger-tint border border-danger/20 text-danger text-sm flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
            <span className="text-xs leading-relaxed">{sessionNotice}</span>
          </div>
        )}

        {error && (
          <div
            id="login-error"
            role="alert"
            className="mb-6 p-3 rounded-xl bg-danger-tint border border-danger/20 text-danger text-sm flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
            <div className="text-xs leading-relaxed">
              <span>{error}</span>
              {import.meta.env.DEV && error.includes("Blaze") && (
                <p className="mt-1 text-ink-muted">
                  Tip: Use a test number added to Firebase Auth &gt; Phone numbers for testing (e.g. +91 90000 00000 with OTP 123456).
                </p>
              )}
            </div>
          </div>
        )}

        {mfaPending ? (
          <MfaChallengePanel />
        ) : step === "phone" ? (
          <form key="phone-form" onSubmit={handleSendOtp} className="space-y-4 animate-step-in">
            <div>
              <label htmlFor="login-phone" className="block text-xs font-medium text-ink-muted mb-1.5 uppercase tracking-wider">
                {t("auth.phoneLabel")}
              </label>
              <div className="flex items-stretch bg-bg border border-hairline rounded-xl focus-within:ring-2 focus-within:ring-focus-ring focus-within:border-focus-ring transition overflow-hidden">
                <span className="inline-flex items-center gap-1.5 px-3 bg-surface border-r border-hairline text-ink-muted text-sm font-medium select-none">
                  <Phone className="w-3.5 h-3.5 text-ink-faint" />
                  +91
                </span>
                <input
                  id="login-phone"
                  type="tel"
                  autoComplete="tel"
                  required
                  aria-invalid={Boolean(error || phoneError)}
                  aria-describedby={phoneError ? "login-phone-error" : error ? "login-error" : undefined}
                  placeholder="98765 43210"
                  value={phone}
                  onFocus={() => {
                    if (phoneError) setPhoneError(null);
                  }}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    if (phoneError) setPhoneError(null);
                  }}
                  onBlur={handlePhoneBlur}
                  className="flex-1 min-w-0 px-3 py-2.5 bg-transparent text-ink placeholder-ink-faint text-sm focus:outline-none"
                />
              </div>
              {phoneError ? (
                <p id="login-phone-error" role="alert" className="t-micro text-danger mt-1.5">
                  {phoneError}
                </p>
              ) : (
                <p className="t-micro text-ink-faint mt-1.5">
                  {t("auth.phoneHelper")}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-accent text-accent-contrast font-semibold text-sm hover:bg-accent-pressed transition shadow-sm active:scale-95 disabled:opacity-50"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  {t("auth.sendOtp")}
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>

            <div className="flex items-center gap-3 py-1">
              <div className="h-px flex-1 bg-hairline" />
              <span className="t-micro uppercase tracking-wider text-ink-faint">{t("auth.or")}</span>
              <div className="h-px flex-1 bg-hairline" />
            </div>

            <button
              type="button"
              onClick={handleGoogle}
              disabled={loading || isEmbeddedWebView()}
              className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-surface text-ink font-semibold text-sm border border-hairline hover:bg-accent-tint transition disabled:opacity-50"
            >
              <GoogleMark />
              {t("auth.googleSignIn")}
            </button>
            {isEmbeddedWebView() && (
              <p className="text-xs text-ink-muted text-center leading-relaxed">
                Google sign-in is blocked in in-app browsers. Use Phone OTP above or open this link in Chrome / Safari.
              </p>
            )}

            <div className="pt-2 text-center">
              <button
                type="button"
                onClick={() => setShowLostPhoneHelp((prev) => !prev)}
                className="inline-flex items-center min-h-[24px] text-xs text-ink-muted hover:text-ink transition underline"
              >
                {t("auth.cantAccessPhone")}
              </button>
              {showLostPhoneHelp && (
                <div className="mt-2 p-3 rounded-xl bg-surface border border-hairline text-xs text-ink-muted leading-relaxed text-left animate-step-in">
                  {t("auth.cantAccessPhoneDesc")}
                </div>
              )}
            </div>
          </form>
        ) : (
          <form key="otp-form" onSubmit={(e) => void handleVerifyOtp(e)} className="space-y-4 animate-step-in">
            <div>
              <label className="block text-xs font-medium text-ink-muted mb-2 uppercase tracking-wider text-center">
                {t("auth.enterOtp")}
              </label>
              <OtpInput
                value={otp}
                onChange={setOtp}
                onComplete={(code) => void handleVerifyOtp(undefined, code)}
                disabled={loading}
                hasError={!!error}
                autoFocus
              />
            </div>

            <button
              type="submit"
              disabled={loading || otp.length !== 6}
              className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-accent text-accent-contrast font-semibold text-sm hover:bg-accent-pressed transition shadow-sm active:scale-95 disabled:opacity-50"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  {t("auth.verifyOtp")}
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => void handleResendOtp()}
              disabled={loading || resendCooldown > 0}
              className="w-full text-center text-xs text-ink-muted hover:text-ink transition py-1 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {resendCooldown > 0
                ? t("auth.resendIn", { seconds: resendCooldown })
                : t("auth.resendOtp")}
            </button>

            <button
              type="button"
              onClick={() => {
                setStep("phone");
                setOtp("");
                setResendCooldown(0);
                setError(null);
                void import("@/auth/firebasePhone").then((m) => m.resetFirebasePhoneAuth());
              }}
              className="w-full text-center text-xs text-ink-muted hover:text-ink transition py-1"
            >
              {t("auth.changePhone")}
            </button>
          </form>
        )}
      </AuthLayout>
    </div>
  );
};

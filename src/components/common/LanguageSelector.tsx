import { useState, useRef, useEffect, useCallback } from "react";
import { Languages, Check } from "lucide-react";
import { useLocale } from "@/i18n";
import type { SupportedLocale } from "@pg/types";

interface SelectorNotice {
  failedLocale: SupportedLocale;
  failedLabel: string;
  reason: "offline" | "chunk-load-failed";
}

function useLanguageSwitch() {
  const { locale, setLocaleWithResult, clearLocaleError, locales, t } = useLocale();
  const [notice, setNotice] = useState<SelectorNotice | null>(null);
  const seqRef = useRef(0);

  const selectLocale = useCallback(
    async (nextLocale: SupportedLocale): Promise<boolean> => {
      const seq = ++seqRef.current;
      const result = await setLocaleWithResult(nextLocale);
      if (seq !== seqRef.current) {
        return false;
      }
      if (result.ok || result.renderedLocale === nextLocale) {
        setNotice(null);
        clearLocaleError();
        return true;
      }
      const failedOpt = locales.find((l) => l.code === result.requestedLocale);
      setNotice({
        failedLocale: result.requestedLocale,
        failedLabel: failedOpt?.nativeName || failedOpt?.name || result.requestedLocale,
        reason: result.reason,
      });
      return false;
    },
    [setLocaleWithResult, clearLocaleError, locales]
  );

  const dismissNotice = useCallback(() => {
    setNotice(null);
    clearLocaleError();
  }, [clearLocaleError]);

  const noticeText = notice
    ? t(notice.reason === "offline" ? "settings.languageOffline" : "settings.languageLoadFailed", {
        language: notice.failedLabel,
      })
    : null;

  return { locale, locales, t, notice, noticeText, selectLocale, dismissNotice };
}

function LocaleStatusNotice({
  notice,
  noticeText,
  onRetry,
  onDismiss,
  retryLabel,
  dismissLabel,
}: {
  notice: SelectorNotice | null;
  noticeText: string | null;
  onRetry: (code: SupportedLocale) => void;
  onDismiss: () => void;
  retryLabel: string;
  dismissLabel: string;
}) {
  if (!notice || !noticeText) {
    return null;
  }
  return (
    <div
      role="status"
      aria-live="polite"
      className="mt-2 rounded-lg border border-warning/40 bg-warning-tint px-3 py-2 text-xs text-ink flex items-center justify-between gap-2"
    >
      <span>{noticeText}</span>
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={() => onRetry(notice.failedLocale)}
          className="font-semibold text-accent-text hover:underline"
        >
          {retryLabel}
        </button>
        <button
          type="button"
          onClick={onDismiss}
          className="text-ink-muted hover:text-ink"
        >
          {dismissLabel}
        </button>
      </div>
    </div>
  );
}

export function LanguageToggle() {
  const { locale, locales, t, notice, noticeText, selectLocale, dismissNotice } = useLanguageSwitch();
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    if (open) {
      document.addEventListener("mousedown", handleClickOutside);
      return () => document.removeEventListener("mousedown", handleClickOutside);
    }
  }, [open]);

  const activeOption = locales.find((l) => l.code === locale);

  return (
    <div className="relative" ref={menuRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={t("settings.languageToggleLabel")}
        title={t("settings.languageToggleLabel")}
        className="flex h-10 items-center gap-1.5 px-2.5 rounded-[10px]
                   text-ink-muted hover:bg-accent-tint hover:text-accent-text
                   active:scale-95 transition-transform duration-100 border border-hairline bg-surface"
      >
        <Languages size={18} className="text-accent-text" />
        <span className="text-xs font-semibold text-ink hidden sm:inline">
          {activeOption?.nativeName || "English"}
        </span>
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-56 rounded-xl bg-surface border border-hairline shadow-xl p-1.5 z-50 animate-in fade-in zoom-in-95 duration-100">
          <div className="px-2.5 py-1.5 t-micro font-semibold text-ink-muted uppercase tracking-wider border-b border-hairline mb-1">
            {t("settings.languageMenuTitle")}
          </div>
          {locales.map((opt) => {
            const isSelected = locale === opt.code;
            return (
              <button
                key={opt.code}
                type="button"
                onClick={async () => {
                  const ok = await selectLocale(opt.code as SupportedLocale);
                  if (ok) {
                    setOpen(false);
                  }
                }}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                  isSelected
                    ? "bg-accent-tint text-accent-text font-semibold"
                    : "text-ink hover:bg-surface-sunken"
                }`}
              >
                <div className="flex flex-col text-left">
                  <span>{opt.nativeName}</span>
                  <span className="t-micro text-ink-muted">{opt.name}</span>
                </div>
                {isSelected && <Check size={14} className="text-accent-text" />}
              </button>
            );
          })}
          <LocaleStatusNotice
            notice={notice}
            noticeText={noticeText}
            onRetry={(code) => {
              void selectLocale(code).then((ok) => {
                if (ok) setOpen(false);
              });
            }}
            onDismiss={dismissNotice}
            retryLabel={t("settings.languageRetry")}
            dismissLabel={t("settings.languageDismiss")}
          />
        </div>
      )}
    </div>
  );
}

export function LanguageSegmentedControl() {
  const { locale, locales, t, notice, noticeText, selectLocale, dismissNotice } = useLanguageSwitch();

  return (
    <div>
      <div className="grid grid-cols-2 sm:grid-cols-4 p-1 rounded-xl bg-surface border border-hairline gap-1.5">
        {locales.map((opt) => {
          const active = locale === opt.code;
          return (
            <button
              key={opt.code}
              type="button"
              onClick={() => {
                void selectLocale(opt.code as SupportedLocale);
              }}
              className={`flex flex-col items-center justify-center py-2 px-3 rounded-lg text-xs font-medium transition-opacity ${
                active
                  ? "bg-accent text-accent-contrast shadow-sm font-semibold"
                  : "text-ink-muted hover:text-ink hover:bg-accent-tint"
              }`}
            >
              <span className="text-sm">{opt.nativeName}</span>
              <span className={`t-micro ${active ? "text-accent-contrast/80" : "text-ink-muted"}`}>
                {opt.name}
              </span>
            </button>
          );
        })}
      </div>
      <LocaleStatusNotice
        notice={notice}
        noticeText={noticeText}
        onRetry={(code) => {
          void selectLocale(code);
        }}
        onDismiss={dismissNotice}
        retryLabel={t("settings.languageRetry")}
        dismissLabel={t("settings.languageDismiss")}
      />
    </div>
  );
}

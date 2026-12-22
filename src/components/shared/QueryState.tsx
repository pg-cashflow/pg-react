import React from "react";
import { AlertCircle, RotateCcw } from "lucide-react";
import { useLocale } from "@/i18n";

interface QueryStateProps {
  isLoading: boolean;
  isError: boolean;
  error?: Error | null;
  isEmpty?: boolean;
  loadingMessage?: string;
  emptyMessage?: string;
  emptyAction?: React.ReactNode;
  onRetry?: () => void;
  isFetching?: boolean;
  children: React.ReactNode;
}

function SkeletonList() {
  return (
    <div className="space-y-3" aria-hidden>
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="h-16 rounded-[14px] pg-shimmer" />
      ))}
    </div>
  );
}

export const QueryState: React.FC<QueryStateProps> = ({
  isLoading,
  isError,
  error,
  isEmpty = false,
  loadingMessage,
  emptyMessage,
  emptyAction,
  onRetry,
  isFetching,
  children,
}) => {
  const { t } = useLocale();
  const effectiveLoadingMsg = loadingMessage || t("query.loadingLedger");
  const effectiveEmptyMsg = emptyMessage || t("query.emptyLedger");

  if (isLoading) {
    return (
      <div className="space-y-3">
        <p className="sr-only">{effectiveLoadingMsg}</p>
        <SkeletonList />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="py-12 px-4 flex flex-col items-center justify-center gap-3 text-center">
        <AlertCircle className="w-8 h-8 text-danger" />
        <p className="t-h3 text-ink">{t("query.couldNotLoad")}</p>
        <p className="t-body-sm text-ink-muted max-w-sm">
          {error?.message || t("query.checkConnection")}
        </p>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-2 h-11 px-4 rounded-[10px] border border-hairline bg-surface t-body font-semibold text-accent-text hover:bg-accent-tint"
          >
            <RotateCcw className="w-4 h-4" />
            {t("common.retry")}
          </button>
        )}
      </div>
    );
  }

  if (isEmpty) {
    return (
      <div className="py-12 px-4 text-center space-y-3">
        <p className="t-h3 text-ink">{effectiveEmptyMsg}</p>
        {emptyAction}
      </div>
    );
  }

  return (
    <div className="relative">
      {isFetching && <div className="pg-fetching absolute top-0 left-0 right-0 rounded-full" />}
      {children}
    </div>
  );
};

interface QueryErrorBannerProps {
  isError: boolean;
  onRetry?: () => void;
  message?: string;
}

export const QueryErrorBanner: React.FC<QueryErrorBannerProps> = ({ isError, onRetry, message }) => {
  const { t } = useLocale();
  if (!isError) return null;
  return (
    <div
      role="alert"
      className="flex items-center justify-between gap-3 rounded-[12px] border border-danger/20 bg-danger-tint px-4 py-3 text-sm"
    >
      <div className="flex items-center gap-2 text-ink">
        <AlertCircle className="h-4 w-4 shrink-0 text-danger" />
        <span>{message || t("query.couldNotLoad")}</span>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-[8px] border border-hairline bg-surface px-3 py-1.5 text-xs font-semibold text-accent-text hover:bg-accent-tint"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          {t("common.retry")}
        </button>
      )}
    </div>
  );
};

import { CheckCircle2, Clock, AlertTriangle, Minus } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLocale } from "@/i18n";
import type { MessageKey } from "@/i18n/messages/en-IN";
import type { DueStatus } from "@pg/types";

interface StatusPillProps {
  status: DueStatus | string;
  className?: string;
}

const MAP: Record<
  string,
  { labelKey?: MessageKey; fallback: string; className: string; Icon: typeof CheckCircle2 }
> = {
  paid: {
    labelKey: "payment.paid",
    fallback: "Paid",
    className: "bg-[var(--status-paid-bg)] text-[var(--status-paid-text)] border-[var(--status-paid-border)]",
    Icon: CheckCircle2,
  },
  pending: {
    fallback: "Due",
    className:
      "bg-[var(--status-pending-bg)] text-[var(--status-pending-text)] border-[var(--status-pending-border)]",
    Icon: Clock,
  },
  due: {
    fallback: "Due",
    className:
      "bg-[var(--status-pending-bg)] text-[var(--status-pending-text)] border-[var(--status-pending-border)]",
    Icon: Clock,
  },
  partial: {
    labelKey: "payment.partial",
    fallback: "Partial",
    className:
      "bg-[var(--status-partial-bg)] text-[var(--status-partial-text)] border-[var(--status-partial-border)]",
    Icon: Clock,
  },
  overdue: {
    labelKey: "dashboard.overdue",
    fallback: "Overdue",
    className:
      "bg-[var(--status-overdue-bg)] text-[var(--status-overdue-text)] border-[var(--status-overdue-border)]",
    Icon: AlertTriangle,
  },
  waived: {
    labelKey: "payment.waived",
    fallback: "Waived",
    className:
      "bg-[var(--status-waived-bg)] text-[var(--status-waived-text)] border-[var(--status-waived-border)]",
    Icon: Minus,
  },
};

export const StatusPill: React.FC<StatusPillProps> = ({ status, className }) => {
  const { t } = useLocale();
  const normalized = (status || "").toLowerCase();
  const s = MAP[normalized] || {
    fallback: status || "Unknown",
    className: "bg-surface text-ink-muted border-hairline",
    Icon: Clock,
  };
  const label = s.labelKey ? t(s.labelKey) : s.fallback;
  const Icon = s.Icon;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 t-caption font-medium border",
        s.className,
        className
      )}
    >
      <Icon className="h-3 w-3" aria-hidden />
      {label}
    </span>
  );
};

import React from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import {
  BarChart3,
  BookOpen,
  DollarSign,
  FileSpreadsheet,
  Lock,
  PieChart,
  Receipt,
  RotateCcw,
  ShieldAlert,
} from "lucide-react";
import { useLocale } from "@/i18n";
import type { MessageKey } from "@/i18n/messages/en-IN";

interface TabItem {
  to: string;
  labelKey: MessageKey;
  icon: React.ComponentType<{ className?: string; size?: number; "aria-hidden"?: boolean }>;
  exact?: boolean;
  groupStart?: boolean;
}

const TABS: TabItem[] = [
  // Run
  { to: "/owner/finance", labelKey: "owner.finance.nav.overview", icon: BarChart3, exact: true },
  { to: "/owner/finance/expenses", labelKey: "owner.finance.nav.expenses", icon: Receipt },
  { to: "/owner/finance/budgets", labelKey: "owner.finance.nav.budgets", icon: PieChart },
  { to: "/owner/finance/capital", labelKey: "owner.finance.nav.capital", icon: DollarSign },
  // Reconcile
  { to: "/owner/finance/unapplied-receipts", labelKey: "owner.finance.nav.unappliedReceipts", icon: ShieldAlert, groupStart: true },
  { to: "/owner/finance/refunds", labelKey: "owner.finance.nav.refunds", icon: RotateCcw },
  // Close
  { to: "/owner/finance/statements", labelKey: "owner.finance.nav.statements", icon: FileSpreadsheet, groupStart: true },
  { to: "/owner/finance/reports", labelKey: "owner.finance.nav.reports", icon: BookOpen },
  { to: "/owner/finance/close", labelKey: "owner.finance.nav.close", icon: Lock },
];

export const FinanceNav: React.FC = () => {
  const { t } = useLocale();
  const currentPath = useRouterState({ select: (s) => s.location.pathname });

  return (
    <div className="relative">
      <nav
        aria-label={t("owner.finance.navLabel")}
        className="flex items-center gap-1.5 overflow-x-auto pb-2 pr-8 border-b border-hairline no-scrollbar scroll-smooth"
      >
        {TABS.map((tab) => {
          const isActive = tab.exact
            ? currentPath === tab.to
            : currentPath === tab.to || currentPath.startsWith(`${tab.to}/`);
          const Icon = tab.icon;

          return (
            <React.Fragment key={tab.to}>
              {tab.groupStart && (
                <span
                  aria-hidden
                  className="mx-1 h-5 w-px shrink-0 bg-hairline"
                />
              )}
              <Link
                to={tab.to}
                aria-current={isActive ? "page" : undefined}
                className={`inline-flex items-center gap-2 px-3.5 min-h-[40px] rounded-[10px] t-label font-semibold whitespace-nowrap transition-colors ${
                  isActive
                    ? "bg-ink text-surface shadow-sm"
                    : "text-ink-muted hover:text-ink hover:bg-surface-muted border border-transparent"
                }`}
              >
                <Icon size={14} aria-hidden className={isActive ? "text-surface" : "text-ink-muted"} />
                <span>{t(tab.labelKey)}</span>
              </Link>
            </React.Fragment>
          );
        })}
      </nav>
      <div
        aria-hidden
        className="pointer-events-none absolute right-0 top-0 bottom-2 w-8 bg-gradient-to-l from-bg to-transparent sm:hidden"
      />
    </div>
  );
};

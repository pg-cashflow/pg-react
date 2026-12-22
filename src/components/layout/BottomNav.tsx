import React from "react";
import { LayoutDashboard, Receipt, CreditCard, Users, MoreHorizontal } from "lucide-react";
import { useLocale } from "@/i18n";
import type { MessageKey } from "@/i18n/messages/en-IN";

interface BottomNavProps {
  currentTab: string;
  onSelectTab: (tab: string) => void;
  onOpenMore: () => void;
}

const MORE_TABS = new Set([
  "joins",
  "kyc",
  "payouts",
  "attendance",
  "finance",
  "reconciliation",
  "events",
  "more",
  "payments",
  "reminders",
  "facility",
]);

export const BottomNav: React.FC<BottomNavProps> = ({
  currentTab,
  onSelectTab,
  onOpenMore,
}) => {
  const { t } = useLocale();
  const tabs: Array<{ id: string; key: MessageKey; icon: any }> = [
    { id: "dashboard", key: "nav.home", icon: LayoutDashboard },
    { id: "dues", key: "nav.dues", icon: Receipt },
    { id: "reports", key: "nav.reports", icon: CreditCard },
    { id: "tenants", key: "nav.tenants", icon: Users },
  ];
  const isMoreActive = MORE_TABS.has(currentTab);

  return (
    <nav
      aria-label="Mobile navigation" // lint-allow-i18n
      className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-surface/95 backdrop-blur-lg border-t border-hairline pb-safe shadow-lg transition-colors"
    >
      <div className="flex items-center justify-around h-16 px-2">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = currentTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              aria-current={isActive ? "page" : undefined}
              className={`flex-1 flex flex-col items-center justify-center py-1 min-h-[44px] transition-transform active:scale-95 ${
                isActive
                  ? "text-accent font-semibold"
                  : "text-ink-muted hover:text-ink"
              }`}
            >
              <div
                className={`p-1 rounded-xl transition-colors ${
                  isActive ? "bg-accent-tint text-accent" : "text-ink-muted"
                }`}
              >
                <Icon className="w-5 h-5" />
              </div>
              <span className="t-micro mt-0.5 tracking-tight">{t(tab.key)}</span>
            </button>
          );
        })}

        {/* More / Menu trigger */}
        <button
          type="button"
          onClick={onOpenMore}
          aria-current={isMoreActive ? "page" : undefined}
          className={`flex-1 flex flex-col items-center justify-center py-1 min-h-[44px] transition-transform active:scale-95 ${
            isMoreActive
              ? "text-accent font-semibold"
              : "text-ink-muted hover:text-ink"
          }`}
        >
          <div
            className={`p-1 rounded-xl transition-colors ${
              isMoreActive
                ? "bg-accent-tint text-accent"
                : "text-ink-muted"
            }`}
          >
            <MoreHorizontal className="w-5 h-5" />
          </div>
          <span className="t-micro mt-0.5 tracking-tight">{t("nav.more")}</span>
        </button>
      </div>
    </nav>
  );
};

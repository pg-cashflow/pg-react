import React, { useState, useEffect } from "react";
import { Menu, Bell, CheckCircle2, AlertCircle, Smartphone, Plus } from "lucide-react";
import { subscribeToPush } from "@/push/subscribe";
import { ThemeToggle } from "@/components/common/ThemeToggle";
import { LanguageToggle } from "@/components/common/LanguageSelector";
import { NotificationCenter } from "@/components/notifications/NotificationCenter";
import { GlobalSearch } from "@/components/search/GlobalSearch";
import { useLocale } from "@/i18n";
import { SidebarToggleIcon } from "./Sidebar";
import type { UserRole } from "@pg/types";

interface TopBarProps {
  title: string;
  titleAs?: "h1" | "h2" | "span";
  subtitle?: string;
  onOpenMobileMenu: () => void;
  showPush?: boolean;
  leading?: React.ReactNode;
  searchRole?: UserRole;
  onAddProperty?: () => void;
  isSidebarPinned?: boolean;
  onToggleSidebarPinned?: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  title,
  titleAs = "span",
  subtitle,
  onOpenMobileMenu,
  showPush = false,
  leading,
  searchRole,
  onAddProperty,
  isSidebarPinned,
  onToggleSidebarPinned,
}) => {
  const { t } = useLocale();
  const [pushStatus, setPushStatus] = useState<"idle" | "loading" | "subscribed" | "error">("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isStandalone, setIsStandalone] = useState(false);

  useEffect(() => {
    const checkStandalone = window.matchMedia("(display-mode: standalone)").matches;
    setIsStandalone(checkStandalone);
  }, []);

  const handleEnablePush = async () => {
    try {
      setPushStatus("loading");
      setErrorMessage(null);
      await subscribeToPush();
      setPushStatus("subscribed");
    } catch (err: any) {
      console.error("Push subscribe error:", err);
      setPushStatus("error");
      setErrorMessage(err.message || "Failed to subscribe");
    }
  };

  return (
    <header className="h-16 px-4 lg:px-8 bg-surface/90 backdrop-blur-md border-b border-hairline flex items-center justify-between sticky top-0 z-30 pt-safe transition-colors">
      <div className="flex items-center gap-3">
        {/* Mobile menu button */}
        <button
          onClick={onOpenMobileMenu}
          className="p-2 -ml-2 rounded-xl text-ink-muted hover:text-ink hover:bg-accent-tint lg:hidden min-h-[44px] min-w-[44px] flex items-center justify-center transition active:scale-95"
          aria-label={t("topbar.openMenu")}
        >
          <Menu className="w-5 h-5" />
        </button>

        {/* Desktop ChatGPT sidebar toggle button */}
        {onToggleSidebarPinned && (
          <button
            onClick={onToggleSidebarPinned}
            className="hidden lg:flex p-2 -ml-2 rounded-xl text-ink-muted hover:text-ink hover:bg-accent-tint transition active:scale-95 items-center justify-center min-h-[38px] min-w-[38px]"
            title={isSidebarPinned ? t("topbar.collapseSidebarTitle") : t("topbar.pinSidebarTitle")}
            aria-label={isSidebarPinned ? t("topbar.collapseSidebar") : t("topbar.pinSidebar")}
          >
            <SidebarToggleIcon className="w-5 h-5" isPinned={isSidebarPinned} />
          </button>
        )}
        {leading}
        <div>
          {React.createElement(
            titleAs,
            { className: `block ${titleAs === "h1" ? "t-page-title" : "t-h3"} text-ink tracking-tight` },
            title
          )}
          {subtitle && <p className="t-caption text-ink-muted">{subtitle}</p>}
        </div>
        {isStandalone && (
          <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-accent-tint text-accent-text t-micro font-medium border border-accent/20">
            <Smartphone className="w-3 h-3" /> PWA
          </span>
        )}
      </div>

      <div className="flex items-center gap-2 sm:gap-3">
        {onAddProperty && (
          <button
            onClick={onAddProperty}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-accent-tint text-accent hover:bg-accent hover:text-accent-contrast border border-accent/20 text-xs font-semibold transition active:scale-95 shadow-sm"
            title={t("topbar.newProperty")}
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden md:inline">{t("topbar.newProperty")}</span>
          </button>
        )}
        {searchRole && <GlobalSearch role={searchRole} />}
        {/* Language Selector */}
        <LanguageToggle />

        {/* Notification Center */}
        <NotificationCenter />

        {/* Theme Toggle Button (Cycle System -> Light -> Dark) */}
        <ThemeToggle />

        {/* Push Notification Button */}
        {showPush &&
          (pushStatus === "subscribed" ? (
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-success-tint border border-success/30 text-xs font-medium text-success">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{t("topbar.pushActive")}</span>
          </span>
        ) : pushStatus === "error" ? (
          <button
            onClick={handleEnablePush}
            title={errorMessage || t("common.error")}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-danger-tint border border-danger/30 text-xs font-medium text-danger hover:bg-danger-tint/80 transition active:scale-95"
          >
            <AlertCircle className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{t("common.retry")}</span>
          </button>
        ) : (
          <button
            onClick={handleEnablePush}
            disabled={pushStatus === "loading"}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-surface border border-hairline text-xs font-medium text-ink-muted hover:text-ink hover:bg-accent-tint transition active:scale-95"
          >
            <Bell className="w-3.5 h-3.5 text-accent" />
            <span className="hidden sm:inline">
              {pushStatus === "loading" ? t("topbar.enabling") : t("topbar.enablePush")}
            </span>
          </button>
        ))}
      </div>
    </header>
  );
};

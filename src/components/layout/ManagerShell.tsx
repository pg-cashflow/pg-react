import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import { useDialogFocusTrap } from "@/lib/useDialogFocusTrap";
import { Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { TopBar } from "./TopBar";
import { ErrorBoundary } from "./ErrorBoundary";
import { AppLoadingScreen } from "./AppLoadingScreen";
import { SessionHealthBanner } from "@/components/common/SessionHealthBanner";
import { useAuth } from "@/auth/context";
import { useLocale } from "@/i18n";
import type { MessageKey } from "@/i18n";
import { LanguageSegmentedControl } from "@/components/common/LanguageSelector";
import { Dialog } from "@/components/shared/Dialog";
import { ManagerCapabilitiesProvider, useManagerCapabilities } from "./ManagerCapabilityContext";
import {
  UtensilsCrossed,
  ClipboardCheck,
  Gauge,
  AlertTriangle,
  ShieldAlert,
  LogOut,
  ShieldCheck,
  User,
  ArrowLeft,
} from "lucide-react";

export type ManagerAction = {
  label: string;
  to?: string;
  onClick?: () => void;
  busy?: boolean;
  disabled?: boolean;
  busyLabel?: string;
} | null;

const ActionCtx = createContext<(a: ManagerAction) => void>(() => {});
export const useManagerAction = () => useContext(ActionCtx);

const TITLE_KEYS: Record<string, MessageKey> = {
  "/manager": "manager.titleKitchen",
  "/manager/kitchen": "manager.titleKitchen",
  "/manager/inspections": "manager.titleInspections",
  "/manager/inspections/new": "manager.titleNewInspection",
  "/manager/meters": "manager.titleMeters",
  "/manager/hazards": "manager.titleHazards",
  "/manager/profile": "tenant.profile",
  "/manager/violations": "manager.titleViolations",
};

const ROUTES_WITH_OWN_H1: ReadonlySet<string> = new Set([
  "/manager/inspections/new",
  "/manager/meters",
  "/manager/profile",
  "/manager/violations",
]);

export const ManagerShell: React.FC = () => (
  <ManagerCapabilitiesProvider>
    <ManagerShellInner />
  </ManagerCapabilitiesProvider>
);

const ManagerShellInner: React.FC = () => {
  const { user, logout } = useAuth();
  const { hasAnyCapability } = useManagerCapabilities();
  const { t, locale, setLocale } = useLocale();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [action, setAction] = useState<ManagerAction>(null);
  const [showLanguagePrompt, setShowLanguagePrompt] = useState(false);
  const asideRef = useRef<HTMLElement>(null);

  useDialogFocusTrap({
    isOpen: isMobileMenuOpen,
    containerRef: asideRef,
    onEscape: () => setIsMobileMenuOpen(false),
  });
  const navigate = useNavigate();
  const path = useRouterState({ select: (s) => s.location.pathname });
  const isInspectionSub = /^\/manager\/inspections\/(new|[^/]+)$/.test(path);

  useEffect(() => {
    document.documentElement.setAttribute("data-portal", "manager");
    return () => document.documentElement.removeAttribute("data-portal");
  }, []);

  // Manager first-access language preference prompt
  useEffect(() => {
    try {
      const alreadyPrompted = sessionStorage.getItem("pg_manager_lang_prompt_seen") === "true";
      if (!alreadyPrompted && !user?.has_saved_preference) {
        setShowLanguagePrompt(true);
      }
    } catch {
      // ignore storage access errors
    }
  }, [user?.has_saved_preference]);

  const handleDismissLangPrompt = async () => {
    try {
      sessionStorage.setItem("pg_manager_lang_prompt_seen", "true");
    } catch {
      // ignore
    }
    await setLocale(locale, true);
    setShowLanguagePrompt(false);
  };

  const allNavItems = [
    { id: "kitchen", label: t("manager.navKitchen"), icon: UtensilsCrossed, to: "/manager/kitchen", caps: ["kitchen.headcount"] },
    { id: "inspections", label: t("manager.navInspections"), icon: ClipboardCheck, to: "/manager/inspections", caps: ["inspections.write"] },
    { id: "meters", label: t("manager.navMeters"), icon: Gauge, to: "/manager/meters", caps: ["meters.write"] },
    { id: "hazards", label: t("manager.navHazards"), icon: AlertTriangle, to: "/manager/hazards", caps: ["complaints.respond", "inspections.write"] },
    { id: "violations", label: t("manager.navViolations"), icon: ShieldAlert, to: "/manager/violations", caps: ["inspections.write"] },
    { id: "profile", label: t("tenant.profile"), icon: User, to: "/manager/profile", caps: [] as string[] },
  ];
  const navItems = allNavItems.filter((item) => item.caps.length === 0 || hasAnyCapability(...item.caps));

  const pageTitle = TITLE_KEYS[path]
    ? t(TITLE_KEYS[path])
    : path.startsWith("/manager/inspections/")
    ? t("manager.titleInspectionSingle")
    : t("manager.titleWarden");

  return (
    <div data-portal="manager" className="min-h-screen flex flex-col bg-bg text-ink">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[60] focus:px-4 focus:py-2 focus:rounded-[10px] focus:bg-accent focus:text-accent-contrast focus:t-body focus:font-semibold focus:shadow-lg"
      >
        {/* lint-allow-i18n */}Skip to main content
      </a>
      {isMobileMenuOpen && (
        <button
          type="button"
          tabIndex={-1}
          aria-label="Close navigation menu" // lint-allow-i18n
          onClick={() => setIsMobileMenuOpen(false)}
          className="fixed inset-0 z-40 bg-ink/40 lg:hidden"
        />
      )}
      <aside
        ref={asideRef}
        role={isMobileMenuOpen ? "dialog" : undefined}
        aria-modal={isMobileMenuOpen ? "true" : undefined}
        aria-label={isMobileMenuOpen ? "Navigation menu" : undefined} // lint-allow-i18n
        className={`fixed top-0 bottom-0 left-0 z-40 w-64 bg-surface border-r border-hairline flex flex-col transition-transform lg:translate-x-0 ${
          isMobileMenuOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="h-16 px-6 flex items-center gap-3 border-b border-hairline">
          <ShieldCheck className="w-6 h-6 text-accent" />
          <div>
            <span className="block t-h3">{t("common.appName")}</span>
            <p className="t-caption text-ink-muted">{t("manager.portalSubtitle")}</p>
          </div>
        </div>
        <nav aria-label="Primary navigation" className="flex-1 px-3 py-4 space-y-1">{/* lint-allow-i18n */}
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = path === item.to || (item.id === "inspections" && path.startsWith("/manager/inspections"));
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? "page" : undefined}
                onClick={() => {
                  navigate({ to: item.to });
                  setIsMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-[10px] t-body ${
                  active ? "bg-accent text-accent-contrast font-semibold" : "text-ink-muted hover:bg-accent-tint"
                }`}
              >
                <Icon className="w-4 h-4" />
                {item.label}
              </button>
            );
          })}
        </nav>
        <div className="p-4 border-t border-hairline">
          <button
            onClick={logout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-[10px] t-body font-medium text-danger"
          >
            <LogOut className="w-4 h-4" /> {t("common.logout")}
          </button>
        </div>
      </aside>

      <div className="lg:pl-64 flex flex-col flex-1">
        <TopBar
          title={pageTitle}
          titleAs={ROUTES_WITH_OWN_H1.has(path) ? "span" : "h1"}
          subtitle={t("manager.subtitleOps")}
          onOpenMobileMenu={() => setIsMobileMenuOpen(true)}
          searchRole="manager"
          leading={
            isInspectionSub ? (
              <button
                type="button"
                aria-label={t("common.back")}
                onClick={() => navigate({ to: "/manager/inspections" })}
                className="grid h-10 w-10 place-items-center rounded-[10px] hover:bg-accent-tint lg:hidden"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
            ) : undefined
          }
        />
        <SessionHealthBanner />
        <main id="main-content" tabIndex={-1} className="flex-1 p-4 lg:p-8 max-w-[720px] w-full mx-auto pb-28 lg:pb-8 focus:outline-none">
          <ErrorBoundary fallbackTitle={t("manager.errorLoading")}>
            <ActionCtx.Provider value={setAction}>
              <React.Suspense fallback={<AppLoadingScreen />}>
                <Outlet />
              </React.Suspense>
            </ActionCtx.Provider>
          </ErrorBoundary>
        </main>
      </div>

      {action && (
        <div className="fixed bottom-0 left-0 right-0 lg:left-64 z-40 border-t border-hairline bg-surface px-4 pt-3 pb-safe">
          {action.to ? (
            <button
              type="button"
              onClick={() => navigate({ to: action.to! })}
              className="w-full h-12 rounded-[10px] bg-accent text-accent-contrast font-semibold"
            >
              {action.label}
            </button>
          ) : (
            <button
              type="button"
              disabled={action.busy || action.disabled}
              onClick={action.onClick}
              className="w-full h-12 rounded-[10px] bg-accent text-accent-contrast font-semibold disabled:opacity-40"
            >
              {action.busy ? action.busyLabel || t("common.working") : action.label}
            </button>
          )}
        </div>
      )}

      {/* Manager First-Access Language Preference Prompt */}
      <Dialog
        open={showLanguagePrompt}
        onClose={handleDismissLangPrompt}
        title={t("manager.langPromptTitle")}
        description={t("manager.langPromptSubtitle")}
        size="md"
        closeLabel={t("common.close")}
        dismissLabel={t("common.close")}
      >
        <div className="space-y-4">
          <div className="pt-1">
            <LanguageSegmentedControl />
          </div>
          <div className="pt-2">
            <button
              type="button"
              onClick={handleDismissLangPrompt}
              className="w-full h-11 rounded-[10px] bg-accent text-accent-contrast t-body-sm font-semibold transition hover:bg-accent-pressed"
            >
              {t("common.continue")}
            </button>
          </div>
        </div>
      </Dialog>
    </div>
  );
};

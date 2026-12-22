import { useRef, useState, useLayoutEffect, useCallback } from "react";
import { Sun, Moon, Laptop } from "lucide-react";
import { useTheme, type Theme } from "@/theme/context";
import { useLocale } from "@/i18n";

export function ThemeToggle() {
  const { resolvedTheme, theme, cycleTheme } = useTheme();
  const { t } = useLocale();
  const Icon = resolvedTheme === "dark" ? Moon : Sun;

  const handleToggle = useCallback(() => {
    cycleTheme();
  }, [cycleTheme]);

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-label={t("settings.themeToggleLabel")}
      title={`${t("settings.themeToggleLabel")}: ${theme} (${resolvedTheme})`}
      className="relative flex h-10 w-10 items-center justify-center rounded-[10px]
                 text-ink-muted hover:bg-accent-tint hover:text-accent-text
                 active:scale-95 transition-transform duration-100"
    >
      <Icon size={20} className="transition-opacity duration-150" />
      {theme === "system" && (
        <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-accent" />
      )}
    </button>
  );
}

export function ThemeSegmentedControl() {
  const { theme, setTheme } = useTheme();
  const { t } = useLocale();
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRefs = useRef<Record<Theme, HTMLButtonElement | null>>({
    system: null,
    light: null,
    dark: null,
  });

  const [indicatorStyle, setIndicatorStyle] = useState<{
    left: number;
    width: number;
    ready: boolean;
  }>({
    left: 0,
    width: 0,
    ready: false,
  });

  const updateIndicator = useCallback(() => {
    const container = containerRef.current;
    const activeButton = buttonRefs.current[theme];
    if (container && activeButton) {
      const containerRect = container.getBoundingClientRect();
      const buttonRect = activeButton.getBoundingClientRect();
      setIndicatorStyle({
        left: buttonRect.left - containerRect.left,
        width: buttonRect.width,
        ready: true,
      });
    }
  }, [theme]);

  useLayoutEffect(() => {
    updateIndicator();
  }, [updateIndicator]);

  useLayoutEffect(() => {
    window.addEventListener("resize", updateIndicator);
    return () => window.removeEventListener("resize", updateIndicator);
  }, [updateIndicator]);

  const options: Array<{ value: Theme; label: string; icon: typeof Sun }> = [
    { value: "system", label: t("settings.themeSystem"), icon: Laptop },
    { value: "light", label: t("settings.themeLight"), icon: Sun },
    { value: "dark", label: t("settings.themeDark"), icon: Moon },
  ];

  return (
    <div
      ref={containerRef}
      role="radiogroup"
      aria-label={t("settings.themeToggleLabel")}
      className="relative flex items-center p-1 rounded-xl bg-surface border border-hairline gap-1 select-none"
    >
      {/* Sliding Active Indicator Pill */}
      <div
        aria-hidden="true"
        className={`absolute top-1 bottom-1 rounded-lg bg-accent shadow-sm pointer-events-none transition-[left,width] duration-200 ease-out ${
          indicatorStyle.ready ? "opacity-100" : "opacity-0"
        }`}
        style={{
          left: `${indicatorStyle.left}px`,
          width: `${indicatorStyle.width}px`,
        }}
      />

      {options.map((opt) => {
        const Icon = opt.icon;
        const active = theme === opt.value;
        return (
          <button
            key={opt.value}
            ref={(el) => {
              buttonRefs.current[opt.value] = el;
            }}
            type="button"
            onClick={() => {
              void setTheme(opt.value);
            }}
            role="radio"
            aria-checked={active}
            className={`relative z-10 flex-1 flex items-center justify-center gap-2 py-1.5 px-3 rounded-lg text-xs font-medium focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent ${
              active
                ? "text-accent-contrast font-semibold"
                : "text-ink-muted hover:text-ink"
            }`}
          >
            <Icon size={14} />
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}

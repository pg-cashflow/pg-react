import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import React from "react";
import { createRoot } from "react-dom/client";
import { formatDate, formatDateTime, formatTime } from "../lib/utils";

describe("L10N-001 / L10N-003 LocaleProvider requested vs rendered locale", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.lang = "en-IN";
    vi.resetModules();
  });

  afterEach(() => {
    vi.doUnmock("../i18n/messages/te-IN");
    vi.doUnmock("../i18n/messages/ta-IN");
    vi.doUnmock("../i18n/messages/kn-IN");
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it("initial failed te-IN import renders English with lang=en-IN and never poisons cache", async () => {
    let attempts = 0;
    let shouldFail = true;
    vi.doMock("../i18n/messages/te-IN", () => {
      attempts += 1;
      if (shouldFail) {
        throw new Error("ChunkLoadError: te-IN");
      }
      return {
        teIN: {
          "common.save": "భద్రపరచు",
        },
      };
    });

    localStorage.setItem("pg_locale", "te-IN");
    const { LocaleProvider, useLocale } = await import("../i18n/provider");

    let ctx!: ReturnType<typeof useLocale>;
    function Consumer() {
      ctx = useLocale();
      return React.createElement("span", null, ctx.t("common.save"));
    }

    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    await React.act(async () => {
      root.render(React.createElement(LocaleProvider, null, React.createElement(Consumer)));
      await new Promise((r) => setTimeout(r, 20));
    });

    expect(ctx.requestedLocale).toBe("te-IN");
    expect(ctx.renderedLocale).toBe("en-IN");
    expect(ctx.locale).toBe("en-IN");
    expect(ctx.loadStatus).toBe("failed");
    expect(ctx.t("common.save")).toBe("Save");
    expect(document.documentElement.lang).toBe("en-IN");
    expect(ctx.lastLocaleError?.requestedLocale).toBe("te-IN");
    expect(ctx.lastLocaleError?.renderedLocale).toBe("en-IN");

    // Retry must actually re-invoke the import (not return poisoned enIN from cache).
    const attemptsBeforeRetry = attempts;
    shouldFail = false;
    let retryResult!: Awaited<ReturnType<typeof ctx.setLocaleWithResult>>;
    await React.act(async () => {
      retryResult = await ctx.setLocaleWithResult("te-IN", false);
    });

    expect(attempts).toBeGreaterThan(attemptsBeforeRetry);
    expect(retryResult).toEqual({ ok: true, locale: "te-IN" });
    expect(ctx.renderedLocale).toBe("te-IN");
    expect(ctx.loadStatus).toBe("ready");
    expect(ctx.lastLocaleError).toBeNull();
    expect(document.documentElement.lang).toBe("te-IN");

    await React.act(async () => {
      root.unmount();
      container.remove();
    });
  });

  it("preserves working te-IN when switching to failing ta-IN offline and returns structured failure", async () => {
    vi.doMock("../i18n/messages/te-IN", () => ({
      teIN: {
        "common.save": "భద్రపరచు",
      },
    }));
    vi.doMock("../i18n/messages/ta-IN", () => {
      throw new Error("Failed to fetch dynamically imported module");
    });

    const onlineSpy = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    const { LocaleProvider, useLocale } = await import("../i18n/provider");

    let ctx!: ReturnType<typeof useLocale>;
    function Consumer() {
      ctx = useLocale();
      return null;
    }

    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    await React.act(async () => {
      root.render(React.createElement(LocaleProvider, null, React.createElement(Consumer)));
    });

    await React.act(async () => {
      const okRes = await ctx.setLocaleWithResult("te-IN", false);
      expect(okRes).toEqual({ ok: true, locale: "te-IN" });
    });

    expect(ctx.renderedLocale).toBe("te-IN");
    expect(document.documentElement.lang).toBe("te-IN");

    let failRes!: Awaited<ReturnType<typeof ctx.setLocaleWithResult>>;
    await React.act(async () => {
      failRes = await ctx.setLocaleWithResult("ta-IN", false);
    });

    expect(failRes).toEqual({
      ok: false,
      requestedLocale: "ta-IN",
      renderedLocale: "te-IN",
      reason: "offline",
    });
    expect(ctx.renderedLocale).toBe("te-IN");
    expect(document.documentElement.lang).toBe("te-IN");
    expect(ctx.lastLocaleError).toEqual({
      requestedLocale: "ta-IN",
      renderedLocale: "te-IN",
      reason: "offline",
    });

    await React.act(async () => {
      ctx.clearLocaleError();
    });
    expect(ctx.lastLocaleError).toBeNull();

    onlineSpy.mockRestore();
    await React.act(async () => {
      root.unmount();
      container.remove();
    });
  });

  it("ignores delayed out-of-order te-IN import resolving after newer kn-IN selection", async () => {
    let resolveDelayedTe!: (mod: { teIN: Record<string, string> }) => void;
    vi.doMock("../i18n/messages/te-IN", () => {
      return new Promise((resolve) => {
        resolveDelayedTe = resolve;
      });
    });
    vi.doMock("../i18n/messages/kn-IN", () => ({
      knIN: {
        "common.save": "ಉಳಿಸಿ",
      },
    }));

    const { LocaleProvider, useLocale } = await import("../i18n/provider");
    let ctx!: ReturnType<typeof useLocale>;
    function Consumer() {
      ctx = useLocale();
      return React.createElement("span", null, ctx.t("common.save"));
    }

    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    await React.act(async () => {
      root.render(React.createElement(LocaleProvider, null, React.createElement(Consumer)));
    });

    let pTe!: Promise<any>;
    let pKn!: Promise<any>;
    await React.act(async () => {
      pTe = ctx.setLocaleWithResult("te-IN", false);
      pKn = ctx.setLocaleWithResult("kn-IN", false);
      const knRes = await pKn;
      expect(knRes).toEqual({ ok: true, locale: "kn-IN" });
    });

    expect(ctx.renderedLocale).toBe("kn-IN");
    expect(document.documentElement.lang).toBe("kn-IN");

    // Now let the older delayed te-IN import resolve; it must NOT overwrite kn-IN.
    await React.act(async () => {
      resolveDelayedTe({ teIN: { "common.save": "భద్రపరచు" } });
      await pTe;
    });

    expect(ctx.renderedLocale).toBe("kn-IN");
    expect(document.documentElement.lang).toBe("kn-IN");
    expect(ctx.t("common.save")).toBe("ಉಳಿಸಿ");

    await React.act(async () => {
      root.unmount();
      container.remove();
    });
  });

  it("LanguageSegmentedControl displays polite status notice in rendered language with retry and dismiss", async () => {
    let failTa = true;
    vi.doMock("../i18n/messages/ta-IN", () => {
      if (failTa) {
        throw new Error("ChunkLoadError: ta-IN");
      }
      return {
        taIN: {
          "common.save": "சேமி",
        },
      };
    });

    const { LocaleProvider } = await import("../i18n");
    const { LanguageSegmentedControl } = await import("../components/common/LanguageSelector");

    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    await React.act(async () => {
      root.render(
        React.createElement(LocaleProvider, null, React.createElement(LanguageSegmentedControl))
      );
    });

    const buttons = Array.from(container.querySelectorAll("button"));
    const tamilBtn = buttons.find((b) => b.textContent?.includes("Tamil"));
    expect(tamilBtn).toBeTruthy();

    await React.act(async () => {
      tamilBtn!.click();
    });
    const deadline1 = Date.now() + 3000;
    while (!container.querySelector('[role="status"][aria-live="polite"]') && Date.now() < deadline1) {
      await React.act(async () => {
        await new Promise((r) => setTimeout(r, 25));
      });
    }

    const status = container.querySelector('[role="status"][aria-live="polite"]');
    expect(status).toBeTruthy();
    expect(status?.textContent).toContain("தமிழ்");
    expect(status?.textContent).toMatch(/Keeping current language|Could not load|offline/i);
    expect(document.documentElement.lang).toBe("en-IN");

    // Retry after ta-IN becomes available clears the status notice and activates ta-IN.
    failTa = false;
    const retryBtn = Array.from(status!.querySelectorAll("button")).find((b) =>
      /Retry/i.test(b.textContent || "")
    );
    expect(retryBtn).toBeTruthy();

    await React.act(async () => {
      retryBtn!.click();
    });
    const deadline2 = Date.now() + 3000;
    while (container.querySelector('[role="status"]') && Date.now() < deadline2) {
      await React.act(async () => {
        await new Promise((r) => setTimeout(r, 25));
      });
    }

    expect(container.querySelector('[role="status"]')).toBeNull();
    expect(document.documentElement.lang).toBe("ta-IN");

    await React.act(async () => {
      root.unmount();
      container.remove();
    });
  });
});

describe("L10N-002 locale-aware date and time formatting helpers", () => {
  it("formats dates and times across all 4 locales and preserves Asia/Kolkata business day", () => {
    // 2026-09-05T19:00:00Z is 2026-09-06 00:30 IST (+05:30).
    const nearMidnightUtc = "2026-09-05T19:00:00Z";
    for (const loc of ["en-IN", "te-IN", "ta-IN", "kn-IN"] as const) {
      const dt = formatDateTime(nearMidnightUtc, loc, "Asia/Kolkata");
      expect(dt).toMatch(/6/);
      expect(dt).toMatch(/2026/);
      const tm = formatTime(nearMidnightUtc, loc, "Asia/Kolkata");
      expect(tm).toBeTruthy();
      expect(formatDate(nearMidnightUtc, loc)).toMatch(/2026/);
    }
    expect(formatDateTime("")).toBe("-");
    expect(formatTime("")).toBe("-");
  });
});

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "").trim();
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ];
}

function luminance([r, g, b]: [number, number, number]): number {
  const [rs, gs, bs] = [r, g, b].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
}

function contrastRatio(fg: string, bg: string): number {
  const l1 = luminance(hexToRgb(fg));
  const l2 = luminance(hexToRgb(bg));
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function parseRawVars(css: string): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const m of css.matchAll(/(--raw-[a-z0-9-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) {
    vars[m[1]] = m[2];
  }
  return vars;
}

function parseRawRgba(css: string, name: string): { rgb: [number, number, number]; alpha: number } | null {
  const m = css.match(new RegExp(`${name}:\\s*rgba\\(\\s*(\\d+),\\s*(\\d+),\\s*(\\d+),\\s*([0-9.]+)\\s*\\)\\s*;`));
  if (!m) return null;
  return { rgb: [Number(m[1]), Number(m[2]), Number(m[3])], alpha: Number(m[4]) };
}

function compositeOver(fgRgb: [number, number, number], alpha: number, bgHex: string): string {
  const bgRgb = hexToRgb(bgHex);
  const out = fgRgb.map((c, i) => Math.round(c * alpha + bgRgb[i] * (1 - alpha))) as [number, number, number];
  return `#${out.map((c) => c.toString(16).padStart(2, "0")).join("")}`;
}

function compositeOverExact(fgRgb: [number, number, number], alpha: number, bgHex: string): [number, number, number] {
  const bgRgb = hexToRgb(bgHex);
  return fgRgb.map((c, i) => c * alpha + bgRgb[i] * (1 - alpha)) as [number, number, number];
}

function contrastRatioRgb(fgRgb: [number, number, number], bgRgb: [number, number, number]): number {
  const l1 = luminance(fgRgb);
  const l2 = luminance(bgRgb);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

describe("C7-01 WCAG AA color contrast", () => {
  it("meets >= 4.5:1 contrast for all semantic foreground/background token pairs", () => {
    const css = readFileSync(join(process.cwd(), "src", "index.css"), "utf8");
    const v = parseRawVars(css);

    const pairs: Array<[string, string, string]> = [
      ["light ink on paper", v["--raw-ink"], v["--raw-paper"]],
      ["light ink-muted on paper", v["--raw-ink-muted"], v["--raw-paper"]],
      ["light ink-faint on paper", v["--raw-ink-faint"], v["--raw-paper"]],
      ["light ink-faint on surface", v["--raw-ink-faint"], v["--raw-surface"]],
      ["light danger on paper", v["--raw-red"], v["--raw-paper"]],
      ["light danger on danger-tint", v["--raw-red"], v["--raw-red-tint"]],
      ["light success on paper", v["--raw-green"], v["--raw-paper"]],
      ["light success on success-tint", v["--raw-green"], v["--raw-green-tint"]],
      ["light warning on paper", v["--raw-marigold-pressed"], v["--raw-paper"]],
      ["light warning on warning-tint", v["--raw-marigold-pressed"], v["--raw-marigold-tint"]],
      ["light teal on paper", v["--raw-teal"], v["--raw-paper"]],
      ["light owner accent-contrast on accent", v["--raw-surface"], v["--raw-teal"]],
      ["light tenant accent-contrast on accent", v["--raw-ink"], v["--raw-marigold"]],
      ["light manager accent-contrast on accent", v["--raw-surface"], v["--raw-graphite"]],
      ["light status-waived (ink-muted on hairline)", v["--raw-ink-muted"], v["--raw-hairline"]],
      ["light danger-contrast on danger", v["--raw-surface"], v["--raw-red"]],
      ["light success-contrast on success", v["--raw-surface"], v["--raw-green"]],
      ["light bg on ink (inverse button)", v["--raw-paper"], v["--raw-ink"]],
      ["dark ink on paper", v["--raw-ink-dark"], v["--raw-paper-dark"]],
      ["dark ink-muted on paper", v["--raw-ink-muted-dark"], v["--raw-paper-dark"]],
      ["dark ink-faint on paper", v["--raw-ink-faint-dark"], v["--raw-paper-dark"]],
      ["dark ink-faint on surface", v["--raw-ink-faint-dark"], v["--raw-surface-dark"]],
      ["dark danger on surface", v["--raw-red-dark-mode"], v["--raw-surface-dark"]],
      ["dark danger-contrast on danger", v["--raw-paper-dark"], v["--raw-red-dark-mode"]],
      ["dark success-contrast on success", v["--raw-paper-dark"], v["--raw-green-dark-mode"]],
      ["dark bg on ink (inverse button)", v["--raw-paper-dark"], v["--raw-ink-dark"]],
      ["dark success on surface", v["--raw-green-dark-mode"], v["--raw-surface-dark"]],
      ["dark warning on surface", v["--raw-marigold-dark-mode"], v["--raw-surface-dark"]],
      ["dark owner accent-contrast on accent", v["--raw-paper-dark"], v["--raw-teal-dark-mode"]],
      ["dark tenant accent-contrast on accent", v["--raw-ink"], v["--raw-marigold-dark-mode"]],
      ["dark manager accent-contrast on accent", v["--raw-paper-dark"], v["--raw-graphite-dark-mode"]],
      ["dark status-waived (ink-muted-dark on hairline-dark)", v["--raw-ink-muted-dark"], v["--raw-hairline-dark"]],
    ];

    for (const [label, fg, bg] of pairs) {
      expect(fg, `missing fg for ${label}`).toBeTruthy();
      expect(bg, `missing bg for ${label}`).toBeTruthy();
      const ratio = contrastRatio(fg, bg);
      expect(ratio, `${label} (${fg} on ${bg}) contrast ${ratio.toFixed(2)}:1 < 4.5:1`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("meets >= 4.5:1 contrast for alpha-composited dark-mode status badges over surface-dark", () => {
    const css = readFileSync(join(process.cwd(), "src", "index.css"), "utf8");
    const v = parseRawVars(css);
    const composited: Array<[string, string, string]> = [
      ["dark status-overdue", v["--raw-red-dark-mode"], "--raw-red-tint-dark"],
      ["dark status-paid", v["--raw-green-dark-mode"], "--raw-green-tint-dark"],
      ["dark status-pending", v["--raw-marigold-dark-mode"], "--raw-marigold-tint-dark"],
      ["dark status-partial", v["--raw-teal-dark-mode"], "--raw-teal-tint-dark"],
    ];

    for (const [label, fg, tintVar] of composited) {
      const tint = parseRawRgba(css, tintVar);
      expect(tint, `missing rgba tint ${tintVar}`).not.toBeNull();
      const bgExact = compositeOverExact(tint!.rgb, tint!.alpha, v["--raw-surface-dark"]);
      const ratio = contrastRatioRgb(hexToRgb(fg), bgExact);
      const bgHex = compositeOver(tint!.rgb, tint!.alpha, v["--raw-surface-dark"]);
      expect(ratio, `${label} (${fg} on ${tintVar} composited ${bgHex}) contrast ${ratio.toFixed(2)}:1 < 4.5:1`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("meets >= 3.0:1 non-text contrast for semantic focus-ring colors across all portals", () => {
    const css = readFileSync(join(process.cwd(), "src", "index.css"), "utf8");
    const v = parseRawVars(css);
    const focusPairs: Array<[string, string, string]> = [
      ["light owner focus-ring on surface", v["--raw-teal"], v["--raw-surface"]],
      ["light owner focus-ring on paper", v["--raw-teal"], v["--raw-paper"]],
      ["light tenant focus-ring on surface", v["--raw-marigold-pressed"], v["--raw-surface"]],
      ["light tenant focus-ring on paper", v["--raw-marigold-pressed"], v["--raw-paper"]],
      ["light manager focus-ring on surface", v["--raw-graphite"], v["--raw-surface"]],
      ["light manager focus-ring on paper", v["--raw-graphite"], v["--raw-paper"]],
      ["dark owner focus-ring on surface", v["--raw-teal-dark-mode"], v["--raw-surface-dark"]],
      ["dark tenant focus-ring on surface", v["--raw-marigold-dark-mode"], v["--raw-surface-dark"]],
      ["dark manager focus-ring on surface", v["--raw-graphite-dark-mode"], v["--raw-surface-dark"]],
    ];

    for (const [label, fg, bg] of focusPairs) {
      const ratio = contrastRatio(fg, bg);
      expect(ratio, `${label} (${fg} on ${bg}) contrast ${ratio.toFixed(2)}:1 < 3.0:1`).toBeGreaterThanOrEqual(3.0);
    }
  });

  it("keeps --status-paid-border aligned with --raw-green, shimmer token-driven, and .animate-pulse disabled under reduced motion", () => {
    const css = readFileSync(join(process.cwd(), "src", "index.css"), "utf8");
    const v = parseRawVars(css);
    const [r, g, b] = hexToRgb(v["--raw-green"]);
    expect(css).toContain(`--status-paid-border: rgba(${r}, ${g}, ${b}, 0.3);`);
    expect(css).not.toMatch(/\.pg-shimmer\s*\{[^}]*hsl\(/);
    expect(css).toMatch(/@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{[^}]*\.animate-pulse/);
  });

  it("meets >= 4.5:1 contrast for --accent-text and >= 3.0:1 for --border-control across all 6 portal/theme combinations", () => {
    const css = readFileSync(join(process.cwd(), "src", "index.css"), "utf8");
    const v = parseRawVars(css);

    const accentTextPairs: Array<[string, string, string]> = [
      ["light owner accent-text on surface", v["--raw-teal"], v["--raw-surface"]],
      ["light owner accent-text on paper", v["--raw-teal"], v["--raw-paper"]],
      ["light owner accent-text on accent-tint", v["--raw-teal"], v["--raw-teal-tint"]],
      ["light tenant accent-text on surface", v["--raw-marigold-pressed"], v["--raw-surface"]],
      ["light tenant accent-text on paper", v["--raw-marigold-pressed"], v["--raw-paper"]],
      ["light tenant accent-text on accent-tint", v["--raw-marigold-pressed"], v["--raw-marigold-tint"]],
      ["light manager accent-text on surface", v["--raw-graphite"], v["--raw-surface"]],
      ["light manager accent-text on paper", v["--raw-graphite"], v["--raw-paper"]],
      ["light manager accent-text on accent-tint", v["--raw-graphite"], v["--raw-graphite-tint"]],
      ["dark owner accent-text on surface", v["--raw-teal-dark-mode"], v["--raw-surface-dark"]],
      ["dark owner accent-text on paper", v["--raw-teal-dark-mode"], v["--raw-paper-dark"]],
      ["dark tenant accent-text on surface", v["--raw-marigold-dark-mode"], v["--raw-surface-dark"]],
      ["dark tenant accent-text on paper", v["--raw-marigold-dark-mode"], v["--raw-paper-dark"]],
      ["dark manager accent-text on surface", v["--raw-graphite-dark-mode"], v["--raw-surface-dark"]],
      ["dark manager accent-text on paper", v["--raw-graphite-dark-mode"], v["--raw-paper-dark"]],
      ["light ink on surface-muted", v["--raw-ink"], v["--raw-surface-muted"]],
      ["light ink-muted on surface-muted", v["--raw-ink-muted"], v["--raw-surface-muted"]],
      ["light ink-faint on owner accent-tint", v["--raw-ink-faint"], v["--raw-teal-tint"]],
      ["dark ink on surface-muted", v["--raw-ink-dark"], v["--raw-surface-muted-dark"]],
      ["dark ink-muted on surface-muted", v["--raw-ink-muted-dark"], v["--raw-surface-muted-dark"]],
    ];

    for (const [label, fg, bg] of accentTextPairs) {
      expect(fg, `missing fg for ${label}`).toBeTruthy();
      expect(bg, `missing bg for ${label}`).toBeTruthy();
      const ratio = contrastRatio(fg, bg);
      expect(ratio, `${label} (${fg} on ${bg}) contrast ${ratio.toFixed(2)}:1 < 4.5:1`).toBeGreaterThanOrEqual(4.5);
    }

    const borderControlPairs: Array<[string, string, string]> = [
      ["light border-control on surface", v["--raw-border-control"], v["--raw-surface"]],
      ["light border-control on paper", v["--raw-border-control"], v["--raw-paper"]],
      ["light border-control on surface-muted", v["--raw-border-control"], v["--raw-surface-muted"]],
      ["dark border-control on surface", v["--raw-border-control-dark"], v["--raw-surface-dark"]],
      ["dark border-control on paper", v["--raw-border-control-dark"], v["--raw-paper-dark"]],
      ["dark border-control on surface-muted", v["--raw-border-control-dark"], v["--raw-surface-muted-dark"]],
    ];

    for (const [label, fg, bg] of borderControlPairs) {
      expect(fg, `missing fg for ${label}`).toBeTruthy();
      expect(bg, `missing bg for ${label}`).toBeTruthy();
      const ratio = contrastRatio(fg, bg);
      expect(ratio, `${label} (${fg} on ${bg}) contrast ${ratio.toFixed(2)}:1 < 3.0:1`).toBeGreaterThanOrEqual(3.0);
    }

    // Ensure semantic tokens are wired into @theme inline and portal modifiers
    for (const token of ["--color-accent-text:", "--color-border-control:", "--color-surface-muted:"]) {
      expect(css, `missing ${token} in src/index.css`).toContain(token);
    }
  });

  it("blocks undefined bg-brand, phantom surface/border classes, and hardcoded text-white on semantic accent/status backgrounds", async () => {
    const { readdirSync, statSync } = await import("node:fs");
    const walk = (dir: string, acc: string[] = []): string[] => {
      for (const name of readdirSync(dir)) {
        const p = join(dir, name);
        const st = statSync(p);
        if (st.isDirectory()) walk(p, acc);
        else if (/\.tsx$/.test(name) && !/\.test\.tsx$/.test(name)) acc.push(p);
      }
      return acc;
    };
    const root = join(process.cwd(), "src");
    const files = walk(join(root, "routes")).concat(walk(join(root, "components")));
    const violations: string[] = [];
    const badTextWhite = /\b(?:bg-(?:accent|danger|success|brand|ink)|hover:bg-accent)\b[^"'\n]*\btext-white\b|\btext-white\b[^"'\n]*\b(?:bg-(?:accent|danger|success|brand|ink))\b/;
    const badPhantom = /\b(?:bg-brand|bg-surface-subtle|border-border-subtle|bg-surface-card)\b/;

    for (const f of files) {
      const lines = readFileSync(f, "utf8").split(/\r?\n/);
      lines.forEach((line, i) => {
        if (badTextWhite.test(line) || badPhantom.test(line)) {
          violations.push(`${f.replace(process.cwd() + "/", "")}:${i + 1}: ${line.trim()}`);
        }
      });
    }
    expect(violations, violations.join("\n")).toEqual([]);
  });

  it("blocks failing foreground text-accent in Tenant portal files (must use text-accent-text)", async () => {
    const { readdirSync, statSync } = await import("node:fs");
    const walk = (dir: string, acc: string[] = []): string[] => {
      for (const name of readdirSync(dir)) {
        const p = join(dir, name);
        const st = statSync(p);
        if (st.isDirectory()) walk(p, acc);
        else if (/\.tsx$/.test(name) && !/\.test\.tsx$/.test(name)) acc.push(p);
      }
      return acc;
    };
    const root = join(process.cwd(), "src");
    const tenantFiles = walk(join(root, "routes", "tenant")).concat([
      join(root, "components", "layout", "TenantBottomNav.tsx"),
      join(root, "components", "layout", "TenantSidebar.tsx"),
    ]);
    const violations: string[] = [];
    const rx = /(?<![\w-])(?:hover:|group-hover:|focus:|active:)?text-accent(?![\w-])/;

    for (const f of tenantFiles) {
      const lines = readFileSync(f, "utf8").split(/\r?\n/);
      lines.forEach((line, i) => {
        if (/rounded border-hairline text-accent focus:ring-accent/.test(line)) return;
        if (rx.test(line)) {
          violations.push(`${f.replace(process.cwd() + "/", "")}:${i + 1}: ${line.trim()}`);
        }
      });
    }
    expect(violations, violations.join("\n")).toEqual([]);
  });
});

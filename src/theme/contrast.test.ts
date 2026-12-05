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
      ["dark ink on paper", v["--raw-ink-dark"], v["--raw-paper-dark"]],
      ["dark ink-muted on paper", v["--raw-ink-muted-dark"], v["--raw-paper-dark"]],
      ["dark ink-faint on paper", v["--raw-ink-faint-dark"], v["--raw-paper-dark"]],
      ["dark ink-faint on surface", v["--raw-ink-faint-dark"], v["--raw-surface-dark"]],
      ["dark danger on surface", v["--raw-red-dark-mode"], v["--raw-surface-dark"]],
      ["dark success on surface", v["--raw-green-dark-mode"], v["--raw-surface-dark"]],
      ["dark warning on surface", v["--raw-marigold-dark-mode"], v["--raw-surface-dark"]],
    ];

    for (const [label, fg, bg] of pairs) {
      expect(fg, `missing fg for ${label}`).toBeTruthy();
      expect(bg, `missing bg for ${label}`).toBeTruthy();
      const ratio = contrastRatio(fg, bg);
      expect(ratio, `${label} (${fg} on ${bg}) contrast ${ratio.toFixed(2)}:1 < 4.5:1`).toBeGreaterThanOrEqual(4.5);
    }
  });
});

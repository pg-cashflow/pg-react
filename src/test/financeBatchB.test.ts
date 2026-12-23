import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const FINANCE_DIR = join(process.cwd(), "src", "routes", "owner", "finance");

function parseControlTags(src: string): string[] {
  const tags: string[] = [];
  const re = /<(input|select|textarea)\b/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    let i = m.index + m[0].length;
    let brace = 0;
    let quote: string | null = null;
    while (i < src.length) {
      const ch = src[i];
      if (quote) {
        if (ch === "\\" && quote !== "`") i++;
        else if (ch === quote) quote = null;
      } else if (ch === '"' || ch === "'" || ch === "`") {
        quote = ch;
      } else if (ch === "{") {
        brace++;
      } else if (ch === "}") {
        brace = Math.max(0, brace - 1);
      } else if (ch === ">" && brace === 0) {
        break;
      }
      i++;
    }
    const tag = src.slice(m.index, i + 1);
    if (!/type\s*=\s*["']hidden["']/.test(tag)) {
      tags.push(tag);
    }
  }
  return tags;
}

describe("Batch B — Owner Finance consistency (9 canonical routes)", () => {
  it("DC-03: FinanceNav localizes all 9 labels, exposes aria-current, and includes mobile scroll fade cue", () => {
    const src = readFileSync(
      join(process.cwd(), "src", "components", "owner", "FinanceNav.tsx"),
      "utf8"
    );
    expect(src).toContain('aria-label={t("owner.finance.navLabel")}');
    expect(src).toContain('aria-current={isActive ? "page" : undefined}');
    expect(src).toContain("t-label");
    expect(src).toContain("min-h-[40px]");
    expect(src).toContain("bg-gradient-to-l from-bg to-transparent");
    expect(src).not.toContain('label: "Overview"');
    expect(src).not.toContain('label: "Month Close"');
  });

  it("DC-04: all 9 canonical Owner Finance routes wrap data fetching in <QueryState>", () => {
    const files = readdirSync(FINANCE_DIR).filter((f) => f.endsWith(".tsx"));
    expect(files).toHaveLength(9);
    for (const file of files) {
      const src = readFileSync(join(FINANCE_DIR, file), "utf8");
      expect(src, `${file} must import and render QueryState`).toContain("<QueryState");
    }
  });

  it("DC-01D: every interactive control across all 9 Owner Finance routes uses border-border-control", () => {
    const files = readdirSync(FINANCE_DIR).filter((f) => f.endsWith(".tsx"));
    const offenders: string[] = [];
    for (const file of files) {
      const src = readFileSync(join(FINANCE_DIR, file), "utf8");
      for (const tag of parseControlTags(src)) {
        if (/border-hairline/.test(tag) || !/border-border-control/.test(tag)) {
          offenders.push(`${file}: ${tag.slice(0, 80)}`);
        }
      }
    }
    expect(offenders, `Finance controls missing border-border-control:\n${offenders.join("\n")}`).toEqual([]);
  });

  it("DC-01D: finance/index.tsx uses semantic success/danger tints instead of raw /10 opacity", () => {
    const src = readFileSync(join(FINANCE_DIR, "index.tsx"), "utf8");
    expect(src).not.toContain("bg-success/10");
    expect(src).not.toContain("bg-danger/10");
    expect(src).toContain("bg-success-tint");
    expect(src).toContain("bg-danger-tint");
  });
});

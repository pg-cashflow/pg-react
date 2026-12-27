import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = join(process.cwd(), "src");

function walkTsx(dir: string, acc: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walkTsx(p, acc);
    else if (/\.tsx$/.test(name) && !/\.test\.tsx$/.test(name)) acc.push(p);
  }
  return acc;
}

describe("Phase 3 & 4A semantic accessibility regressions", () => {
  it("gives every <nav> landmark an accessible aria-label", () => {
    const violations: string[] = [];
    for (const f of walkTsx(ROOT)) {
      const lines = readFileSync(f, "utf8").split(/\r?\n/);
      lines.forEach((line, i) => {
        if (/<nav\b/.test(line) && !/aria-label=/.test(lines.slice(i, i + 5).join(" "))) {
          violations.push(`${f.replace(process.cwd() + "\\", "")}:${i + 1}: ${line.trim()}`);
        }
      });
    }
    expect(violations, violations.join("\n")).toEqual([]);
  });

  it("blocks window.confirm() and window.alert() in routes and components", () => {
    const violations: string[] = [];
    const files = walkTsx(join(ROOT, "routes")).concat(walkTsx(join(ROOT, "components")));
    for (const f of files) {
      const lines = readFileSync(f, "utf8").split(/\r?\n/);
      lines.forEach((line, i) => {
        if (/\bwindow\.(confirm|alert|prompt)\s*\(/.test(line)) {
          violations.push(`${f.replace(process.cwd() + "\\", "")}:${i + 1}: ${line.trim()}`);
        }
      });
    }
    expect(violations, violations.join("\n")).toEqual([]);
  });

  it("ensures every non-drawer fixed overlay uses Dialog or role='dialog'", () => {
    const drawerAllowlist = new Set(["Sidebar.tsx", "TenantSidebar.tsx"]);
    const violations: string[] = [];
    for (const f of walkTsx(ROOT)) {
      const base = f.split(/[/\\]/).pop() ?? "";
      if (drawerAllowlist.has(base)) continue;
      const src = readFileSync(f, "utf8");
      if (/fixed inset-0/.test(src) && !/role=["']dialog["']|<Dialog\b/.test(src)) {
        violations.push(f.replace(process.cwd() + "\\", ""));
      }
    }
    expect(violations, violations.join("\n")).toEqual([]);
  });

  it("sets aria-current on active FinanceNav tab", () => {
    const src = readFileSync(join(ROOT, "components", "owner", "FinanceNav.tsx"), "utf8");
    expect(src).toContain('aria-current={isActive ? "page" : undefined}');
    expect(src).toContain('aria-label={t("owner.finance.navLabel")}');
  });

  it("uses tabular numeric formatting (AmountBadge or t-amount) on all 9 Finance routes", () => {
    const financeDir = join(ROOT, "routes", "owner", "finance");
    const routes = readdirSync(financeDir).filter((n) => n.endsWith(".tsx"));
    expect(routes).toHaveLength(9);
    for (const r of routes) {
      const src = readFileSync(join(financeDir, r), "utf8");
      expect(
        /\b(AmountBadge|t-amount)\b/.test(src),
        `${r} is missing AmountBadge or t-amount`
      ).toBe(true);
    }
  });

  it("gives MfaChallengePanel role='alert' error banner and explicit input labels", () => {
    const src = readFileSync(join(ROOT, "components", "auth", "MfaChallengePanel.tsx"), "utf8");
    expect(src).toContain('role="alert"');
    const ariaLabels = src.match(/aria-label=/g) ?? [];
    expect(ariaLabels.length).toBeGreaterThanOrEqual(4);
  });

  it("keeps GlobalSearch, invite, and manager meters controls programmatically named", () => {
    const gs = readFileSync(join(ROOT, "components", "search", "GlobalSearch.tsx"), "utf8");
    expect(gs).toContain('aria-label="Search tenants, dues, and navigation"');

    const invite = readFileSync(join(ROOT, "routes", "invite.tsx"), "utf8");
    expect(invite).toContain('aria-label={t("invite.placeholder")}');

    const meters = readFileSync(join(ROOT, "routes", "manager", "meters.tsx"), "utf8");
    expect((meters.match(/aria-label=/g) ?? []).length).toBeGreaterThanOrEqual(6);
  });
});

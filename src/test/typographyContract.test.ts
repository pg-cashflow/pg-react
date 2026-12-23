import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

describe("Batch A typography & TopBar contract", () => {
  const css = readFileSync(join(process.cwd(), "src", "index.css"), "utf8");
  const topBar = readFileSync(
    join(process.cwd(), "src", "components", "layout", "TopBar.tsx"),
    "utf8"
  );

  it("defines semantic .t-page-title, .t-label, and .t-table recipes reusing the existing scale", () => {
    expect(css).toMatch(/\.t-page-title\s*\{\s*font-size:\s*18px;\s*line-height:\s*24px;\s*font-weight:\s*700;/);
    expect(css).toMatch(/\.t-body-sm,\s*\.t-table\s*\{\s*font-size:\s*13px;\s*line-height:\s*18px;\s*font-weight:\s*400;/);
    expect(css).toMatch(/\.t-caption,\s*\.t-label\s*\{\s*font-size:\s*12px;\s*line-height:\s*16px;\s*font-weight:\s*500;/);
  });

  it("inherits Indic script (te-IN, ta-IN, kn-IN) adjustments for .t-table and .t-label", () => {
    for (const locale of ["te-IN", "ta-IN", "kn-IN"]) {
      expect(css).toContain(`:lang(${locale}) .t-table`);
      expect(css).toContain(`:lang(${locale}) .t-label`);
    }
  });

  it("renders TopBar h1 with .t-page-title, uses text-accent-text on the PWA badge, and localizes sidebar tooltips", () => {
    expect(topBar).toContain('titleAs === "h1" ? "t-page-title" : "t-h3"');
    expect(topBar).not.toContain('bg-accent-tint text-accent t-micro');
    expect(topBar).toContain('bg-accent-tint text-accent-text t-micro');
    expect(topBar).toContain('t("topbar.collapseSidebar")');
    expect(topBar).toContain('t("topbar.collapseSidebarTitle")');
    expect(topBar).toContain('t("topbar.pinSidebar")');
    expect(topBar).toContain('t("topbar.pinSidebarTitle")');
  });
});

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

describe("prefers-reduced-motion accessibility", () => {
  it("disables all non-essential keyframe animations in src/index.css", () => {
    const css = readFileSync(resolve(process.cwd(), "src/index.css"), "utf8");
    const match = css.match(/@media\s*\(\s*prefers-reduced-motion:\s*reduce\s*\)\s*\{([\s\S]*?\})\s*\}/);
    expect(match).not.toBeNull();
    const block = match![1];

    for (const cls of [
      ".pg-flame-flicker",
      ".pg-shimmer",
      ".pg-fetching",
      ".animate-shake",
      ".animate-step-in",
    ]) {
      expect(block).toContain(cls);
    }
    expect(block).toContain("animation: none");
  });
});

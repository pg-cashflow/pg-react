import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { extractMessagesFromSource, extractPlaceholders, scanTsxForLiterals } from "./check-i18n.mjs";

describe("C7-02 AST i18n scanner", () => {
  it("detects multi-line JSX text, attributes, expressions, and fallback strings", () => {
    const sample = `
      export function Demo() {
        const msg = err ?? "Fallback error text";
        return (
          <div aria-label="Close dialog" title="More info">
            <input placeholder="Enter name" />
            <span>
              Multi line
              hardcoded copy
            </span>
            {"Inline literal"}
          </div>
        );
      }
    `;
    const hits = scanTsxForLiterals("Demo.tsx", sample);
    assert.equal(hits.length, 6);
    assert.ok(hits.some((h) => h.text.includes("Multi line hardcoded copy")));
    assert.ok(hits.some((h) => h.text === "Close dialog"));
    assert.ok(hits.some((h) => h.text === "Enter name"));
    assert.ok(hits.some((h) => h.text === "Fallback error text"));
  });

  it("extracts locale keys and interpolation placeholders via TS AST", () => {
    const src = `const m = { "a.b": "Hello {name}", "c.d": "{count, plural, one {# item} other {# items}}" };`;
    const map = extractMessagesFromSource("en.ts", src);
    assert.equal(map.size, 2);
    assert.deepEqual([...extractPlaceholders(map.get("a.b"))], ["name"]);
    assert.deepEqual([...extractPlaceholders(map.get("c.d"))], ["count"]);
  });
});

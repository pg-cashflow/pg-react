import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const workflowPath = path.resolve(__dirname, "../.github/workflows/test.yml");

test("C10-05: test.yml sets persist-credentials: false on every actions/checkout step", () => {
  const yml = fs.readFileSync(workflowPath, "utf8");
  const checkoutCount = (yml.match(/uses:\s*actions\/checkout@/g) || []).length;
  const disabledCount = (yml.match(/persist-credentials:\s*false/g) || []).length;
  assert.ok(checkoutCount >= 2, `expected >=2 checkout steps, got ${checkoutCount}`);
  assert.equal(
    disabledCount,
    checkoutCount,
    `expected persist-credentials: false on all ${checkoutCount} checkouts, found ${disabledCount}`,
  );
});

test("C10-06: test.yml runs npm audit after npm ci", () => {
  const yml = fs.readFileSync(workflowPath, "utf8");
  const ciIdx = yml.indexOf("npm ci");
  const auditIdx = yml.indexOf("npm audit");
  assert.ok(ciIdx !== -1, "expected npm ci in test.yml");
  assert.ok(auditIdx !== -1, "expected npm audit in test.yml");
  assert.ok(auditIdx > ciIdx, "expected npm audit to run after npm ci");
});

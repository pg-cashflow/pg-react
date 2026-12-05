import { readdirSync, readFileSync, statSync, existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const ROOT = join(process.cwd(), "src");
const MESSAGES_DIR = join(ROOT, "i18n", "messages");
const LOCALES = ["en-IN", "te-IN", "ta-IN", "kn-IN"];

// Ratchet baseline ceiling: build fails if AST-detected literal strings exceed this limit.
// As files are converted to t(), decrease this number to prevent future regressions.
const BASELINE_LITERAL_CEILING = 557;

const SKIP_FILES = new Set([
  "landing.tsx",
  "terms.tsx",
  "privacy.tsx",
  "refund-policy.tsx",
  "contact.tsx",
  "PublicPolicyLayout.tsx",
]);
const SKIP_DIRS = new Set(["ui", "assets"]);

/**
 * Extracts message keys and their string values from a TypeScript locale file via AST.
 */
export function extractMessagesFromSource(filePath, content) {
  const source = ts.createSourceFile(filePath, content, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const messages = new Map();
  const visit = (node) => {
    if (ts.isPropertyAssignment(node) && ts.isStringLiteral(node.name) && ts.isStringLiteral(node.initializer)) {
      messages.set(node.name.text, node.initializer.text);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return messages;
}

/**
 * Extracts ICU / interpolation placeholder names (e.g., {count}, {amount}) from a message string.
 */
export function extractPlaceholders(msg) {
  const names = new Set();
  for (const m of msg.matchAll(/\{([a-zA-Z0-9_]+)(?:,[^}]*)?\}/g)) {
    names.add(m[1]);
  }
  return names;
}

export function hasVisibleWords(value) {
  const normalized = value
    .replace(/&(?:amp|nbsp|quot|apos|lt|gt);/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (/^[0-9\s₹$%#&+\-*/=.,:;!?()[\]|•↵✓×—–_\\]+$/.test(normalized)) {
    return "";
  }
  if (/^(div|span|button|svg|path|class|className|id|src|href|Promise)$/i.test(normalized)) {
    return "";
  }
  return /[A-Za-z]{2,}/.test(normalized) ? normalized : "";
}

/**
 * Scans a TSX/JSX file using the TypeScript compiler AST for hardcoded UI text,
 * accessibility/form attributes, string expressions, and || / ?? string fallbacks.
 */
export function scanTsxForLiterals(filePath, content) {
  const lines = content.split(/\r?\n/);
  const source = ts.createSourceFile(filePath, content, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const hits = [];

  const record = (node, text) => {
    const pos = source.getLineAndCharacterOfPosition(node.getStart(source));
    if (lines[pos.line] && lines[pos.line].includes("lint-allow-i18n")) {
      return;
    }
    hits.push({ filePath, line: pos.line + 1, text });
  };

  const visit = (node) => {
    if (ts.isJsxText(node)) {
      const text = hasVisibleWords(node.getText(source));
      if (text) record(node, text);
    }
    if (ts.isJsxAttribute(node) && ["aria-label", "placeholder", "title", "alt"].includes(node.name.getText(source))) {
      const initializer = node.initializer;
      if (initializer && ts.isStringLiteral(initializer)) {
        const text = hasVisibleWords(initializer.text);
        if (text) record(initializer, text);
      }
    }
    if (
      ts.isBinaryExpression(node) &&
      (node.operatorToken.kind === ts.SyntaxKind.BarBarToken ||
        node.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken) &&
      ts.isStringLiteral(node.right)
    ) {
      const text = hasVisibleWords(node.right.text);
      if (text) record(node.right, text);
    }
    if (ts.isJsxExpression(node) && node.expression && ts.isStringLiteral(node.expression)) {
      const text = hasVisibleWords(node.expression.text);
      if (text) record(node.expression, text);
    }
    ts.forEachChild(node, visit);
  };

  visit(source);
  return hits;
}

function walk(dir, acc = []) {
  if (!existsSync(dir)) return acc;
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) {
      walk(p, acc);
    } else if (/\.(tsx|jsx)$/.test(name) && !name.includes(".test.") && !name.includes(".spec.")) {
      if (!SKIP_FILES.has(name)) {
        acc.push(p);
      }
    }
  }
  return acc;
}

function main() {
  let parityHits = 0;

  const basePath = join(MESSAGES_DIR, "en-IN.ts");
  if (!existsSync(basePath)) {
    console.error(`[ERROR] Message file not found: ${basePath}`);
    process.exit(1);
  }
  const baseMessages = extractMessagesFromSource(basePath, readFileSync(basePath, "utf8"));
  console.log(`[i18n] Base locale en-IN has ${baseMessages.size} keys.`);

  for (const loc of LOCALES.slice(1)) {
    const locPath = join(MESSAGES_DIR, `${loc}.ts`);
    if (!existsSync(locPath)) {
      console.error(`[ERROR] Message file not found: ${locPath}`);
      process.exit(1);
    }
    const locMessages = extractMessagesFromSource(locPath, readFileSync(locPath, "utf8"));
    const missing = [];
    const extra = [];
    const placeholderMismatches = [];

    for (const [k, baseVal] of baseMessages.entries()) {
      if (!locMessages.has(k)) {
        missing.push(k);
        continue;
      }
      const baseVars = extractPlaceholders(baseVal);
      const locVars = extractPlaceholders(locMessages.get(k));
      const missingVars = [...baseVars].filter((v) => !locVars.has(v));
      const extraVars = [...locVars].filter((v) => !baseVars.has(v));
      if (missingVars.length > 0 || extraVars.length > 0) {
        placeholderMismatches.push(`${k} (missing=[${missingVars.join(",")}], extra=[${extraVars.join(",")}])`);
      }
    }
    for (const k of locMessages.keys()) {
      if (!baseMessages.has(k)) extra.push(k);
    }

    if (missing.length > 0 || extra.length > 0 || placeholderMismatches.length > 0) {
      console.error(`[i18n DRIFT] ${loc} mismatch:`);
      if (missing.length > 0) {
        console.error(`  Missing ${missing.length} keys: ${missing.slice(0, 10).join(", ")}${missing.length > 10 ? "..." : ""}`);
      }
      if (extra.length > 0) {
        console.error(`  Extra ${extra.length} keys: ${extra.slice(0, 10).join(", ")}${extra.length > 10 ? "..." : ""}`);
      }
      if (placeholderMismatches.length > 0) {
        console.error(`  Placeholder mismatches (${placeholderMismatches.length}): ${placeholderMismatches.slice(0, 5).join("; ")}`);
      }
      parityHits++;
    } else {
      console.log(`[i18n] ${loc} has 100% key and placeholder parity with en-IN (${locMessages.size} keys).`);
    }
  }

  const files = walk(join(ROOT, "routes")).concat(walk(join(ROOT, "components")));
  let literalHits = 0;
  const hitsByFile = new Map();

  for (const f of files) {
    const content = readFileSync(f, "utf8");
    const hits = scanTsxForLiterals(f, content);
    for (const h of hits) {
      if (literalHits < 20) {
        console.warn(`[i18n AST LITERAL] ${h.filePath}:${h.line} -> "${h.text}"`);
      }
      literalHits++;
      hitsByFile.set(f, (hitsByFile.get(f) || 0) + 1);
    }
  }

  console.log(`\n[i18n AST SCAN] Found ${literalHits} hardcoded literal strings across ${hitsByFile.size} of ${files.length} files.`);

  const CRITICAL_COPY_FILES = [
    join(ROOT, "components", "shared", "TenantKYCCard.tsx"),
    join(ROOT, "components", "owner", "RefundModal.tsx"),
  ];
  let criticalLiteralHits = 0;
  for (const filePath of CRITICAL_COPY_FILES) {
    if (!existsSync(filePath)) {
      console.error(`[i18n AST] Critical component missing: ${filePath}`);
      criticalLiteralHits++;
      continue;
    }
    const hits = scanTsxForLiterals(filePath, readFileSync(filePath, "utf8"));
    for (const h of hits) {
      console.warn(`[i18n AST CRITICAL] ${h.filePath}:${h.line} -> "${h.text}"`);
      criticalLiteralHits++;
    }
  }
  console.log(`[i18n AST] Critical KYC/refund components: ${criticalLiteralHits} hardcoded UI strings across ${CRITICAL_COPY_FILES.length} files.`);
  console.log(`[i18n RATCHET] Current baseline ceiling: ${BASELINE_LITERAL_CEILING}`);

  if (process.argv.includes("--update-baseline")) {
    if (parityHits > 0 || criticalLiteralHits > 0) {
      console.error(`[FAIL] Cannot update i18n baseline: parityErrors=${parityHits}, criticalLiteralHits=${criticalLiteralHits}`);
      process.exit(1);
    }
    const selfPath = fileURLToPath(import.meta.url);
    const selfContent = readFileSync(selfPath, "utf8");
    const updatedContent = selfContent.replace(
      /const BASELINE_LITERAL_CEILING = \d+;/,
      `const BASELINE_LITERAL_CEILING = ${literalHits};`
    );
    writeFileSync(selfPath, updatedContent, "utf8");
    console.log(`[i18n RATCHET] Updated BASELINE_LITERAL_CEILING to ${literalHits}.`);
    process.exit(0);
  }

  let ratchetViolation = false;
  if (literalHits > BASELINE_LITERAL_CEILING) {
    const delta = literalHits - BASELINE_LITERAL_CEILING;
    console.error(`\n[FAIL] i18n ratchet tripped: ${literalHits} literal strings found (+${delta} above limit of ${BASELINE_LITERAL_CEILING}).`);
    console.error(`New hardcoded strings are blocked. Wrap user-facing text in t() or add inline /* lint-allow-i18n */.`);
    ratchetViolation = true;
  } else if (literalHits < BASELINE_LITERAL_CEILING) {
    const reduction = BASELINE_LITERAL_CEILING - literalHits;
    console.log(`\n[RATCHET PROGRESS] Literal strings decreased by ${reduction} (now ${literalHits}, baseline was ${BASELINE_LITERAL_CEILING}).`);
    console.log(`Run 'node scripts/check-i18n.mjs --update-baseline' to lock in this progress.`);
  }

  if (parityHits > 0 || ratchetViolation || criticalLiteralHits > 0) {
    console.error(`\n[FAIL] i18n check failed: parityErrors=${parityHits}, ratchetViolation=${ratchetViolation}, criticalLiteralHits=${criticalLiteralHits}`);
    process.exit(1);
  } else {
    console.log("\n[OK] i18n check passed (AST parity intact, ratchet within limit).");
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main();
}

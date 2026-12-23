import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

function countAdjacentUnassociated(src: string): number {
  const htmlFors = new Set(
    [...src.matchAll(/htmlFor=(?:"([^"]+)"|\{`([^`]+)`\}|\{([^}]+)\})/g)].map(
      (m) => m[1] || m[2] || m[3]
    )
  );
  const labelSpans: Array<[number, number]> = [];
  const labelRe = /<label\b[^>]*>|<\/label>/g;
  const stack: number[] = [];
  let lm: RegExpExecArray | null;
  while ((lm = labelRe.exec(src))) {
    if (lm[0].startsWith("</")) {
      const start = stack.pop();
      if (start !== undefined) labelSpans.push([start, lm.index + lm[0].length]);
    } else if (!lm[0].endsWith("/>")) {
      stack.push(lm.index);
    }
  }
  const ctrlRe = /<(input|select|textarea)\b/g;
  let cm: RegExpExecArray | null;
  let unassociated = 0;
  while ((cm = ctrlRe.exec(src))) {
    let i = cm.index + cm[0].length;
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
    const tag = src.slice(cm.index, i + 1);
    if (/type\s*=\s*["']hidden["']/.test(tag)) continue;
    const hasAria = /aria-label\s*=|aria-labelledby\s*=/.test(tag);
    const idMatch = tag.match(/\bid=(?:"([^"]+)"|\{`([^`]+)`\}|\{([^}]+)\})/);
    const idVal = idMatch ? idMatch[1] || idMatch[2] || idMatch[3] : null;
    const isWrapped = labelSpans.some(([s, e]) => cm!.index > s && cm!.index < e);
    if (hasAria || isWrapped || (idVal && htmlFors.has(idVal))) continue;
    unassociated++;
  }
  return unassociated;
}

describe("Batch C — accessible form labels & /invite compatibility", () => {
  const migratedFiles = [
    "src/routes/owner/finance/budgets.tsx",
    "src/routes/owner/finance/capital.tsx",
    "src/routes/owner/finance/close.tsx",
    "src/routes/owner/finance/expenses.tsx",
    "src/routes/owner/finance/refunds.tsx",
    "src/routes/owner/finance/unapplied-receipts.tsx",
    "src/components/owner/RefundApprovalsPanel.tsx",
    "src/components/owner/BatchApprovalModal.tsx",
    "src/components/owner/LeavePolicyModal.tsx",
    "src/components/shared/ProofUploadForm.tsx",
    "src/routes/owner/kyc.tsx",
    "src/routes/tenant/community.tsx",
    "src/routes/manager/inspection-new.tsx",
    "src/routes/owner/facility.tsx",
    "src/components/owner/CreateStaffModal.tsx",
    "src/components/owner/SlotInviteCard.tsx",
    "src/components/owner/AddPropertyModal.tsx",
    "src/components/owner/CreatePayeeModal.tsx",
    "src/components/owner/RefundModal.tsx",
    "src/components/owner/MarkAttendanceModal.tsx",
    "src/routes/owner/dues.tsx",
  ];

  it("DC-05: achieves zero unassociated form controls across all 21 in-scope migrated files (64 / 64 controls)", () => {
    for (const rel of migratedFiles) {
      const src = readFileSync(join(process.cwd(), rel), "utf8");
      expect(
        countAdjacentUnassociated(src),
        `${rel} still has unassociated form controls`
      ).toBe(0);
    }
  });

  it("DC-07: redirects /invite to canonical / preserving search query parameters and hash", () => {
    const routerSrc = readFileSync(join(process.cwd(), "src", "router.tsx"), "utf8");
    expect(routerSrc).toContain('path: "/invite"');
    expect(routerSrc).toContain("search: location.search");
    expect(routerSrc).toContain("hash: location.hash || undefined");
    expect(routerSrc).toContain("replace: true");
  });

  it("DC-07: localizes landing.tsx FUNDAMENTALS, VERIFICATION_STEPS, and role benefits arrays", () => {
    const landingSrc = readFileSync(join(process.cwd(), "src", "routes", "landing.tsx"), "utf8");
    expect(landingSrc).toContain('t("landing.fundamentals.idTitle")');
    expect(landingSrc).toContain('t("landing.steps.1.title")');
    expect(landingSrc).toContain('t("landing.tenants.benefit1")');
    expect(landingSrc).toContain('t("landing.owners.benefit1")');
    expect(landingSrc).toContain('t("landing.wardens.benefit1")');
    expect(landingSrc).not.toContain('title: "Real identity, not a selfie photo"');
  });
});

# PG React — Prioritized Remediation Plan

**Companion to:** [DESIGN_ELEVATION_AUDIT.md](./DESIGN_ELEVATION_AUDIT.md) | [DESIGN_SYSTEM_GAPS.md](./DESIGN_SYSTEM_GAPS.md)  
**Status:** **PHASE 1 & PHASE 2 IMPLEMENTED (FOUNDATIONS COMPLETE)** — Subsequent route-level migration phases (Phase 3 & Phase 4) await separate approval based on these verified results.

---

## Traceability — Phase 1 & Phase 2 Completion

| ID | Deliverable | Status | Evidence |
| :--- | :--- | :---: | :--- |
| 1.1 | `--accent-text`, `--border-control`, `--surface-muted` tokens in `src/index.css` (`@theme inline`, light/dark, all 3 portals) + `--raw-ink-faint` tuned for teal-tint AA contrast | DONE | `src/index.css`, verified by `src/theme/contrast.test.ts` (6/6 passing) |
| 1.2 | Fix phantom `bg-surface-subtle` / `border-border-subtle` / `bg-surface-card` in `src/components/auth/MfaChallengePanel.tsx` | DONE | Replaced with `bg-surface-muted` / `border-border-control` / `bg-surface`; regression-blocked in `contrast.test.ts` |
| 1.3 | Define real reduced-motion-safe `.animate-in`, `.fade-in`, `.slide-in-from-bottom`, `.animate-spin-reverse` & broaden `@media (prefers-reduced-motion: reduce)` | DONE | `src/index.css`, verified by `src/test/reducedMotion.test.ts` (1/1 passing) |
| 1.4 | Synchronize `docs/DESIGN_SYSTEM.md` & `docs/CRAFT.md` (fix stale `text-white` CTA rule, document new tokens, `Dialog`, `FormField`, Indic `.t-*` rule) | DONE | `docs/DESIGN_SYSTEM.md`, `docs/CRAFT.md` |
| 2.1 | Reusable `Dialog` primitive (`src/components/shared/Dialog.tsx`) wrapping `useDialogFocusTrap` + tests | DONE (foundation only; existing 20+ overlays **not** migrated yet) | `src/components/shared/Dialog.test.tsx` (4/4 passing) |
| 2.2 | Reusable `FormField` primitive (`src/components/shared/FormField.tsx`) with `useId()`, `aria-invalid`, `aria-describedby`, `role="alert"`, `formControlClassName` + tests | DONE (foundation only; existing forms **not** migrated yet) | `src/components/shared/FormField.test.tsx` (2/2 passing) |
| 2.3 | Verification gates | PARTIAL | `npm run lint`: **PASS** (0 warnings, 0 errors, 255 files); `npm run build`: **PASS** (prerender smoke ok); `npm test`: **354/355 passed** (1 pre-existing unrelated failure: `src/test/i18n.test.ts:394` `error-codes.json` 98 vs `ERROR_CODES` 100); Live visual inspection: **`[UNVERIFIED]`** |

> **Important:** Creating `Dialog` and `FormField` does **not** close the existing overlay or unlabelled-control audit findings (F-01, F-06). Prioritize financial, authentication, and KYC dialogs first in the next approved phase.

---

## Traceability — Phase 3A Completion (Targeted Systemic Remediation)

| ID | Deliverable | Status | Evidence |
| :--- | :--- | :---: | :--- |
| 3A.0 | Pre-existing `src/test/i18n.test.ts:394` failure investigation (98 vs 100 error codes) | DOCUMENTED (UNTOUCHED) | `packages/types/index.ts` has 2 extra codes (`push.endpointInvalid`, `push.endpointConflict`); `src/i18n/error-codes.json` has 98 codes matching `pg-go` byte-for-byte (`scripts/check-error-codes.mjs` passes). Neither file is dirty or modified. |
| 3A.1 | Replace failing foreground `text-accent` → `text-accent-text` in Tenant portal + shared components | DONE | **75 replacements** across 22 files (5 checkbox `rounded border-hairline text-accent focus:ring-accent` controls intentionally preserved). Regression guard added to `src/theme/contrast.test.ts` (7/7 passing). |
| 3A.2 | Migrate critical financial, payment, refund, and KYC overlays to shared `Dialog` | DONE | Migrated 6 overlays in 5 components: `QRModal.tsx`, `BatchApprovalModal.tsx`, `RefundApprovalsPanel.tsx` (Approve + Reject modals), `RefundModal.tsx`, `TenantKYCCard.tsx` (`isModal` branch). |
| 3A.3 | Verification gates | PARTIAL (baseline failure documented) | `npm run lint`: **PASS** (0 warnings, 0 errors, 255 files); targeted suites: **11/11 files, 59/59 tests PASS**; `npm run build`: **PASS**; Full `npm test`: baseline `i18n.test.ts:394` pre-existing failure remains (not suppressed or altered); Live visual inspection: **`[UNVERIFIED]`**. |

---

## Approval Gate (Remaining Phases 3–4)

Explicitly deferred until separate approval:
- Remaining non-critical overlays (e.g., `AddPropertyModal`, `CreatePayeeModal`, `CreateStaffModal`, `LeavePolicyModal`, `MarkAttendanceModal`, `PayrollPreviewModal`, `QuickLayoutModal`, inline overlays).
- 19 missing route `<h1>` headings.
- Remaining unlabelled controls & `window.confirm()` in `owner/joins.tsx:180`.
- Broad route-level visual redesign & P3 cleanup.

---

## Phase 1 — Systemic Tokens, Phantom Classes & Docs Alignment (P0/P1 Foundations)

**Goal:** Fix broken CSS classes and systemic contrast bugs once at the token layer so every portal benefits immediately.

| ID | Task | Findings | Effort | Risk | Dependencies |
| :--- | :--- | :--- | :---: | :---: | :--- |
| 1.1 | Add `--accent-text`, `--border-control`, `--surface-muted` to `src/index.css` (`@theme inline` + light/dark + all 3 portals) | F-02, F-04 | S | Low | None |
| 1.2 | Fix `src/components/auth/MfaChallengePanel.tsx` phantom `bg-surface-subtle` / `border-border-subtle` | F-03 | S | Low | 1.1 |
| 1.3 | Add safe reduced-motion CSS keyframes (or remove dead `animate-in` / `fade-in` / `animate-spin-reverse` classes) & broaden `@media (prefers-reduced-motion: reduce)` | F-03, F-12 | S | Low | None |
| 1.4 | Update `docs/DESIGN_SYSTEM.md` (fix stale `text-white` CTA rule, document new tokens, `Dialog`, `FormField`, Indic `.t-*` rule) | Gap §5 | S | None | 1.1 |

**Verification:** `npm run lint`, contrast ratio re-check script, `npm test`, `npm run build`.

---

## Phase 2 — Shared Primitives & Accessibility Infrastructure (P0/P1 Core)

**Goal:** Provide reusable building blocks so individual routes stay small and consistent.

| ID | Task | Findings | Effort | Risk | Dependencies |
| :--- | :--- | :--- | :---: | :---: | :--- |
| 2.1 | Create shared `Dialog` shell wrapping `useDialogFocusTrap` (`role="dialog"`, `aria-modal`, `aria-labelledby`, `Escape`, focus return) | F-01 | M | Low | 1.1 |
| 2.2 | Create shared `FormField` wrapper (`useId`, `<label htmlFor>`, `aria-describedby`, `aria-invalid`, `border-control`) | F-04, F-06 | M | Low | 1.1 |
| 2.3 | Switch foreground `text-accent` → `text-accent-text` across shared/common components (`NotificationCenter`, `TenantKYCCard`, `PayPanel`, `QRModal`, `QueryState`, `LanguageSelector`, `PwaInstallPrompt`, etc.) | F-02 | M | Low | 1.1 |
| 2.4 | Add localized `aria-label` to `OtpInput` & `FinanceNav` (`<nav aria-label>`, `aria-current="page"`, i18n labels) & `TopBar` tooltips | F-07, F-14, F-15 | S | Low | None |
| 2.5 | Add `scripts/check-a11y-static.mjs` (non-blocking or ratchet) checking phantom tokens, `window.confirm`, `role="dialog"` on overlays, `<nav aria-label>` | Gap §3 | S | Low | 2.1 |

**Verification:** Unit tests for `Dialog` (focus trap, Escape, return) and `FormField`, plus full `npm run lint && npm test`.

---

## Phase 3 — Public, Auth & Core Owner Elevation (P0/P1/P2)

**Goal:** Elevate high-trust entry flows and core Owner money operations.

| ID | Task | Findings | Effort | Risk | Dependencies |
| :--- | :--- | :--- | :---: | :---: | :--- |
| 3.1 | Public & Auth: add `<main>` + skip link in `AuthLayout`, `<nav aria-label>` + skip link in `landing` & `PublicPolicyLayout`, unnamed close button in `login.tsx:159`, localize remaining `landing` strings | F-07, F-15 | M | Low | 2.4 |
| 3.2 | Migrate all 10 Owner modal components (`AddPropertyModal`, `BatchApprovalModal`, `CreatePayeeModal`, `CreateStaffModal`, `LeavePolicyModal`, `MarkAttendanceModal`, `PayrollPreviewModal`, `QuickLayoutModal`, `RefundApprovalsPanel`, `RefundModal`) + `QRModal` to `Dialog` | F-01 | L | Medium | 2.1 |
| 3.3 | Replace `window.confirm` in `owner/joins.tsx:180` with `ConfirmDialog`; fix 3 unnamed close buttons in `owner/dues.tsx`; migrate inline overlays in `dues`, `joins`, `kyc`, `tenants` to `Dialog` | F-01, F-07, F-08 | M | Low | 2.1 |
| 3.4 | Add `<h1>` / `<PageHeader>` to all 11 Owner core routes missing headings; apply `.t-amount` / `tabular-nums` to `dues`, `payments`, `payouts`, `reconciliation` | F-05, F-11 | M | Low | None |

---

## Phase 4 — Finance (9 Screens), Tenant & Manager Elevation (P0/P1/P2)

**Goal:** Close all remaining portal defects and achieve parity across roles.

| ID | Task | Findings | Effort | Risk | Dependencies |
| :--- | :--- | :--- | :---: | :---: | :--- |
| 4.1 | Finance (9 screens): verify `bg-surface-muted` now renders properly across all 6 routes; add `.t-amount` across all 9 screens; migrate inline overlays (`budgets`, `capital`, `close`, `expenses`) to `Dialog`; fix 2 unnamed close buttons in `close.tsx`; wrap `refunds` & `unapplied-receipts` in `QueryState` | F-01, F-03, F-07, F-11, F-13 | L | Medium | 1.1, 2.1 |
| 4.2 | Tenant: switch all 39 direct `text-accent` → `text-accent-text` (resolves light-mode 2.17:1 contrast fail); add `<h1>` to 4 routes (`community`, `dashboard`, `dues`, `payments`); migrate `community` & `rewards` overlays to `Dialog`; wrap `community` in `QueryState` | F-01, F-02, F-05, F-13 | M | Low | 1.1, 2.1 |
| 4.3 | Manager: add `<h1>` to 4 routes (`hazards`, `inspection-detail`, `inspections`, `kitchen`); add `role="dialog"` + focus trap to `ManagerShell` modal; fix unnamed close button in `violations.tsx:144`; wire labels on `inspection-new` & `meters`; wrap `kitchen` in `QueryState` | F-01, F-05, F-06, F-07, F-13 | M | Low | 2.1, 2.2 |

---

## Phase 5 — Independent Verification & Visual Sign-Off

1. Run full static suite: `npm run lint`, `npm test`, `npm run build`, `npm run check:error-codes`.
2. Re-run contrast & static audit scripts to confirm zero P0 findings remain.
3. **Once browser access is restored (currently `[UNVERIFIED]`):**
   - Screenshot 390px + 1280px in light & dark modes across Public, Owner (+ Finance), Tenant, and Manager.
   - Manual keyboard-only Tab/Escape/focus-return walkthrough of every dialog and money flow.
   - Screen-reader spot check (NVDA/VoiceOver) on `OtpInput`, `ConfirmDialog`/`Dialog`, `StatusPill`, `FinanceNav`, and `PayPanel`.

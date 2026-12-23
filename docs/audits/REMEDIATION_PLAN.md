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

## Traceability — Phase 3B Completion (Remaining Shared Owner Overlays & `window.confirm`)

| ID | Deliverable | Status | Evidence |
| :--- | :--- | :---: | :--- |
| 3B.1 | Migrate `CreatePayeeModal.tsx`, `PayrollPreviewModal.tsx`, `MarkAttendanceModal.tsx`, `CreateStaffModal.tsx`, `AddPropertyModal.tsx`, `LeavePolicyModal.tsx`, `QuickLayoutModal.tsx` to shared `Dialog` | DONE | All 7 components wrap `<Dialog>` with `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, Escape blocked while `busy={mutation.isPending}`, Tab/Shift+Tab trapping, focus return, and `role="alert"` inline error banners |
| 3B.2 | Replace `window.confirm()` in `src/routes/owner/joins.tsx:180` | DONE | Replaced with `<ConfirmDialog danger busy={rejectMutation.isPending} ... />`; zero `window.confirm()` / `window.alert()` calls remain in UI routes |
| 3B.3 | Inventory remaining `fixed inset-0` overlays (not migrated yet) | DONE | See classification table below |
| 3B.4 | Verification gates | PASS (1 baseline failure documented) | `npm run lint`: **PASS** (0 warnings, 0 errors, 255 files, i18n AST 550/552); `npm run build`: **PASS**; Full `npm test`: **65/66 files, 355/356 tests PASS** (only pre-existing `src/test/i18n.test.ts:394`); Live visual inspection: **`[UNVERIFIED]`** |

### Remaining `fixed inset-0` Overlay Inventory (13 Files)

| File | Classification | Recommended Next Action |
| :--- | :--- | :--- |
| `src/components/layout/Sidebar.tsx` | Navigation drawer backdrop | Keep as drawer (already has `aria-modal` + Escape + focus trap) |
| `src/components/layout/TenantSidebar.tsx` | Navigation drawer backdrop | Keep as drawer (already has `aria-modal` + Escape + focus trap) |
| `src/components/layout/ManagerShell.tsx` | Mobile drawer + inline sheet modal | Migrate modal branch only to `<Dialog>` |
| `src/routes/owner/dues.tsx` | Inline financial modal | Migrate to `<Dialog>` (P1) |
| `src/routes/owner/kyc.tsx` | Inline KYC review modal | Migrate to `<Dialog>` (P1) |
| `src/routes/owner/finance/budgets.tsx` | Inline finance modal | Migrate to `<Dialog>` (P1) |
| `src/routes/owner/finance/capital.tsx` | Inline finance modal | Migrate to `<Dialog>` (P1) |
| `src/routes/owner/finance/close.tsx` | Inline finance modal | Migrate to `<Dialog>` (P1) |
| `src/routes/owner/finance/expenses.tsx` | Inline finance modal | Migrate to `<Dialog>` (P1) |
| `src/routes/owner/joins.tsx` | Inline join-assignment modal | Migrate to `<Dialog>` (P2) |
| `src/routes/owner/tenants.tsx` | Inline tenant detail modal | Migrate to `<Dialog>` (P2) |
| `src/routes/tenant/community.tsx` | Inline tenant modal | Migrate to `<Dialog>` (P2) |
| `src/routes/tenant/rewards.tsx` | Inline tenant modal | Migrate to `<Dialog>` (P2) |

---

## Traceability — Phase 3C Completion (Financial/KYC Route Overlays & `ManagerShell` Modal)

| ID | Deliverable | Status | Evidence |
| :--- | :--- | :---: | :--- |
| 3C.1 | Migrate `src/routes/owner/dues.tsx` (3 overlays: Cash, Waive, Match UTR) to `<Dialog>` | DONE | Fixed all 3 unnamed close buttons, added `role="alert"` errors, `border-border-control`, `busy` guards |
| 3C.2 | Migrate `src/routes/owner/kyc.tsx` (2 overlays: Preview, Reject) to `<Dialog>` | DONE | Preserved `closeLabel="Close preview"` contract (`src/test/kyc.test.tsx` 14/14 passing) |
| 3C.3 | Migrate 4 Finance route overlays (`budgets.tsx`, `capital.tsx`, `close.tsx` Close+Reopen, `expenses.tsx` `ModalShell`) to `<Dialog>` | DONE | `busy={isSubmitting}`, `role="alert"` errors, `border-border-control` |
| 3C.4 | Migrate `src/components/layout/ManagerShell.tsx` inline language-prompt modal branch to `<Dialog>` | DONE | Mobile drawer backdrop preserved as drawer |
| 3C.5 | Verification gates | PASS (1 baseline failure documented) | `npm run lint`: **PASS** (0 warnings, 0 errors, 255 files, i18n AST **542/552**); `npm run build`: **PASS**; `kyc.test.tsx` (14/14), `Dialog.test.tsx` (4/4), `ConfirmDialog.test.tsx` (4/4), `contrast.test.ts` (7/7) **PASS**; Full `npm test`: **355/356** (sole failure is pre-existing `src/test/i18n.test.ts:394`); Live visual inspection: **`[UNVERIFIED]`** |

### Remaining `fixed inset-0` Files (Down from 28 → 6)
- **2 navigation drawer backdrops (keep as drawers):** `Sidebar.tsx`, `TenantSidebar.tsx`
- **4 inline operational/tenant modals (next optional batch):** `owner/joins.tsx`, `owner/tenants.tsx`, `tenant/community.tsx`, `tenant/rewards.tsx`

---

## Traceability — Phase 3D Completion (Final 4 Operational & Tenant Overlays — Phase 3 CLOSED)

| ID | Deliverable | Status | Evidence |
| :--- | :--- | :---: | :--- |
| 3D.1 | Migrate `src/routes/owner/joins.tsx` (active join-assignment modal) to `<Dialog>` | DONE | `busy={activateMutation.isPending}`, `role="alert"` error, `border-border-control`, accessible labels |
| 3D.2 | Migrate `src/routes/owner/tenants.tsx` (tenant detail/edit modal) to `<Dialog>` | DONE | `busy={patchMutation.isPending \|\| departureBusy}`, `role="alert"` error |
| 3D.3 | Migrate `src/routes/tenant/community.tsx` (inspection dispute modal) to `<Dialog>` | DONE | `busy={disputeMutation.isPending}`, `border-border-control`, `aria-label` |
| 3D.4 | Migrate `src/routes/tenant/rewards.tsx` (redemption success modal) to `<Dialog>` | DONE | `description`, `bg-surface-muted`, `text-accent-text`, `min-h-[44px]` |
| 3D.5 | Keep `Sidebar.tsx` and `TenantSidebar.tsx` as navigation drawers | DONE | Confirmed only 2 `fixed inset-0` files remain without `<Dialog>`/`role="dialog"` — both are drawer backdrops |
| 3D.6 | Verification gates | PASS (1 baseline failure documented) | `npm run lint`: **PASS** (0 warnings, 0 errors, 255 files, i18n AST **543/552**); `npm run build`: **PASS**; Full `npm test`: **65/66 files, 355/356 tests PASS** (sole failure is pre-existing `src/test/i18n.test.ts:394`); Live visual inspection: **`[UNVERIFIED]`** |

**All 28 `fixed inset-0` overlays audited across `pg-react` are now closed:** 26 modal dialogs use `Dialog` / `ConfirmDialog` / `role="dialog"`, and 2 are intentional navigation drawer backdrops.

---

## Traceability — Phase 4A Completion (Semantic Structure, Form/Nav A11y & Finance Formatting Audit)

| ID | Deliverable | Status | Evidence |
| :--- | :--- | :---: | :--- |
| 4A.1 | Verify 19 "missing H1" findings against shell ownership | DONE (false positive corrected) | `AppShell.tsx:153`, `TenantShell.tsx:66`, and `ManagerShell.tsx:183` already render `TopBar` with `titleAs={ROUTES_WITH_OWN_H1.has(path) ? "span" : "h1"}`. Zero duplicate `<h1>` elements introduced. |
| 4A.2 | Give every `<nav>` landmark an `aria-label` + active `aria-current="page"` | DONE | Fixed `FinanceNav.tsx` (`aria-label="Finance sections"`, `aria-current`), `PublicPolicyLayout.tsx` (`aria-label="Policy navigation"`), and `landing.tsx` (`aria-label="Primary"`). |
| 4A.3 | Fix confirmed icon-only & MFA control accessibility defects | DONE | Added `aria-label="Remove photo"` + `aria-hidden` in `manager/violations.tsx:144`, `aria-hidden` on `<X />` in `login.tsx:165`, and `aria-label` on all 4 MFA inputs in `MfaChallengePanel.tsx`. |
| 4A.4 | Audit Finance `.t-amount` / `AmountBadge` / `tabular-nums` usage | DONE | 7/9 Finance routes already use `AmountBadge` (which wraps `.t-amount` + `tabular-nums`): `reports` (17×), `index` (15×), `statements` (7×), `capital` (6×), `close` (5×), `budgets` (3×), `expenses` (3×). Only `refunds.tsx` and `unapplied-receipts.tsx` use raw `formatPaise`. |
| 4A.5 | Add automated semantic accessibility regression guard | DONE | Created `src/test/semanticA11y.test.ts` (4/4 passing): enforces `<nav aria-label>`, blocks `window.confirm`/`alert`/`prompt`, enforces `<Dialog>`/`role="dialog"` on all non-drawer overlays, and checks `FinanceNav` `aria-current`. |
| 4A.6 | Verification gates | PASS (1 baseline failure tracked) | `npm run lint`: **PASS** (0 warnings, 0 errors, 256 files, i18n AST **549/552**); `npm run build`: **PASS**; 6 regression suites: **22/22 PASS**; Full `npm test`: pre-existing `src/test/i18n.test.ts:394` (`error-codes.json` 98 vs `ERROR_CODES` 100) remains tracked; Live visual inspection: **`[UNVERIFIED]`** |

---

## Traceability — Phase 4B Completion (Control Audit, MFA Alerts & 9/9 Finance Numerals)

| ID | Deliverable | Status | Evidence |
| :--- | :--- | :---: | :--- |
| 4B.1 | Classify 182 non-hidden form controls across `src/` | DONE | **14** explicit `aria-label`/`aria-labelledby`; **19** inside wrapping `<label>` (false positives); **91** with `id` or adjacent `<label>`; **58** remaining backlog candidates for progressive `FormField` adoption |
| 4B.2 | Verify `MfaChallengePanel.tsx` error announcements & input labels | DONE | Added `role="alert"` on error banner + `aria-hidden` on icon; all 4 inputs verified with explicit `aria-label` (regression test added) |
| 4B.3 | Complete Finance tabular-numerals rollout (`9/9` routes) | DONE | Converted 4 remaining raw `formatPaise` spans in `refunds.tsx:237,271` and `unapplied-receipts.tsx:279,311` to `t-amount font-semibold text-ink` (regression test enforces all 9 Finance routes) |
| 4B.4 | Verification gates | PASS (1 baseline failure tracked) | See latest `npm run lint`, regression suite, and `npm run build` output; pre-existing `src/test/i18n.test.ts:394` (`error-codes.json` 98 vs `ERROR_CODES` 100) remains tracked; Live visual inspection: **`[UNVERIFIED]`** |

---

## Traceability — Phase 4C Completion (Strict Accessible-Name Classification & Priority Fixes)

Strict reclassification of all **182 non-hidden form controls** (an `id` alone or adjacent `<label>` without `htmlFor`/wrapping is **no longer counted as valid**):

| Classification | Before 4C | After 4C | Notes |
| :--- | :---: | :---: | :--- |
| Explicit `aria-label` / `aria-labelledby` | 14 | **23** | +9 fixed in `GlobalSearch.tsx` (1), `TenantKYCCard.tsx` (1), `invite.tsx` (1), `manager/meters.tsx` (6) |
| Wrapped by `<label>…</label>` | 11 | 11 | Valid programmatic association |
| Matched `htmlFor` ↔ `id` | 15 | 15 | Valid programmatic association |
| `id` with NO matching `htmlFor` | 1 | 1 | Backlog |
| Adjacent `<label>` (no `htmlFor`/wrapping) | 83 | 83 | Backlog (wire `htmlFor`/`id` or `FormField` progressively) |
| No `<label>`, `id`, or `aria-label` | 58 | **49** | Priority backlog (down 9!) |
| **Total programmatically named** | **40 / 182** | **49 / 182** | Strict WCAG 4.1.2 accuracy |

---

## Traceability — Phase 4D Completion (Priority Finance/KYC/Payment/Manager Controls)

| Classification | Before 4D | After 4D | Change |
| :--- | :---: | :---: | :--- |
| Explicit `aria-label` / `aria-labelledby` | 23 | **40** | +17 controls fixed across Finance, KYC, Payments, Reconciliation, Dues, Reports, Payment Gateway, Manager Inspections/Violations/Meters |
| Wrapped by `<label>…</label>` | 11 | 11 | Valid |
| Matched `htmlFor` ↔ `id` | 15 | 15 | Valid |
| `id` with NO matching `htmlFor` | 1 | 1 | False positive (`OtpInput.tsx:83` already has `aria-label="Verification code"` on line 98) |
| Adjacent `<label>` (no `htmlFor`/wrapping) | 83 | 83 | Backlog |
| No `<label>`, `id`, or `aria-label` | 49 | **32** | **-17** (includes 2 `sr-only` file inputs inside wrapping labels) |
| **Total programmatically named** | **49 / 182** | **66 / 182** | Strict WCAG 4.1.2 |

---

## Traceability — Phase 4E Completion (Exact Tag-Boundary Classifier & Owner Control Closure)

Mutually exclusive JSX tag-boundary inventory (`182 === 182`, zero double-counting, zero unmatched-ID bucket):

| Category | Phase 4C Base | After 4E | Delta |
| :--- | :---: | :---: | :---: |
| Explicit `aria-label` / `aria-labelledby` | 14 | **62** | **+48** |
| Wrapped by `<label>…</label>` | 11 | **14** | +3 (exact nesting detection) |
| Matched `htmlFor` ↔ `id` | 15 | **15** | — |
| **Confirmed programmatically named** | **40 / 182** | **91 / 182** | **+51 (more than doubled)** |
| Adjacent `<label>` (no `htmlFor`/wrapping) | 83 | **78** | -5 |
| No `<label>`, `id`, or `aria-label` | 58 | **13** | **-45** |
| **Total non-hidden controls** | **182** | **182** | **Sum verified** |

Phase 4E remediated **21 controls** (+`border-border-control`) in 3 files:
- `src/routes/owner/tenants.tsx` (9 controls)
- `src/routes/owner/more.tsx` (7 controls)
- `src/components/owner/CreatePayeeModal.tsx` (5 controls)

---

---

## Phase 5B Status — Live Public Visual Fixes (`[VERIFIED]`)

| Finding | Fix | Before | After |
| :--- | :--- | :---: | :---: |
| **V-01 (P1)** | Added `flex-wrap justify-center sm:justify-end gap-x-5 gap-y-2` on `src/routes/landing.tsx` footer links (no `overflow-x: hidden`) | `58px` overflow (390px) | **`0px` overflow** (light & dark) |
| **V-02 (P1)** | Fixed missing public `.dark` overrides for `--accent-tint`, `--accent`, and `--focus-ring` in `src/index.css` + solid `bg-accent-tint` in `login.tsx` | Washed-out light-teal `#E4F0EC` card in dark mode | **Crisp dark-teal tint** (`login_desktop_dark_fixed.png`) |
| **V-03 (P2)** | Added `inline-flex items-center min-h-[24px]` hit areas in `landing.tsx`, `PublicPolicyLayout.tsx`, `login.tsx`, and `AuthLayout.tsx` | `landing`: 16/10, `privacy`: 7, `login`: 3 | `landing`: **3** (inline card CTAs), `privacy`: **0**, `login`: **1** |
| **V-04 (Info)** | Checked `src/router.tsx:337` | Unknown | Canonical invite route is **`/`** (`<InvitePage />`); **not broken** (`0px` overflow, 1 `<h1>`) |

- **Verification gates:** `npm run lint` **PASS** (0 warnings, 0 errors, i18n **549/552**); `contrast.test.ts` (7/7) + `semanticA11y.test.ts` (7/7) **PASS**; `npm run build` **PASS**; `pg-go/web/` **clean**.
- **After-state artifacts:** `C:\Users\divak\.gemini\antigravity\brain\0a428de7-cf00-4852-bdf8-3bb31c2d4568\phase5b_screenshots\` (including `login_desktop_dark_fixed.png`).
- **Remaining unverified surfaces:** Authenticated Owner, 9 Finance screens, Tenant, and Manager (pending designated test accounts).

- **Dev server:** `http://127.0.0.1:5173/` (HTTP `200`).
- **Live captures:** **16 real Chrome 159.0.8154.113 screenshots + `metrics.json`** captured via direct CDP against isolated `--user-data-dir=%TEMP%\pg-react-visual-audit` (zero source/CSS/token/component modifications).
- **Full report:** [PHASE_5A_VISUAL_AUDIT.md](./PHASE_5A_VISUAL_AUDIT.md)
- **Live-verified public defects:**
  - `V-01 (P1)`: `/landing` mobile horizontal overflow **`58px`** at 390×844 (light & dark).
  - `V-02 (P1)`: `/login` dark-mode tip banner washed-out background / low contrast in `login_desktop_dark.png`.
  - `V-03 (P2)`: Sub-24px interactive target heights (`landing`: 16 desktop / 10 mobile, `privacy`: 7, `login`: 3).
  - `V-04 (Info)`: `/invite` renders 404 (`"This page isn't on the ledger"`).
- **Zero console errors** across all 16 captures.
- **Authenticated surfaces** (Owner, 9 Finance screens, Tenant, Manager) remain **`[UNVERIFIED]`** pending test-account login in the isolated browser profile.

---

## Next Phase — Live Visual Design Elevation (Pending Browser Access)
- Restore Chrome debugging / visual preview to audit and elevate Public, Owner (+ 9 Finance screens), Tenant, and Manager at 390px + 1280px (light & dark).
- Optionally continue converting the 78 adjacent-label + 13 remaining `noLabelAtAll` controls to `FormField` / `htmlFor`.
- Track pre-existing `src/test/i18n.test.ts:394` error-code discrepancy (98 vs 100).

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

---

## Design Council Batch A — Completed (2026-12-22)

See [DESIGN_COUNCIL_REVIEW.md](./DESIGN_COUNCIL_REVIEW.md) and [SURFACE_ELEVATED_MATRIX.md](./SURFACE_ELEVATED_MATRIX.md).

| ID | Deliverable | Status | Evidence |
| :--- | :--- | :---: | :--- |
| **DC-01A** | Added semantic recipes `.t-page-title`, `.t-label`, `.t-table` reusing existing scale values + grouped `te-IN`/`ta-IN`/`kn-IN` Indic rules in `src/index.css`; synced `docs/DESIGN_SYSTEM.md` & `docs/CRAFT.md` | DONE | `src/test/typographyContract.test.ts` (3/3 PASS) |
| **DC-01B** | Fixed shared PWA badge foreground contrast in `src/components/layout/TopBar.tsx:89` (`text-accent` → `text-accent-text`) | DONE | `typographyContract.test.ts` + `contrast.test.ts` (7/7 PASS) |
| **DC-01C** | Published exact 64-entry contextual classification matrix for `bg-surface-elevated` (zero blind global remaps; 5/7 files had pre-existing dirty edits, deferred to Batch D `DC-08`) | DONE | `docs/audits/SURFACE_ELEVATED_MATRIX.md` |
| **DC-02** | Investigated `src/test/i18n.test.ts:394` (`error-codes.json` 98 vs `ERROR_CODES` 100: `push.endpointInvalid`, `push.endpointConflict`). Verified `pg-go/internal` has zero references and `error-codes.json` matches `pg-go` byte-for-byte. | BLOCKED ON BACKEND PARITY | Untouched to respect frozen `pg-go` boundary |
| **DC-06** | Switched `TopBar` `titleAs="h1"` to `.t-page-title`; localized sidebar collapse/pin labels & tooltips across `en-IN`, `te-IN`, `ta-IN`, `kn-IN` (1,342 keys, 100% parity) | DONE | `npm run lint` PASS (i18n AST 549/552); `typographyContract.test.ts` PASS |

---

## Design Council Batch B — Completed (2026-12-22)

**Scope:** Exactly 9 canonical Owner Finance routes + `FinanceNav.tsx` (`platform/finance.tsx` explicitly excluded).

| ID | Deliverable | Status | Evidence |
| :--- | :--- | :---: | :--- |
| **DC-03** | Localized `FinanceNav.tsx` (`owner.finance.navLabel` + 9 tab keys across `en-IN`/`te-IN`/`ta-IN`/`kn-IN`), applied `.t-label`, `min-h-[40px]`, mobile right-edge fade cue, and 3-group dividers (*Run · Reconcile · Close*) | DONE | `npm run lint` PASS (1,352 keys, 100% parity, AST 548/552); `semanticA11y.test.ts` updated & PASS |
| **DC-04** | Wrapped `finance/refunds.tsx` and `finance/unapplied-receipts.tsx` in `<QueryState>` + `role="alert"` inline action errors | DONE | **9 / 9** canonical Owner Finance routes compose `<QueryState>`; `financeBatchB.test.ts` PASS |
| **DC-01D** | Fixed all **19** remaining interactive Finance form controls (`border-hairline` → `border-border-control`), applied `.t-label`/`rounded-[10px]`, normalized raw opacity tints in `index.tsx`/`refunds.tsx`/`unapplied-receipts.tsx` to semantic tints | DONE | **29 / 29** Finance interactive controls use `border-border-control`; `financeBatchB.test.ts` (4/4), `contrast.test.ts` (7/7), `npm run build` PASS |

---

## Design Council Batch C — Closed (2026-12-23)

**Scope:** All 64 in-scope `DC-05` controls (21 files), `/invite` redirect, `owner/more.tsx` verification, and `landing.tsx` 4-locale localization (`platform/finance.tsx` 14 controls excluded as Platform Ops; `DC-02` tracked separately).

| ID | Deliverable | Status | Evidence |
| :--- | :--- | :---: | :--- |
| **DC-05** | Wired explicit `<label htmlFor>` ↔ unique `id` on **all 64 / 64** in-scope controls across **21 files** (initial 34 + final 30 Owner controls in `facility`, `CreateStaffModal`, `SlotInviteCard`, `AddPropertyModal`, `CreatePayeeModal`, `RefundModal`, `MarkAttendanceModal`, `dues`) | **DONE (100% in-scope)** | Exact JSX parser: **`168 / 182` named** (`explicitAria: 73`, `wrappedLabel: 16`, `matchedFor: 79`; remaining `14` are excluded Platform Ops); `batchC.test.ts` (3/3 PASS) |
| **DC-07 (redirect)** | Added same-origin `/invite` → `/` redirect in `src/router.tsx` preserving `search` & `hash` (`replace: true`) | **DONE** | Zero `/invite` web links generated in `pg-go`/`pg-react`; `batchC.test.ts` PASS |
| **DC-07 (owner/more)** | Verified `src/routes/owner/more.tsx` has **0 `useQuery` calls** (earlier scan matched `useQueryClient`) | **CLOSED (false positive)** | Child cards own independent queries |
| **DC-07 (landing i18n)** | Localized `FUNDAMENTALS`, `VERIFICATION_STEPS`, and role `benefits` (**28 keys × 4 locales**, zero `lint-allow-i18n` exemptions) | **DONE** | `npm run lint` PASS (**1,380** keys at **100%** parity, AST 548/552); `batchC.test.ts` PASS |
| **Full Suite** | `npm run lint`, `check-company.test.mjs`, `tsc -b`, full `vitest run`, `npm run build` | **PASS (1 pre-existing `DC-02`)** | Lint PASS, `check-company` 7/7, Vitest **69/70 files (`372/373` tests; sole failure `i18n.test.ts:394` `98 vs 100`)**, build EXIT 0 |

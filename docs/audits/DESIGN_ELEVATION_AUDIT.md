# PG React — Design Elevation, Interaction & Accessibility Audit

**Target repository:** `C:\Users\divak\Downloads\pg-react`  
**Audit date:** 2026-12-22  
**Audit mode:** Static codebase, token, lint-gate, and WCAG 2.2 AA analysis  
**Baseline commit:** `cf42887` (`added design review skill, palette check script, and auth/layout components`)  
**Scope:** Public & Auth, Owner (including all 9 Finance screens), Tenant, Manager, and `platform/finance`  
**Frozen boundary:** `pg-go/web/` untouched; zero source-code, CSS, token, or component modifications made.

> **Verification status notice**
> All findings in this report are **static / code-verified** (`[STATIC]`). **Live browser visual inspection (390px + 1280px, light + dark, keyboard tab-through, screen reader VoiceOver/NVDA pass) remains `[UNVERIFIED]`** until browser access is restored.

---

## Executive Summary

Baseline lint gates currently pass cleanly:
- `oxlint`: 0 warnings, 0 errors (251 files, 103 rules)
- `lint:palette`: ok
- `lint:type`: ok
- `lint:i18n`: 1,338 keys, 100% parity (`en-IN`, `te-IN`, `ta-IN`, `kn-IN`); 551 hardcoded AST literals (ratchet ceiling: 552)
- `lint:policy`: ok (7 shared sections, version `2026.11.3`)

Despite passing CI gates, static auditing across **169 non-test `.ts`/`.tsx` files** uncovered **systemic gaps** that existing lint scripts do not catch:

| Severity | Count | Summary |
| :--- | :---: | :--- |
| **P0 (Critical)** | 3 | Modal/dialog accessibility missing on 20+ overlays; Tenant light-mode `text-accent` contrast failure (2.17:1); phantom CSS classes silently dead (`bg-surface-muted` 42×, `bg-surface-subtle` 6×, `border-border-subtle` 6×, `animate-in`/`fade-in` 20×) |
| **P1 (High)** | 5 | Non-text control border contrast 1.29:1 (WCAG 1.4.11); 19 routes missing `<h1>`; 70 heuristic unlabelled form controls; 7 close/X buttons missing `aria-label` + 3 `<nav>` landmarks missing `aria-label`; native `window.confirm()` on owner join rejection |
| **P2 (Moderate)** | 5 | Border-radius fragmentation (12 distinct values); typography-scale bypass (`text-xs`/`sm`/`base`/`lg` = 1,171× vs `.t-*` = 706×); `.t-amount` / `tabular-nums` underuse on Finance & ledger screens; partial `prefers-reduced-motion` coverage; duplicated/alias tokens in `@theme inline` |
| **P3 (Low)** | 3 | `FinanceNav` hardcoded English labels + missing `aria-current="page"`; `TopBar` hardcoded sidebar tooltips; route file bloat (`platform/finance.tsx` 1,393 LOC, `owner/payouts.tsx` 779 LOC, `owner/dues.tsx` 768 LOC) |

---

## Findings by Severity

### P0 — Critical

#### F-01: Missing Dialog Semantics, Escape Handling & Focus Trapping on 20+ Overlays `[STATIC]`
- **Dimension:** Accessibility (WCAG 2.1.2, 2.4.3, 4.1.2) + Interaction Design
- **Affected surfaces:** Owner, Finance, Tenant, Shared
- **Evidence:** Of 28 non-test files containing `fixed inset-0` overlays, **only 4** (`PwaInstallPrompt.tsx`, `ManagerMfaBootstrapModal.tsx`, `GlobalSearch.tsx`, `ConfirmDialog.tsx`) declare `role="dialog"` + `aria-modal="true"`. All other business modals omit `role="dialog"` and `aria-modal="true"`:
  - `src/components/owner/AddPropertyModal.tsx` (`dialog=N modal=N label=N esc=N focus=N`)
  - `src/components/owner/BatchApprovalModal.tsx` (`dialog=N modal=N label=N esc=N focus=Y`)
  - `src/components/owner/CreatePayeeModal.tsx` (`dialog=N modal=N label=N esc=N focus=N`)
  - `src/components/owner/CreateStaffModal.tsx` (`dialog=N modal=N label=N esc=N focus=N`)
  - `src/components/owner/LeavePolicyModal.tsx` (`dialog=N modal=N label=N esc=N focus=N`)
  - `src/components/owner/MarkAttendanceModal.tsx` (`dialog=N modal=N label=N esc=N focus=N`)
  - `src/components/owner/PayrollPreviewModal.tsx` (`dialog=N modal=N label=N esc=N focus=Y`)
  - `src/components/owner/QuickLayoutModal.tsx` (`dialog=N modal=N label=N esc=N focus=N`)
  - `src/components/owner/RefundApprovalsPanel.tsx` (`dialog=N modal=N label=N esc=N focus=Y`)
  - `src/components/owner/RefundModal.tsx` (`dialog=N modal=N label=Y esc=N focus=N`)
  - `src/components/shared/QRModal.tsx` (`dialog=N modal=N label=N esc=N focus=N`)
  - `src/components/shared/TenantKYCCard.tsx` (`dialog=N modal=N label=Y esc=N focus=Y`)
  - Inline overlays in `src/routes/owner/dues.tsx`, `joins.tsx`, `kyc.tsx`, `tenants.tsx`, `finance/budgets.tsx`, `finance/capital.tsx`, `finance/close.tsx`, `finance/expenses.tsx`, `tenant/community.tsx`, `tenant/rewards.tsx`
- **Root cause:** `ConfirmDialog.tsx` and `src/lib/useDialogFocusTrap.ts` exist as solid primitives, but there is no shared `Modal` / `Dialog` shell component enforcing dialog ARIA + Escape + focus trap/return.
- **Proposed remediation:** Introduce a shared `Dialog` primitive wrapping `useDialogFocusTrap` (supporting `title`, `description`, `onClose`, `size`, `Escape`, backdrop click, focus restoration). Migrate all 20+ overlays to compose it.
- **Acceptance criteria:** 100% of `fixed inset-0` dialogs expose `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, dismiss on `Escape` (when not busy), trap `Tab`/`Shift+Tab`, and restore focus to the trigger.

#### F-02: Tenant Light-Mode `text-accent` Fails WCAG 1.4.3 Contrast (2.17:1) `[STATIC]`
- **Dimension:** Accessibility (WCAG 1.4.3 AA) + Design Systems
- **Affected surfaces:** Tenant portal + shared components rendered inside Tenant portal
- **Evidence:** Computed luminance contrast from `src/index.css`:
  - Light Tenant `--accent` (`#E8A324`) on `--surface` (`#FFFFFF`): **2.17:1** (FAIL, req ≥ 4.5:1)
  - Light Tenant `--accent` (`#E8A324`) on `--bg` (`#FAFAF7`): **2.07:1** (FAIL, req ≥ 4.5:1)
  - Light Tenant `--accent-pressed` (`#8F5D06`) on `--bg` (`#FAFAF7`): **5.37:1** (PASS)
  - Light Tenant `--accent-pressed` (`#8F5D06`) on `--accent-tint` (`#FBF0D9`): **4.97:1** (PASS)
  - **39 hits** in Tenant files: `TenantBottomNav.tsx` (2), `TenantSidebar.tsx` (1), `tenant/community.tsx` (11), `tenant/dashboard.tsx` (4), `tenant/dues.tsx` (3), `tenant/kyc-return.tsx` (1), `tenant/pay-return.tsx` (4), `tenant/profile.tsx` (1), `tenant/rewards.tsx` (12).
  - **41 hits** in shared/common components that also mount inside Tenant: `NotificationCenter.tsx` (11), `TenantKYCCard.tsx` (8), `LanguageSelector.tsx` (4), `PwaInstallPrompt.tsx` (3), `PayPanel.tsx` (3), `QRModal.tsx` (2), `QueryState.tsx` (2), `ActiveSessionsCard.tsx` (2), `ServiceWorkerUpdatePrompt.tsx` (1), `ThemeToggle.tsx` (1), `AmountBadge.tsx` (1), `StreakFlame.tsx` (1), `TenantBatchPayPanel.tsx` (1), `TenantKYCOnboardingGate.tsx` (1).
  - Bonus contrast finding: Light `--ink-faint` (`#736E66`) on Owner `--accent-tint` (`#E4F0EC`) is **4.33:1** (borderline FAIL, req ≥ 4.5:1).
- **Root cause:** Single `--accent` token is used for both **filled backgrounds** (where marigold `#E8A324` + dark ink `#1B1A18` passes at **8.03:1**) and **foreground text/icons** (where marigold fails at **2.17:1**).
- **Proposed remediation:** Add semantic `--accent-text` (`color-accent-text` in `@theme inline`), defaulting to `var(--accent)` on Owner/Manager/dark mode and `var(--raw-marigold-pressed)` (`#8F5D06`) on light-mode Tenant. Replace foreground `text-accent` uses with `text-accent-text` (or map `text-accent` carefully). Bump light `--ink-faint` slightly darker if used over `--accent-tint`.
- **Acceptance criteria:** Every foreground accent text/icon pair across all 3 portals and both themes achieves ≥ 4.5:1 contrast.

#### F-03: Phantom / Undefined Utility Classes Silently Producing No Styles `[STATIC]`
- **Dimension:** Design Systems + Design Elevation + Interaction Design
- **Affected surfaces:** Auth (`MfaChallengePanel`), 6 of 9 Finance screens, shared prompts & modals
- **Evidence:** Classes present in TSX with **no matching token or utility** in `src/index.css` and no `tailwindcss-animate` dependency in `package.json`:
  - `bg-surface-muted` — **42×** across 6 Finance screens: `finance/reports.tsx` (17), `finance/statements.tsx` (9), `finance/close.tsx` (8), `finance/budgets.tsx` (3), `finance/expenses.tsx` (3), `finance/capital.tsx` (2)
  - `bg-surface-subtle` — **6×** in `src/components/auth/MfaChallengePanel.tsx`
  - `border-border-subtle` — **6×** in `src/components/auth/MfaChallengePanel.tsx`
  - `animate-in` (**20×**), `fade-in` (**19×**), `slide-in-from-bottom` (**1×**) — `LanguageSelector.tsx`, `ServiceWorkerUpdatePrompt.tsx`, `ManagerShell.tsx`, `Sidebar.tsx`, `AddPropertyModal.tsx`, `BatchApprovalModal.tsx`, `CreatePayeeModal.tsx`, etc.
  - `animate-spin-reverse` — **1×** in `src/components/common/ServiceWorkerUpdatePrompt.tsx:78`
- **Root cause:** Components copied or drafted using utility names from other design systems/Tailwind plugins that were never wired in `src/index.css`.
- **Proposed remediation:** Replace `bg-surface-muted` / `bg-surface-subtle` / `border-border-subtle` with semantic `bg-bg` or a real documented `--surface-muted` token and `border-hairline`. Either add minimal CSS keyframes for modal/popover enter transitions (respecting `prefers-reduced-motion`) or remove dead `animate-in`/`fade-in`/`animate-spin-reverse` classes.
- **Acceptance criteria:** Zero undefined custom token or animation utility references across `src/`.

---

### P1 — High

#### F-04: Non-Text Hairline Contrast on Interactive Form Controls Fails WCAG 1.4.11 (1.29:1) `[STATIC]`
- **Dimension:** Accessibility (WCAG 1.4.11 AA) + Design Systems
- **Affected surfaces:** All portals
- **Evidence:** Computed contrast:
  - Light `--hairline` (`#E7E2D9`) on `--surface` (`#FFFFFF`): **1.29:1** (req ≥ 3.0:1 for input/select/checkbox boundaries)
  - Light `--hairline` (`#E7E2D9`) on `--bg` (`#FAFAF7`): **1.23:1**
  - Dark `--hairline` (`#332F27`) on `--surface` (`#1E1B16`): **1.29:1**
  - Note: `src/index.css` explicitly documents: `/* H3: Strengthen semantic borders when increased contrast is requested (M2 default --border-control deferred) */`.
- **Root cause:** One token (`--hairline`) serves both decorative card dividers (subtle 1.29:1 is intentional) and functional form control borders (which require ≥ 3:1).
- **Proposed remediation:** Add `--border-control` (`border-control`) meeting ≥ 3:1 against both `--bg` and `--surface` in light and dark modes. Keep `--hairline` strictly for decorative dividers and card surfaces.
- **Acceptance criteria:** All `<input>`, `<select>`, `<textarea>`, and outline button borders use `border-control` and pass ≥ 3:1 non-text contrast in light and dark themes.

#### F-05: 19 Routes Missing `<h1>` Heading Landmark `[STATIC]`
- **Dimension:** Accessibility (WCAG 1.3.1, 2.4.6)
- **Affected surfaces:** Manager (4), Owner (11), Tenant (4)
- **Evidence:** `TopBar.tsx` defaults `titleAs = "span"`. Routes that rely on `TopBar` without `<PageHeader>` or `<h1>`:
  - **Manager (4):** `hazards.tsx`, `inspection-detail.tsx`, `inspections.tsx`, `kitchen.tsx`
  - **Owner (11):** `dashboard.tsx`, `dues.tsx`, `events.tsx`, `facility.tsx`, `joins.tsx`, `more.tsx`, `payments.tsx`, `reconciliation.tsx`, `reminders.tsx`, `reports.tsx`, `tenants.tsx`
  - **Tenant (4):** `community.tsx`, `dashboard.tsx`, `dues.tsx`, `payments.tsx`
- **Root cause:** `TopBar` defaults to `<span>` to avoid duplicate `<h1>` on routes that already use `<PageHeader>`, leaving routes without `<PageHeader>` with zero `<h1>`.
- **Proposed remediation:** Either pass `titleAs="h1"` from shells when no in-page `<h1>` exists, or standardize on `<PageHeader>` inside each of the 19 routes.
- **Acceptance criteria:** Every route renders exactly one visible `<h1>` with logical heading hierarchy (`h1` → `h2` → `h3`).

#### F-06: Heuristic Unlabelled Form Controls (70 Instances) `[STATIC]`
- **Dimension:** Accessibility (WCAG 1.3.1, 3.3.2, 4.1.2)
- **Affected surfaces:** Auth, Owner modals, Manager, Public
- **Evidence:** 70 `<input>`/`<select>`/`<textarea>` elements lacked an `id`, `aria-label`, `aria-labelledby`, or immediately preceding `<label>` in the same 8-line block. Examples:
  - `src/components/auth/MfaChallengePanel.tsx:157,185,211,247`
  - `src/components/owner/AddPropertyModal.tsx:399,452`
  - `src/components/owner/CreatePayeeModal.tsx:167,250,260,268,279`
  - `src/components/owner/CreateStaffModal.tsx:228`
  - `src/components/owner/MarkAttendanceModal.tsx:215`
  - `src/components/owner/PaymentGatewaySettingsCard.tsx:101`
  - `src/components/owner/QuickLayoutModal.tsx:302,360`
  - `src/components/owner/RefundModal.tsx:470`
  - `src/components/owner/SlotInviteCard.tsx:358`
  - `src/components/search/GlobalSearch.tsx:147`
  - `src/components/shared/TenantKYCCard.tsx:699`
  - `src/routes/invite.tsx:80`
  - `src/routes/manager/inspection-new.tsx:224,238,389`
  - `src/routes/manager/meters.tsx:118`
- **Root cause:** No shared `FormField` primitive associating `useId()` between `<label htmlFor>`, control `id`, error text `aria-describedby`, and `aria-invalid`.
- **Proposed remediation:** Audit each flagged control manually during implementation (some may have wrapping `<label>` tags) and standardize on a lightweight `FormField` wrapper / `useId()` pattern.
- **Acceptance criteria:** 100% of interactive form controls have a programmatic accessible name and `aria-describedby` for inline errors.

#### F-07: Icon-Only Close Buttons & `<nav>` Landmarks Missing Accessible Names `[STATIC]`
- **Dimension:** Accessibility (WCAG 2.4.1, 4.1.2)
- **Affected surfaces:** Public, Owner, Finance, Manager
- **Evidence:**
  - **7 close/X buttons missing `aria-label`:** `src/routes/login.tsx:159`, `src/routes/manager/violations.tsx:144`, `src/routes/owner/dues.tsx:586`, `src/routes/owner/dues.tsx:643`, `src/routes/owner/dues.tsx:693`, `src/routes/owner/finance/close.tsx:308`, `src/routes/owner/finance/close.tsx:403`.
  - **3 `<nav>` landmarks missing `aria-label`:** `src/components/layout/PublicPolicyLayout.tsx:22`, `src/components/owner/FinanceNav.tsx:38`, `src/routes/landing.tsx:117`.
  - `src/components/shared/OtpInput.tsx` hardcodes `aria-label="Verification code"` instead of an i18n key.
- **Root cause:** No ESLint/oxlint jsx-a11y rule enforcing accessible names on icon-only buttons or unique `<nav>` landmark labels.
- **Proposed remediation:** Add localized `aria-label` to all 7 buttons, all 3 `<nav>` elements, and `OtpInput`.
- **Acceptance criteria:** Zero unnamed interactive buttons or `<nav>` landmarks; all labels localized across `en-IN`, `te-IN`, `ta-IN`, `kn-IN`.

#### F-08: Native `window.confirm()` Used on Owner Join Rejection `[STATIC]`
- **Dimension:** Interaction Design + Accessibility + Design Elevation
- **Affected surfaces:** Owner (`src/routes/owner/joins.tsx:180`)
- **Evidence:** `if (window.confirm(t("owner.joins.rejectConfirm", { name: j.name || j.phone }))) rejectMutation.mutate(j.id);`
- **Root cause:** Bypasses the existing `ConfirmDialog` primitive, breaking visual parity, dark mode, focus management, and keyboard ergonomics.
- **Proposed remediation:** Replace with `<ConfirmDialog danger ... />`.
- **Acceptance criteria:** Zero `window.confirm` / `window.alert` calls in UI routes.

---

### P2 — Moderate

#### F-09: Border-Radius Fragmentation (12 Distinct Values) `[STATIC]`
- **Dimension:** Design Systems + Design Elevation
- **Evidence:** `docs/DESIGN_SYSTEM.md` specifies **3 radii**: `rounded-[14px]` (card), `rounded-[10px]` (control), `24px` (sheet). Actual codebase uses:
  - `rounded-xl` (479×), `rounded-2xl` (142×), `rounded-[10px]` (133×), `rounded-lg` (133×), `rounded-full` (85×), `rounded-[14px]` (75×), `rounded-[16px]` (18×), `rounded-[12px]` (13×), `rounded-md` (9×), `rounded-[8px]` (7×), `rounded-3xl` (5×).
- **Proposed remediation:** Codify semantic radius utilities (`--radius-card: 14px`, `--radius-control: 10px`, `--radius-sheet: 24px`) or align on standard Tailwind radii in `DESIGN_SYSTEM.md` and migrate incrementally.

#### F-10: Typography Scale Bypass (`text-xs/sm/base/lg` = 1,171× vs `.t-*` = 706×) `[STATIC]`
- **Dimension:** Design Systems + Design Elevation
- **Evidence:** `check-typography.mjs` only forbids `text-xl`..`text-5xl` and `<12px`. Codebase uses:
  - Raw Tailwind sizes: `text-xs` (712×), `text-sm` (379×), `text-base` (65×), `text-lg` (15×) = **1,171×**
  - Semantic `.t-*` scale: `t-body` (196×), `t-caption` (173×), `t-micro` (151×), `t-h3` (50×), `t-h2` (43×), `t-h1` (32×), `t-amount` (15×), `t-display` (13×), `t-code` (13×), `t-date` (3×) = **706×**
  - Indic scripts (`te-IN`, `ta-IN`, `kn-IN`) only bump font-size/line-height on `.t-body`, `.t-body-sm`, `.t-caption`, `.t-micro` in `src/index.css` — so the 1,171 raw `text-xs`/`text-sm` usages **do not receive Indic readability scaling**!
- **Proposed remediation:** Migrate body/caption/metadata text to `.t-*` classes systematically so Indic script adjustments apply uniformly.

#### F-11: Underuse of `.t-amount` / `tabular-nums` on Money & Finance Screens `[STATIC]`
- **Dimension:** Design Elevation (Data Integrity & Alignment)
- **Evidence:** **0** occurrences of `tabular-nums` in all route files. `.t-amount` appears only **15×** across all routes (`finance/budgets`: 1, `finance/capital`: 3, `finance/index`: 3, `landing`: 5, `tenant/dashboard`: 1). It is completely absent from `owner/dues.tsx`, `owner/payments.tsx`, `owner/payouts.tsx`, `owner/reconciliation.tsx`, `owner/finance/expenses.tsx`, `owner/finance/statements.tsx`, `owner/finance/reports.tsx`, `owner/finance/refunds.tsx`, `owner/finance/unapplied-receipts.tsx`, `owner/finance/close.tsx`, and `platform/finance.tsx`.
- **Proposed remediation:** Apply `.t-amount` / `.t-amount-lg` (IBM Plex Mono + `tabular-nums`) to every currency figure and financial table column.

#### F-12: Partial `prefers-reduced-motion` Coverage `[STATIC]`
- **Dimension:** Accessibility (WCAG 2.3.3) + Interaction Design
- **Evidence:** `src/index.css` only disables `.pg-flame-flicker`, `.pg-shimmer`, `.pg-fetching`, `.animate-shake`, `.animate-pulse`, `.animate-step-in`. It does **not** neutralize `animate-spin` (109 combined `animate-spin`/`animate-pulse`/`animate-bounce` hits) or `transition-all` / `duration-*` transitions.
- **Proposed remediation:** Broaden `@media (prefers-reduced-motion: reduce)` to clamp transition durations and remove non-essential motion while keeping functional state updates clear.

#### F-13: Missing `<QueryState>` Wrapper on Data-Fetching Routes `[STATIC]`
- **Dimension:** Interaction Design (Consistent Loading/Error/Empty States)
- **Evidence:** 7 data-heavy routes omit `<QueryState>`: `owner/finance/refunds.tsx`, `owner/finance/unapplied-receipts.tsx`, `owner/facility.tsx`, `owner/more.tsx`, `manager/kitchen.tsx`, `tenant/community.tsx`, `platform/finance.tsx`.
- **Proposed remediation:** Standardize async loading/error/empty states via `<QueryState>` so skeletons, retry actions, and `role="alert"` semantics are uniform.

---

### P3 — Low

#### F-14: `FinanceNav` Missing `aria-current="page"` & Hardcoded English Labels `[STATIC]`
- **Evidence:** `src/components/owner/FinanceNav.tsx:22-58` hardcodes all 9 tab labels (`Overview`, `Expenses`, `Budgets`, `Capital`, `Statements`, `Integrity Reports`, `Month Close`, `Unapplied Receipts`, `Refunds`), omits `aria-current="page"` on active tab, and omits `aria-label` on `<nav>`.
- **Proposed remediation:** Localize labels, add `aria-label`, and set `aria-current={isActive ? "page" : undefined}`.

#### F-15: `TopBar` Hardcoded Sidebar Tooltips & Public Landing Half-Localization `[STATIC]`
- **Evidence:** `src/components/layout/TopBar.tsx:76-77` hardcodes `"Collapse sidebar"` / `"Pin sidebar"`; `src/routes/landing.tsx` mixes `t()` keys with hardcoded English arrays (`FUNDAMENTALS`, `VERIFICATION_STEPS`) and retains commented-out dead markup (`lines 119-121`).
- **Proposed remediation:** Extract strings to `en-IN`/`te-IN`/`ta-IN`/`kn-IN` bundles (reducing the 551 i18n literal count) and remove dead comments.

#### F-16: Oversized Route Modules `[STATIC]`
- **Evidence:** `platform/finance.tsx` (1,393 LOC), `owner/payouts.tsx` (779 LOC), `owner/dues.tsx` (768 LOC), `owner/facility.tsx` (750 LOC), `owner/attendance.tsx` (640 LOC), `tenant/community.tsx` (612 LOC).
- **Proposed remediation:** Decompose incrementally during remediation batches (e.g., extract inline modals/panels into dedicated components).

---

## Surface Coverage Summary

| Surface | Files | Key Static Findings | Visual Verification |
| :--- | :---: | :--- | :---: |
| **Public & Auth** | `landing`, `login`, `invite`, `join`, `activation`, `contact`, `privacy`, `refund-policy`, `terms`, `access-denied`, `not-found`, `AuthLayout`, `PublicPolicyLayout`, `MfaChallengePanel`, `OtpInput` | Phantom tokens in `MfaChallengePanel`; `landing` missing `<nav aria-label>` & skip link & half-localized; `login.tsx:159` unnamed close button; `OtpInput` hardcoded aria-label; `AuthLayout` lacks `<main>` | `[UNVERIFIED]` |
| **Owner Core** | `dashboard`, `dues`, `payments`, `tenants`, `joins`, `kyc`, `reports`, `reconciliation`, `facility`, `attendance`, `payouts`, `reminders`, `events`, `more` + 14 owner components | 11 routes missing `<h1>`; 10 owner modals + 4 inline overlays missing dialog semantics; `window.confirm` in `joins.tsx`; 3 unnamed close buttons in `dues.tsx`; no `.t-amount` in ledger/payouts/dues; 1,393-LOC `platform/finance.tsx` | `[UNVERIFIED]` |
| **Owner Finance (9 screens)** | `index`, `expenses`, `budgets`, `capital`, `statements`, `reports`, `close`, `unapplied-receipts`, `refunds` + `FinanceNav` | **42× dead `bg-surface-muted`** across 6/9 screens; `FinanceNav` missing `aria-label`/`aria-current`/i18n; `close.tsx` 2 unnamed close buttons; 4 inline overlays missing dialog semantics; `.t-amount` absent on 6/9 screens; `refunds` & `unapplied-receipts` omit `<QueryState>` | `[UNVERIFIED]` |
| **Tenant** | `dashboard`, `dues`, `payments`, `rewards`, `community`, `profile`, `kyc-return`, `pay-return` + `TenantShell`, `TenantSidebar`, `TenantBottomNav` | **39× direct + 41× shared `text-accent` contrast FAIL (2.17:1 light mode)**; 4 routes missing `<h1>`; `community` & `rewards` inline overlays missing dialog semantics; `community` omits `<QueryState>` | `[UNVERIFIED]` |
| **Manager (Warden)** | `inspections`, `inspection-new`, `inspection-detail`, `kitchen`, `meters`, `hazards`, `violations`, `profile` + `ManagerShell` | 4 routes missing `<h1>`; `violations.tsx:144` unnamed close button; `ManagerShell` overlay lacks `role="dialog"` & focus trap; `kitchen` omits `<QueryState>`; unlabelled selects/textareas in `inspection-new` & `meters` | `[UNVERIFIED]` |

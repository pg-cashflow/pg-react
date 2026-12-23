# PG Cashflow (`pg-react`) — Design Council Review & Implementation Specification (v2)

**Target repository:** `C:\Users\divak\Downloads\pg-react` (canonical React frontend)  
**Review date:** 2026-12-22 (Revision 2 — evidence reconciled before Batch A approval)  
**Framework:** The Design Council — *Jony Ive (Material Truth) · Dieter Rams (Honest Restraint) · Zaha Hadid (Movement Through Space) · Bjarke Ingels (Playful Function) · Don Norman (Human-Centered Affordance)*  
**Mode:** Read-only decision document (**zero application source, CSS, component, or token modifications**).  
**Frozen boundary:** `pg-go` and `pg-go/web/` untouched. All 18 pre-existing uncommitted files + `docs/audits/PHASE_5A_VISUAL_AUDIT.md` preserved intact.

---

## Evidence Status Legend

| Tag | Meaning |
| :--- | :--- |
| `[VERIFIED]` | Supported by live browser screenshots (Phase 5A / 5B Chrome 159 CDP captures) or executed scripts/tests. |
| `[STATIC]` | Established directly from live source-code, CSS token, and JSX AST/tag-boundary inspection of `pg-react` post-Phase 5B. |
| `[UNVERIFIED]` | Visual rendering, spatial rhythm, dark/light polish, and real-device ergonomics on **authenticated surfaces** (Owner, 9 Finance screens, Tenant, Manager, Platform Ops) pending Phase 5C test-session screenshots. **No visual defects are invented for unverified screens.** |

---

## Revision 2 — Reconciliation Summary (All 5 Pre-Batch-A Corrections Applied)

| # | Correction Requested | Reconciled Finding (Live Measured) |
| :-: | :--- | :--- |
| 1 | **Reconcile form-control inventory** | Live exact JSX tag-boundary classifier (`182 === 182`): **`104 / 182` programmatically named** (`73` explicit `aria-label`/`aria-labelledby`, `16` wrapped by `<label>…</label>` including 2 `sr-only` file inputs, `15` matched `htmlFor` ↔ `id`), **`78` adjacent `<label>` without `htmlFor`/wrapping**, **`0` true zero-label**. `[STATIC]` |
| 2 | **Publish exact semantic token mapping matrix** | Documented context-based migration matrix for all `226×` legacy alias hits — **no blind global remapping** of `bg-surface-elevated` (`64×`). Four distinct surface concepts defined (`--bg`, `--surface`, `--surface-muted`, `--surface-elevated`). `[STATIC]` |
| 3 | **Define typography recipes & Indic parity contract** | Additive contract approved: keep existing `.t-*` classes; add **3 minimal semantic recipes** (`.t-page-title`, `.t-label`, `.t-table`) reusing existing scale values and inheriting `te-IN` / `ta-IN` / `kn-IN` adjustments. `[STATIC]` |
| 4 | **Cross-reference `DC-*` IDs to exact files & Batch A–D sequence** | Mapped every `DC-*` item to exact file paths, baseline metrics, dependencies, and measurable acceptance criteria aligned with the revised Batch A–D sequence. |
| 5 | **Scope `platform/finance.tsx` separately & refine 5-lens scorecard** | Excluded `platform/finance.tsx` (`role === "platform_ops"`) from Owner Finance Batch B into its own **Platform Ops** section. Relabelled the **3.5 / 5** rating as **heuristic** with principle → evidence → deficiency → recommendation → acceptance criterion. |

---

## 1. Executive Assessment

### Product Design Maturity: **~3.5 / 5 (Heuristic — provisional, pending Phase 5C authenticated visual evidence)**

`pg-react` has a strong architectural foundation: warm ledger-paper canvas (`#FAFAF7` / `#15130F`), IBM Plex Sans + Mono with tabular currency numerals, purposeful portal accents (Owner Teal `#0E5C4F`, Tenant Marigold `#E8A324`, Manager Graphite `#3E4650`), Indic script scaling (`te-IN`, `ta-IN`, `kn-IN`), shared `<Dialog>` / `<ConfirmDialog>` / `<FormField>` primitives, and automated regression gates.

**Engineering judgment:** *Make `pg-react`'s design system boringly reliable before making its interface more visually ambitious.* Consolidation and consistent application are higher-leverage than any wholesale redesign.

### Heuristic Five-Lens Framework (Evaluation Rubric)

These lenses are qualitative critique prompts — **not** objective quantitative scores.

| Lens | Evaluation Principle | Observable Evidence (`[STATIC]` / `[VERIFIED]`) | Concrete Deficiency | Actionable Recommendation | Measurable Acceptance Criterion |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Ive** *(Material Truth)* | Surface & line tokens honor the ledger-paper material across all 6 portal/theme pairs. | `src/index.css` warm paper + IBM Plex pairing; `bg-surface-elevated` (64×) maps to `var(--bg)`; `finance/index.tsx` uses `bg-success/10`. | Ambiguous surface alias (`bg-surface-elevated`) and raw opacity tints undermine semantic purity. | Migrate `bg-surface-elevated` via context-based matrix (§3.1); replace raw `/10` tints with `--success-tint` / `--danger-tint`. | 0 ambiguous `bg-surface-elevated` usages; palette lint passes all 6 theme/portal pairs. |
| **Rams** *(Honest Restraint)* | Every border, utility, and copy block earns its place. | `1,082×` raw `text-xs/sm/base/lg` vs `736×` `.t-*`; `reports.tsx` has `22×` `border-hairline`; `landing.tsx` repeats value props across 3 sections. | Duplicate token dialect (`226×` aliases) and visual noise from nested hairlines. | Add 3 semantic type recipes (§3.2); ratchet legacy aliases and off-spec radii without mass churn. | Zero regressions on ratchet scripts; no unnecessary new font sizes. |
| **Hadid** *(Movement Through Space)* | Page titles, navigation, and scrolling guide users cleanly through workflows. | `FinanceNav.tsx` renders 9 tabs flat in a single horizontal strip (`no-scrollbar`, no overflow fade cue). | On 390px mobile, tabs 5–9 can hide off-screen with no spatial affordance; accounting stages blur together. | Group into *Run · Reconcile · Close* with subtle divider spacing + horizontal edge-fade cue. | Visible overflow affordance on 390px; all 9 tabs reachable with `aria-current="page"`. |
| **Ingels** *(Playful Function)* | Restraint creates personality inside functional constraints. | Domain glossary (*ledger, passbook, due code, warden*); `StreakFlame.tsx` on Tenant; `/landing` copy voice. | `Month Close` is a major Owner milestone with no quiet completion seal; `landing.tsx` English-only arrays break warmth in Indic locales. | Localize remaining `landing.tsx` copy; consider a dignified `CLOSED · YYYY-MM` seal on closed periods. | Full 4-locale parity on `landing.tsx`; zero extra motion under `prefers-reduced-motion`. |
| **Norman** *(Affordance & Clarity)* | Controls teach themselves and fail loudly without confusion. | `OtpInput` preserves native SMS autofill; **19/29** interactive Finance controls use `border-hairline` (1.29:1); `78/182` controls have adjacent unassociated `<label>`. | Editable filters blend into paper; failed requests on `refunds.tsx` / `unapplied-receipts.tsx` lack standardized `<QueryState>`. | Apply `border-border-control` to interactive controls; wrap high-risk money routes in `<QueryState>`; wire `htmlFor`/`id` on 78 adjacent labels. | `182/182` controls programmatically named; Finance interactive controls pass WCAG 1.4.11 ≥3:1; failed money query never looks like `₹0`. |

---

## 2. Independent Design Critiques by Surface

### 2.1 Public & Authentication
*Scope:* `landing.tsx`, `login.tsx`, `invite.tsx` (`/`), `join.tsx` (518 LOC), `activation.tsx`, `contact.tsx`, `privacy.tsx`, `refund-policy.tsx`, `terms.tsx`, `access-denied.tsx`, `not-found.tsx`, `AuthLayout.tsx`, `PublicPolicyLayout.tsx`, `MfaChallengePanel.tsx`, `OtpInput.tsx`.

- **Verified strengths:** `0px` horizontal overflow on `/landing` at 390px light & dark (Phase 5B `[VERIFIED]`); crisp dark-teal dev banner contrast on `/login` (Phase 5B `[VERIFIED]`); native `one-time-code` autofill on `OtpInput` (`[STATIC]`).
- **Deficiencies:**
  - `landing.tsx` mixes `t()` keys with hardcoded English arrays (`FUNDAMENTALS`, `VERIFICATION_STEPS`, role `benefits`) (`[STATIC]`).
  - **4** inline public CTAs remain at 16–18px height (3 in `landing.tsx` role cards, 1 in `login.tsx:356`) (`[VERIFIED]`).
  - `/invite` renders 404 while canonical invite entry lives at `/` (`[VERIFIED]`).
- **Visual polish (`[UNVERIFIED]`):** Short-laptop hero threshold (1280×720) and `join.tsx` multi-step transitions.

### 2.2 Owner Core (excluding Owner Finance & Platform Ops)
*Scope:* `dashboard.tsx`, `dues.tsx` (776 LOC), `payments.tsx`, `payouts.tsx` (778 LOC), `reconciliation.tsx` (531 LOC), `tenants.tsx` (523 LOC), `joins.tsx`, `kyc.tsx`, `reports.tsx`, `facility.tsx` (750 LOC), `attendance.tsx` (640 LOC), `reminders.tsx`, `events.tsx`, `more.tsx`, + 14 owner components.

- **Static strengths:** All Owner modals compose `<Dialog>` with `busy` Escape guards; `joins.tsx` uses `<ConfirmDialog danger />`; `AppShell` handles `ROUTES_WITH_OWN_H1` delegation.
- **Deficiencies:**
  - `TopBar.tsx:85` renders shell-owned `<h1>` with `.t-h3` (16px) — decoupled semantic recipe `.t-page-title` needed (`[STATIC]`).
  - `TopBar.tsx:77-78` hardcodes `"Collapse sidebar"` / `"Pin sidebar"` (`[STATIC]`).
  - `TopBar.tsx:89` uses `text-accent` on shared PWA badge (fails contrast in light-mode Tenant) (`[STATIC]`).
  - `owner/more.tsx` fetches data without `<QueryState>` (`[STATIC]`).
  - Oversized modules (`payouts.tsx` 778 LOC, `dues.tsx` 776 LOC, `facility.tsx` 750 LOC, `attendance.tsx` 640 LOC).
- **Visual polish (`[UNVERIFIED]`):** Table density, sticky alignment, 390px horizontal scroll, dark-mode hairlines.

### 2.3 Owner Finance (Canonical — Exactly 9 Screens)
*Shared Chrome:* `src/components/owner/FinanceNav.tsx`. *(Note: `platform/finance.tsx` is explicitly excluded — see §2.6.)*

#### Shared `FinanceNav.tsx` Findings (`[STATIC]`)
- All 9 tab labels are **hardcoded English** (must move to `en-IN`, `te-IN`, `ta-IN`, `kn-IN` — no `lint-allow-i18n` exceptions).
- Uses raw `text-xs` (misses Indic scaling) and `py-2` (~32px height on touch).
- `overflow-x-auto no-scrollbar` has no edge-fade scroll affordance at 390px.
- Already properly wired: `aria-label="Finance sections"` and `aria-current="page"`.

#### Exact Per-Screen Static & Interactive Control Border Audit (`[STATIC]` — visual `[UNVERIFIED]`)

| # | Route File | LOC | `QueryState` | Interactive Controls (`input`/`select`/`textarea`) | `border-border-control` | `border-hairline` on Controls | `.t-amount` / `AmountBadge` | `bg-surface-muted` | Primary Action |
| :-: | :--- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :--- |
| 1 | `finance/index.tsx` | 271 | 4 | 1 | 0 | **1** (`select#finance-period`) | 18 | 0 | `border-border-control` + `min-h-[44px]` on period `<select>`; replace `bg-success/10` / `bg-danger/10` with semantic tints. |
| 2 | `finance/expenses.tsx` | 537 | 4 | 10 | 0 | **10** | 4 | 2 | **Highest Finance priority:** migrate all 10 form controls to `border-border-control` + `.t-label`. |
| 3 | `finance/budgets.tsx` | 276 | 4 | 4 | 2 | **2** | 5 | 2 | Migrate remaining 2 controls to `border-border-control`. |
| 4 | `finance/capital.tsx` | 266 | 4 | 3 | **3** | **0** | 9 | 1 | Already clean on control borders! Use as reference pattern. |
| 5 | `finance/statements.tsx` | 304 | 10 | 1 | 0 | **1** | 8 | 9 | Migrate 1 filter control to `border-border-control`. |
| 6 | `finance/reports.tsx` | 440 | 12 | 1 | 0 | **1** | 18 | 17 | Migrate 1 filter control to `border-border-control`; keep structural dividers as `--hairline` (do **not** darken all 22 dividers). |
| 7 | `finance/close.tsx` | 411 | 4 | 4 | 3 | **1** | 6 | 6 | Migrate remaining 1 control; verify busy states on close/reopen dialogs in Phase 5C. |
| 8 | `finance/unapplied-receipts.tsx` | 506 | **0** | 3 | 1 | **2** | 2 | 0 | Wrap in `<QueryState>` (distinguish loading / empty / error / unauthorized — never show failed fetch as `₹0`); migrate 2 controls. |
| 9 | `finance/refunds.tsx` | 444 | **0** | 2 | 1 | **1** | 2 | 0 | Wrap in `<QueryState>` + migrate 1 control; consider shared `ResolutionSplitPane` with #8. |
| | **Total (9 screens)** | **3,455** | **7/9** | **29** | **10** | **19** | **72** | **37** | **Only interactive controls (19) need `border-border-control` — NOT decorative table dividers.** |

### 2.4 Tenant Portal
*Scope:* `dashboard.tsx`, `dues.tsx`, `payments.tsx`, `rewards.tsx`, `community.tsx` (619 LOC), `profile.tsx`, `kyc-return.tsx`, `pay-return.tsx`, + `TenantShell.tsx`, `TenantSidebar.tsx`, `TenantBottomNav.tsx`.

- **Static strengths:** Marigold identity with WCAG-AA `--accent-text` (`#8F5D06`, 5.37:1 light mode, verified by `contrast.test.ts`); skip link & thumb-zone `TenantBottomNav`; reduced-motion-safe `StreakFlame.tsx`.
- **Deficiencies:** `TopBar.tsx:89` PWA badge still uses `text-accent` (marigold on marigold-tint in light mode); `community.tsx` is 619 LOC (decomposition candidate); `kyc-return.tsx` / `pay-return.tsx` omit `<QueryState>` (verify error/timeout recovery UX in Phase 5C).
- **Visual polish (`[UNVERIFIED]`):** Warmth, card density at 390px, dark-mode contrast on `rewards.tsx` and `community.tsx`.

### 2.5 Manager (Warden) Portal
*Scope:* `inspections.tsx`, `inspection-new.tsx`, `inspection-detail.tsx`, `hazards.tsx`, `violations.tsx`, `kitchen.tsx`, `meters.tsx`, `profile.tsx`, + `ManagerShell.tsx`.

- **Static strengths:** Graphite utility accent; bottom-anchored `setAction` thumb-zone CTA; skip link; first-access language prompt inside `<Dialog>`.
- **Deficiencies:** `TopBar` `<h1>` uses `.t-h3` (16px) across 4 Manager routes (`hazards`, `inspection-detail`, `inspections`, `kitchen`).
- **Visual polish (`[UNVERIFIED]`):** One-handed photo capture, low-light stairwell dark mode, daylight glare legibility, spotty-network recovery.

### 2.6 Platform Ops (`platform/finance.tsx` — Separate Workstream)
*Scope:* `src/routes/platform/finance.tsx` (1,392 LOC), gated to `role === "platform_ops"` (`src/auth/roles.ts:2`, `src/router.tsx:170,738`). **Explicitly excluded from Owner Finance Batch B.**

- **Why separate:** Distinct authorization boundary (`platform_ops`), absent from Owner navigation, separate operational persona and data density requirements.
- **Tracked Platform Ops findings (`[STATIC]` / `[UNVERIFIED]`):**
  - **1,392 LOC monolith** (largest route in `pg-react`).
  - **Missing `<QueryState>`** — must distinguish loading, empty, error, unauthorized, and stale states on platform-wide financial operations.
  - Needs independent assessment of navigation chrome, authorization/forbidden states, dense operational tables, keyboard operation, and accessibility.
- **Note:** Exclusion from Batch B does **not** exempt this route from design-system standards.

---

## 3. Design-System Assessment & Approved Contracts

### 3.1 Semantic Token Mapping Matrix (`src/index.css`) — **No Blind Global Replacement**

Four distinct surface concepts are established:
- **`--bg`:** Application canvas and recessed/inset surfaces.
- **`--surface`:** Primary card and modal surfaces.
- **`--surface-muted`:** Subtly differentiated or subdued surfaces (and current hover surface on `--surface` until usage justifies a dedicated `--surface-hover`).
- **`--surface-elevated`:** Genuinely raised layers with distinct visual depth *(create/keep only where justified)*.

**Legacy alias inventory (`226×` total across non-test `src/` `[STATIC]`):**

| Legacy Alias | Hits | Context / Parent Relationship | Canonical Target | Migration Rule |
| :--- | :---: | :--- | :--- | :--- |
| `bg-surface-elevated` | **64** | Button hover inside card/modal (`hover:bg-surface-elevated` over `--surface`) | `hover:bg-surface-muted` | **Contextual only — do NOT globally remap `--color-surface-elevated`.** Classify all 64 callers first. |
| `bg-surface-elevated` | *(subset)* | Input well inside card (recessed) | `bg-bg` (or `bg-surface-muted` when stronger separation needed) | Verify in all 6 portal/theme combinations. |
| `bg-surface-elevated` | *(subset)* | Chip/badge background inside card | `bg-bg` or `bg-surface-muted` | Verify selected, unselected, disabled, hover states. |
| `text-text-muted` | **68** | Secondary/supporting text | `text-ink-muted` | Verify contrast ≥ 4.5:1 on target surface. |
| `text-text` | **50** | Primary body/heading text | `text-ink` | Direct semantic equivalence. |
| `border-border` | **48** | Decorative divider / card edge | `border-hairline` | Keep subtle (1.29:1) for non-control dividers only. |
| `border-border` | *(subset)* | Interactive `<input>` / `<select>` / `<textarea>` / outline button | `border-border-control` | Must meet WCAG 1.4.11 ≥ 3:1 in light & dark. |
| `text-danger-text` / `bg-danger-bg` / `border-danger-border` | **14** (6+4+4) | Error/destructive feedback | `text-danger` / `bg-danger-tint` / `border-danger/35` | Direct semantic equivalence. |
| `--color-primary` | 0 callers | Unused alias in `@theme inline` | Remove after check | Already disallowed by `check-palette.mjs`. |

**Migration stages:** (A) Classify all 64 `bg-surface-elevated` callers by parent surface & state → (B) Replace callers contextually → (C) Remove obsolete aliases from `@theme inline` → (D) Enforce via `check-palette.mjs` ratchet.

### 3.2 Approved Typography Recipe Contract (Additive — Option 1)

**Governing principle:** *One underlying typography scale, multiple semantic recipes, one consistent Indic-language adaptation layer.*

Existing `.t-*` classes are **preserved** (no mass rename of hundreds of callers). Add **three minimal semantic recipes** in `src/index.css`, reusing the existing scale declarations and inheriting Indic (`te-IN`, `ta-IN`, `kn-IN`) adjustments:

| Recipe | Status | Semantic Purpose | Scale Mapping (Existing Values — No New Font Sizes) | Indic Parity (`te-IN` / `ta-IN` / `kn-IN`) |
| :--- | :---: | :--- | :--- | :--- |
| `.t-page-title` | **NEW (Batch A)** | Shell/TopBar application page headings (`<h1>` decoupled from marketing size) | Existing heading scale selected for shell context (e.g., `18px / 24px`, `700`, `-0.01em` — same as `.t-h2`, keeping `TopBar` compact on 390px & desktop) | Inherit `line-height: 1.6` |
| `.t-label` | **NEW (Batch A)** | Form labels and field descriptors | Same base metrics as `.t-caption` / `.t-body-sm` (weight `500`–`600`) | Inherit grouped Indic size + `line-height: 1.6` rule |
| `.t-table` | **NEW (Batch A)** | Dense tabular information (non-amount cells) | Same base metrics as `.t-body-sm` (`13px / 18px`, `400`) | Inherit `14px`, `line-height: 1.6` |
| `.t-display`, `.t-h1`–`.t-h3`, `.t-body`, `.t-body-sm`, `.t-caption`, `.t-micro` | Preserve | Existing hierarchy | Unchanged | Unchanged |
| `.t-amount`, `.t-amount-lg`, `.t-display-num`, `.t-code`, `.t-date` | Preserve | Monetary values & identifiers (IBM Plex Mono, `tabular-nums`) | Unchanged | Unchanged |

**Live typography metrics (`171` non-test `.ts`/`.tsx` files `[STATIC]`):**
- Raw Tailwind sizes: **`1,082`** (`text-xs`: 658, `text-sm`: 346, `text-base`: 69, `text-lg`: 9)
- Canonical `.t-*` classes: **`736`** (`t-caption`: 217, `t-micro`: 151, `t-body-sm`: 136, `t-body`: 93, `t-h3`: 47, `t-h2`: 44, `t-h1`: 32, `t-code`: 13, `t-amount-lg`: 12, `t-amount`: 10, `t-display-num`: 10, `t-display`: 3, `t-date`: 3)

**Multilingual acceptance requirement:** Verify computed `font-size`, `line-height`, `font-weight`, and line-wrapping for **English (`en-IN`), Telugu (`te-IN`), Tamil (`ta-IN`), and Kannada (`kn-IN`)** in actual browser checks before migrating raw utilities broadly.

### 3.3 Border-Radius Guidance
Keep **3 canonical structural radii** (`14px` card, `10px` control, `24px` bottom sheet) with **explicit documented exceptions** for pills/avatars (`rounded-full`), small badges (`rounded-md`/`rounded-[6px]`), and specialized elements — rather than mathematically uniform rounding everywhere. Current drift (`rounded-xl`: 422, `rounded-2xl`: 115, `rounded-lg`: 111) should ratchet downward via recognizable component recipes.

### 3.4 Exact Form-Control Inventory (Live Verified `[STATIC]`)

Measured by exact JSX `<input>`, `<select>`, `<textarea>` opening-tag boundary parsing + `<label>…</label>` nesting spans across all non-test `.tsx` files (`182 === 182`):

| Category | Count | Share | Notes |
| :--- | :---: | :---: | :--- |
| Explicit `aria-label` / `aria-labelledby` | **73** | 40.1% | Valid WCAG 4.1.2 |
| Wrapped by `<label>…</label>` | **16** | 8.8% | Valid (includes 2 `sr-only` file inputs) |
| Matched `htmlFor` ↔ `id` | **15** | 8.2% | Valid WCAG 4.1.2 |
| **Total programmatically named** | **104** | **57.1%** | Exact reconciled baseline |
| Adjacent `<label>` (no `htmlFor` / wrapping) | **78** | 42.9% | Remaining Batch C migration backlog |
| True zero-label | **0** | 0.0% | Closed |
| **Total non-hidden controls** | **182** | **100%** | Sum verified |

---

## 4. Revised Implementation Batches (`DC-*` Cross-Reference)

**Strict execution gate: Do NOT modify code until the user explicitly approves Batch A.**

### Batch A — Design-System Foundations *(CONDITIONALLY ACCEPTED — 2026-12-22)*
**Goal:** Establish coherent, enforceable design rules and fix the highest-leverage shared defects without changing the established brand.

| ID | Task | Status | Exact Files | Measurable Outcome |
| :--- | :--- | :---: | :--- | :--- |
| **DC-01A** | Add semantic recipes `.t-page-title`, `.t-label`, `.t-table` reusing existing scale values + grouped `te-IN`/`ta-IN`/`kn-IN` Indic rules | **Accepted** | `src/index.css`, `docs/DESIGN_SYSTEM.md`, `docs/CRAFT.md` | Zero new font sizes; Indic rules inherited identically; `typographyContract.test.ts` (3/3 PASS); `lint:type` PASS. |
| **DC-01B** | Fix shared PWA badge foreground contrast (`text-accent` → `text-accent-text`) | **Accepted** | `src/components/layout/TopBar.tsx:89` | Passes WCAG ≥ 4.5:1 on light-mode Tenant & all 6 portal/theme combinations (`contrast.test.ts` 7/7 PASS). |
| **DC-01C** | Produce exact 64-entry classification table for `bg-surface-elevated` (zero blind global remaps) | **Accepted; 64 caller migrations deferred (Batch D)** | `docs/audits/SURFACE_ELEVATED_MATRIX.md` | Classification complete (64/64). Obsolete utility is **not** removed yet; 64 callers migrate in Batch D (`DC-08`). |
| **DC-02** | Cross-layer error-code contract discrepancy (`error-codes.json` 98 vs `ERROR_CODES` 100: `push.endpointInvalid`, `push.endpointConflict`) | **Deferred (cross-layer dependency)** | Read-only check against `pg-go/internal` | `pg-go` & `error-codes.json` remain 98-code byte-for-byte identical. Does **not** block Owner Finance Batch B. |
| **DC-06** | Switch `TopBar` `titleAs="h1"` to `.t-page-title` (preserving conditional `<h1>` ownership across all 3 shells) + localize sidebar tooltips across 4 locales | **Accepted** | `src/components/layout/TopBar.tsx`, `src/i18n/messages/{en,te,ta,kn}-IN.ts` | Conditional `<h1>` ownership preserved; 1,342 keys with 100% 4-locale parity. Native-language review queued for visual QA. |

**Batch A Approval Checkpoint:** Green `npm run lint`, `npm test` (66/66), `npm run build`; verify computed typography & wrapping across `en-IN`/`te-IN`/`ta-IN`/`kn-IN`; review `SURFACE_ELEVATED_MATRIX.md` before Batch B.

---

### Batch B — Owner Finance Consistency *(IMPLEMENTED — 2026-12-22; 9 Canonical Screens Only; Awaiting Batch C Approval)*
**Goal:** Standardize Finance interactive control boundaries, navigation localization, high-risk query states, and typography recipes. *(Excludes `platform/finance.tsx`.)*

| ID | Task | Status | Exact Files | Measurable Outcome |
| :--- | :--- | :---: | :--- | :--- |
| **DC-03** | Upgrade `FinanceNav.tsx`: localize all 9 tabs + `aria-label` (4 locales, no `lint-allow-i18n`), apply `.t-label`, `min-h-[40px]` touch height, horizontal edge-fade cue, and 3-chapter grouping (*Run · Reconcile · Close*) | **DONE** | `src/components/owner/FinanceNav.tsx`, `src/i18n/messages/{en,te,ta,kn}-IN.ts` | 0 hardcoded English labels; 1,352 keys at 100% parity; AST literals **548/552**; `financeBatchB.test.ts` & `semanticA11y.test.ts` PASS. |
| **DC-04** | Wrap `refunds.tsx` and `unapplied-receipts.tsx` in `<QueryState>` + `role="alert"` inline action error banners | **DONE** | `src/routes/owner/finance/refunds.tsx`, `src/routes/owner/finance/unapplied-receipts.tsx` | **9 / 9** canonical Owner Finance routes now compose `<QueryState>`; failed query never renders as `₹0`. |
| **DC-01D** | Fix all **19** interactive Finance form controls (`border-hairline` → `border-border-control`), apply `.t-label` / `rounded-[10px]`, and replace `bg-success/10` & `bg-danger/10` in `index.tsx` + `warning/15`/`success/15`/`danger/15` pills with semantic tints | **DONE** | 8 Owner Finance routes (`capital.tsx` already 3/3) | **29 / 29** Finance interactive controls use `border-border-control` (`financeBatchB.test.ts` enforces zero regressions); decorative dividers remain `--hairline`. |

**Batch B Approval Checkpoint:** `npm run lint` PASS, targeted Vitest 22/22 PASS, `npm run build` PASS. Live authenticated 390px/1280px light/dark visual check & native-language review remain **`[UNVERIFIED]`** pending Phase 5C. Pre-existing `src/test/i18n.test.ts:394` (`98 vs 100` error codes) remains tracked separately under `DC-02`.

---

### Batch C — Product Surface Elevation *(ACCEPTED — 2026-12-23; Next Major Checkpoint: Phase 5C Authenticated Visual Inspection)*
| ID | Task | Status | Exact Files | Measurable Outcome |
| :--- | :--- | :---: | :--- | :--- |
| **DC-05** | Wire `htmlFor`/`id` across **all 64 / 64** in-scope adjacent-label controls across 21 files | **Accepted (100% in-scope; 14 Platform Ops excluded)** | 6 Finance + 7 Payment/KYC/Proof/Leave/Tenant/Manager + 8 Owner operational/modal files (`facility`, `CreateStaffModal`, `SlotInviteCard`, `AddPropertyModal`, `CreatePayeeModal`, `RefundModal`, `MarkAttendanceModal`, `dues`) | Exact JSX classifier: **`168 / 182`** named (`explicitAria: 73`, `wrappedLabel: 16`, `matchedFor: 79`; **`0`** remaining in-scope); `batchC.test.ts` (3/3 PASS). |
| **DC-07** | Add same-origin `/invite` → `/` redirect preserving `search` & `hash`; localize `landing.tsx` (`FUNDAMENTALS`, `VERIFICATION_STEPS`, role `benefits` — 28 keys × 4 locales); confirm `owner/more.tsx` has 0 `useQuery` calls; preserve Phase 5B target sizes | **Accepted** | `src/router.tsx`, `src/routes/landing.tsx`, `src/i18n/messages/{en,te,ta,kn}-IN.ts` | **1,380** keys at **100%** 4-locale parity; zero new `lint-allow-i18n` exemptions; `/invite` preserves params & hash. |
| **DC-09** | Execute **Phase 5C** read-only authenticated visual verification (Owner: dashboard/dues/payments · Finance: all 9 screens · Tenant: dashboard/dues/profile/community · Manager: dashboard/inspections/violations/meters; 390px + 1280px, light + dark) | **AWAITING MANUAL SIGN-IN** | `docs/audits/PHASE_5C_VISUAL_AUDIT.md` | Authenticated `[UNVERIFIED]` tags replaced with real screenshot evidence. |

**Batch C Full Verification Gate:** `npm run lint` **PASS** (0 warnings, 0 errors, 259 files); `check-company.test.mjs` **7/7 PASS**; `tsc -b` **PASS**; full Vitest suite **69/70 files (`372/373` tests)** — *not classified as fully passing* due to tracked pre-existing cross-layer `DC-02` (`src/test/i18n.test.ts:394`, `98` vs `100` error codes); `npm run build` **PASS**.

**Preserved Engineering Qualifications:**
1. **Accessible names ≠ full accessibility conformance:** `168/182` confirms programmatic naming via the static classifier; meaningfulness, role/state correctness, and keyboard ergonomics still require runtime/screen-reader checks. The `14` Platform Ops controls remain outside scope.
2. **Translation parity ≠ translation quality:** `1,380` keys across 4 locales confirms structural parity only. Native-language review of `te-IN`, `ta-IN`, and `kn-IN` (headings, instructions, financial terms, validation messages, wrapping) remains required.
3. **`/invite` redirect behavioral check pending:** Add live navigation verification covering valid, expired, and malformed codes, query parameters, and URL fragments.

---

### Batch D — Final Quality Enforcement *(Fourth)*
| ID | Task | Exact Files | Effort | Measurable Outcome |
| :--- | :--- | :--- | :---: | :--- |
| **DC-08** | Execute contextual `bg-surface-elevated` migration (from `SURFACE_ELEVATED_MATRIX.md`), remove obsolete aliases from `@theme inline`, and add non-blocking baseline ratchets for legacy aliases, raw `text-xs/sm`, and off-spec radii | `src/index.css`, `scripts/check-palette.mjs`, `scripts/check-typography.mjs` | M | Zero ambiguous aliases; CI blocks regressions on new features. |
| **DC-10** | Decompose oversized Owner/Tenant route files (`payouts.tsx` 778, `dues.tsx` 776, `facility.tsx` 750, `attendance.tsx` 640, `community.tsx` 619) | Route modules & extracted components | L | No Owner/Tenant route exceeds ~500 LOC; existing Vitest suites green. |

---

### Separate Workstream — Platform Ops (`platform/finance.tsx`)
Tracked independently from Owner Finance Batches A–D:
- **PO-01:** Add `<QueryState>` coverage (loading / empty / error / unauthorized / stale states) to `src/routes/platform/finance.tsx`.
- **PO-02:** Independent UX/a11y audit of Platform Ops navigation, authorization boundaries, table density, and decomposition (1,392 LOC).

---

## 5. Non-Negotiable Acceptance Criteria (Every Batch)

| Area | Required Evidence |
| :--- | :--- |
| **Design integrity** | Established brand anchors preserved (warm paper, portal accents, IBM Plex, domain glossary). |
| **Token migration** | Semantic mapping verified across all 6 portal/theme combinations — zero blind global remaps. |
| **Typography** | Computed font-size, line-height, weight, and wrapping verified for `en-IN`, `te-IN`, `ta-IN`, `kn-IN`. |
| **Accessibility** | Contrast (≥4.5:1 text / ≥3:1 interactive controls), keyboard Escape/Tab, programmatic naming. |
| **Responsive** | `390px` and `1280px` screenshots (zero unintended horizontal overflow). |
| **Interaction** | Loading, empty, error, unauthorized, stale, and success states distinct. |
| **Regression** | `npm run lint`, `npm test`, and `npm run build` green. |
| **Scope** | `git diff` clean; unrelated dirty files and `pg-go` / `pg-go/web/` untouched. |

---

## Stopping Condition Confirmation

- Updated `C:\Users\divak\Downloads\pg-react\docs\audits\DESIGN_COUNCIL_REVIEW.md` (v2) **only**.
- **Zero** application source, CSS, component, or token files modified.
- All 18 pre-existing uncommitted files preserved untouched.
- `pg-go` and `pg-go/web/` remain clean and untouched.
- Ready for explicit **Batch A** approval.

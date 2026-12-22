# PG React — Design System Gaps & Token Architecture Audit

**Companion to:** [DESIGN_ELEVATION_AUDIT.md](./DESIGN_ELEVATION_AUDIT.md) | [REMEDIATION_PLAN.md](./REMEDIATION_PLAN.md)  
**Target:** `C:\Users\divak\Downloads\pg-react`  
**Baseline:** Commit `cf42887`

---

## 1. Token Layer Gaps (`src/index.css`)

### 1.1 Duplicate / Conflicting Semantic Aliases
`@theme inline` currently exports **two competing naming vocabularies** simultaneously:
- Canonical PG Cashflow tokens (`--color-bg`, `--color-surface`, `--color-ink`, `--color-ink-muted`, `--color-hairline`, `--color-accent`, `--color-danger`, `--color-danger-tint`)
- Legacy/shadcn-style aliases (`--color-text`, `--color-text-muted`, `--color-border`, `--color-primary`, `--color-surface-elevated`, `--color-danger-text`, `--color-danger-bg`, `--color-danger-border`)

**Evidence:**
- `bg-surface-elevated` (70×), `text-text-muted` (72×), `text-text` (58×), `border-border` (56×), `text-danger-text` (6×), `bg-danger-bg` (4×), `border-danger-border` (4×).
- Worse, `--color-surface-elevated` maps to `var(--bg)` (the *lower* base paper canvas), inverting elevation semantics.
- `scripts/check-palette.mjs` forbids `text-primary`, yet `@theme inline` still exports `--color-primary` (and `bg-primary` / `border-primary` are not checked).

**Recommended fix:** Deprecate alias tokens (`text-text`, `text-text-muted`, `border-border`, `bg-surface-elevated`, `primary`) in `DESIGN_SYSTEM.md`, migrate callers to canonical tokens, and remove unused aliases from `@theme inline`.

### 1.2 Missing Essential Semantic Tokens
| Missing Token | Purpose | Replaces |
| :--- | :--- | :--- |
| `--accent-text` (`color-accent-text`) | WCAG AA ≥ 4.5:1 foreground accent for text/icons (resolves Tenant light-mode marigold 2.17:1 fail → `#8F5D06` 5.37:1) | Foreground `text-accent` uses |
| `--border-control` (`border-control`) | WCAG 1.4.11 ≥ 3:1 border for interactive inputs/selects/buttons (resolves `--hairline` 1.29:1 fail) | `border-hairline` on form controls |
| `--surface-muted` (`bg-surface-muted`) | Subtle tinted surface for table headers, nested panels, metric wells | 42× dead `bg-surface-muted` + 6× dead `bg-surface-subtle` |
| `--radius-card`, `--radius-control`, `--radius-sheet` | Canonical radius tokens (14px / 10px / 24px) | Mixed `rounded-lg`/`xl`/`2xl`/`3xl`/`[12px]`/`[16px]` |

---

## 2. Phantom Utility Classes (No Definition Anywhere)

| Class | Count | Locations | Impact |
| :--- | :---: | :--- | :--- |
| `bg-surface-muted` | 42× | 6 Finance routes (`reports`, `statements`, `close`, `budgets`, `expenses`, `capital`) | Transparent background — visual hierarchy flattened |
| `bg-surface-subtle` | 6× | `src/components/auth/MfaChallengePanel.tsx` | Transparent background on MFA recovery/inputs |
| `border-border-subtle` | 6× | `src/components/auth/MfaChallengePanel.tsx` | Missing/default border on MFA inputs |
| `animate-in` / `fade-in` / `slide-in-from-bottom` | 20× | Modals, dropdowns, update prompt | Dead enter animations (`tailwindcss-animate` not installed) |
| `animate-spin-reverse` | 1× | `ServiceWorkerUpdatePrompt.tsx:78` | Static refresh icon |

---

## 3. Automated Enforcement Gaps (`scripts/`)

| Gate Script | Current Blind Spots | Recommended Enhancement |
| :--- | :--- | :--- |
| `scripts/check-palette.mjs` | Misses `text-text`, `text-text-muted`, `border-border`, `bg-surface-elevated`, `bg-primary`, `border-primary`, `bg-surface-muted`, `bg-surface-subtle`, `border-border-subtle`, `bg-white`/`text-white`/`bg-black`/`text-black`; skips `src/components/ui` | Add ratchet or check for phantom tokens + deprecated alias tokens; cover all of `src/` |
| `scripts/check-typography.mjs` | Misses raw `text-xs` (712×), `text-sm` (379×), `text-base` (65×), `text-lg` (15×); does not check `tabular-nums`/`.t-amount` in Finance | Add warning/ratchet mode for raw `text-xs`/`sm`/`base`/`lg` so Indic script scaling applies universally |
| `oxlint` (`.oxlintrc.json`) | No active rules catching `role="dialog"` omissions, unnamed icon buttons, `<nav>` without `aria-label`, or `window.confirm` | Add lightweight custom check script `scripts/check-a11y-static.mjs` for dialog/nav/confirm/label regressions |
| Radius enforcement | None (12 distinct radius values in production) | Add optional ratchet script `scripts/check-radii.mjs` once canonical radii are finalized |

---

## 4. Missing Shared Component Primitives

`docs/DESIGN_SYSTEM.md` documents recipes but does not provide shared components for the highest-drift patterns:

1. **`Dialog` / `Modal` shell** — Wraps `useDialogFocusTrap`, enforces `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, `aria-describedby`, `Escape` dismissal, backdrop click, focus return, and `rounded-[14px]` / mobile sheet `rounded-t-[24px]`. Eliminates 20+ inconsistent ad-hoc `fixed inset-0` modals.
2. **`FormField` wrapper** — Auto-wires `useId()` between `<label htmlFor>`, control `id`, helper text, error `aria-describedby`, `aria-invalid`, and `border-control` styling. Eliminates 70 heuristic unlabelled inputs and WCAG 1.4.11 failures.
3. **`Button` primitive** (or variant helper) — Ensures consistent `h-11` (44px min touch target), `rounded-[10px]`, `bg-accent text-accent-contrast` (never `text-white`), `focus-visible` ring, loading spinner state, and disabled contrast.
4. **Canonical `DataTable` container** — Standardized `overflow-x-auto` wrapper with sticky `border-hairline` header, `bg-surface-muted`, and `.t-amount` right-aligned numeric columns for Owner & Finance tables.

---

## 5. Documentation Drift (`docs/DESIGN_SYSTEM.md` & `docs/CRAFT.md`)

- `DESIGN_SYSTEM.md` says Primary CTA uses `bg-accent text-white` (line 46, 62), which **contradicts** dark mode AND Tenant light mode (`bg-accent text-accent-contrast` is what actually ships in code — 0 `bg-accent text-white` hits remain!).
- `DESIGN_SYSTEM.md` does not document `--accent-text`, `--border-control`, `--surface-muted`, or the dialog focus-trap requirement.
- `DESIGN_SYSTEM.md` does not document the Indic script (`te-IN`, `ta-IN`, `kn-IN`) `.t-*` sizing requirement.
- `CRAFT.md` slow-lane checklist should include keyboard `Escape` + focus trap verification on money/auth modals and Tenant light-mode contrast check.

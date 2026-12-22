---
name: pg-design-review
description: Run a design-system, contrast, accessibility, and craft review against pg-react (Owner, Tenant, and Manager portals) using the repo's authoritative DESIGN_SYSTEM.md, CRAFT.md, and lint gates.
---

# PG Cashflow Design Review (`pg-react`)

**Target repo:** `pg-react` (canonical UI). Do **not** add features or run visual redesigns against `pg-go/web/` (frozen dev-only shell).

**Maturity level:** L1 → L2 (`docs/DESIGN_SYSTEM.md`, `docs/CRAFT.md`, `src/theme/contrast.test.ts`, and automated lint gates). Treat existing docs and lint scripts as authoritative constraints — **polish first**, never invent a competing palette or component dialect.

## 1. Automated Baseline Gates

Run before and after any UI change:

```bash
npm run lint    # oxlint + lint:palette + lint:type + lint:i18n + lint:policy
npm test        # check-company.test.mjs + tsc -b + vitest run
npm run build   # check-company + tsc -b + vite build + prerender + smoke test
```

Check `src/theme/contrast.test.ts` whenever adding or changing color tokens.

## 2. Hard Rules (All 3 Portals)

| Area | Rule |
|---|---|
| Portal accents | Always pair `bg-accent` with `text-accent-contrast` and `bg-danger` with `text-danger-contrast` — **never** `text-white` (fails WCAG AA on marigold Tenant portal and in dark mode). |
| Raw palette | Zero raw Tailwind color classes (`slate`, `amber`, `emerald`, `blue`, `rose`, `purple`, `teal`, etc.) or hex literals in routes/components. Use semantic tokens (`bg-bg`, `bg-surface`, `text-ink`, `border-hairline`, `success`/`danger`/`warning`/`accent`). |
| Typography | Use `.t-*` classes (`.t-display`, `.t-h1`–`.t-h3`, `.t-body`, `.t-caption`, `.t-amount`, `.t-code`). Respect Indic script rules (`te-IN`, `ta-IN`, `kn-IN`). |
| Heading hierarchy | Sidebar/logo text is always a `<span>`, never `<h1>`. Use explicit `ROUTES_WITH_OWN_H1` metadata in shells (`AppShell`, `TenantShell`, `ManagerShell`) so `TopBar` renders `<h1>` only when the route does not own its own `<h1>`, and `"span"` otherwise. |
| Drawers & dialogs | Every modal/drawer must provide: `role="dialog"`, `aria-modal="true"`, `aria-labelledby`/`aria-describedby` (via `useId()`), `Escape` to close (blocked when `busy`), initial focus inside, `Tab`/`Shift+Tab` focus trap, focus restoration to trigger on close, and a non-tabbable backdrop `<button tabIndex={-1}>`. |
| Navigation | Add `aria-label` on `<nav>`, `type="button"` on nav buttons, `aria-current="page"` on active items, distinct Lucide icons in collapsed rails, and a `sr-only focus:not-sr-only` skip link targeting `<main id="main-content" tabIndex={-1}>`. |
| Field forms | 1px `border-hairline` (never `border-2` on manager field ops forms). |
| Motion | Animations (including `.animate-pulse`, `.pg-shimmer`, `.pg-fetching`, `.animate-shake`, `.animate-step-in`) must pause under `@media (prefers-reduced-motion: reduce)`. |
| Money / Slow Lane | No optimistic `"Paid"` state; use glossary words (`ledger`, `passbook`, `due code`) instead of `invoice`/`bill`. |
| i18n | Preserve 100% key parity across `en-IN`, `te-IN`, `ta-IN`, `kn-IN`. Prefer reusing existing keys (`query.emptyLedger`, `payment.*`, `topbar.*`) before adding new keys. |

## 3. Review Output Format

Report findings in a severity-graded table before making shared-component edits:

- **What's working** (≥3 concrete token/component/a11y strengths)
- **P0 — Blockers** (contrast failures, invisible text, keyboard traps, money-state dishonesty)
- **P1 — Major** (missing dialog/drawer focus management, missing `aria-current`, lint gaps, cross-portal regressions)
- **P2 — Minor** (heading hierarchy, duplicate icons, border recipe drift, wrong empty-state copy, reduced-motion gaps, token drift)
- **P3 — Cosmetic / Hygiene** (dead boilerplate CSS, hardcoded non-critical strings, card radius/spacing consistency)

Every finding includes: exact file path & line, root cause, effort (`S`/`M`/`L`), proposed fix, and verification criteria.

## 4. Verification Discipline

- Never claim visual correctness without live rendered inspection (screenshots across desktop `1280×800` and mobile `390×844` in both light and dark modes). If browser remote debugging is unavailable, explicitly mark visual verification **BLOCKED**.
- Prefer reusable shared-component fixes over route-specific CSS patches.
- Never suppress lint rules or weaken existing tests to make a change pass.

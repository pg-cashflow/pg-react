# `bg-surface-elevated` Contextual Migration Matrix (DC-01C)

**Status:** Classification complete (64 / 64 callers inventoried). **Zero blind global remapping.**  
**Current definition:** `--color-surface-elevated: var(--bg)` in `src/index.css` (`@theme inline`).  
**Rule:** Choose each surface token by the element's relationship with its parent surface and interaction state — not by the historical name of the CSS utility.

---

## Summary by Target Token

| Category | Count | Parent Surface | Target Token | Migration Note |
| :--- | :---: | :--- | :--- | :--- |
| Button / row hover state | **25** | `--surface` (modal/card/table) | `hover:bg-surface-muted` (or `/50`, `/30`) | Hover is an interaction state; `--surface-muted` gives crisp, theme-safe feedback over `--surface`. |
| Recessed input / select / textarea well | **13** | `--surface` (modal/card) | `bg-bg` | Inset editable well over white/dark-surface card; pair with `border-border-control` in Batch B/C. |
| Subtle table header / sticky column / summary well | **9** | `--surface` | `bg-surface-muted` | Quiet ledger band separating header/summary rows without extra heavy borders. |
| Active tab / toggle / chip / badge pill | **11** | `--surface` / `--surface-muted` | `bg-surface-muted` (or `bg-surface` if inside a muted rail) | Verify selected, unselected, disabled, and hover states in all 6 portal/theme pairs. |
| Secondary outlined/filled action button | **6** | `--surface` | `bg-surface-muted hover:bg-hairline` (or `bg-bg`) | Verify WCAG ≥ 4.5:1 text contrast on both light and dark modes. |
| **Total** | **64** | | | **Sum verified (`25+13+9+11+6 = 64`)** |

---

## File-by-File Classification (All 7 Files, 64 Callers)

> **Dirty-file preservation note:** 5 of the 7 files (`attendance.tsx`, `AddPropertyModal.tsx`, `QuickLayoutModal.tsx`, `CreateStaffModal.tsx`, `MarkAttendanceModal.tsx`) had pre-existing uncommitted changes before Batch A. Caller edits are deferred to **Batch D (`DC-08`)** once those dirty files are committed or cleared.

### 1. `src/components/owner/AddPropertyModal.tsx` (9 hits — pre-existing dirty)
| Line | Context | Target Token |
| :--- | :--- | :--- |
| 313, 324, 343, 354, 370, 378 | Stepper +/- icon button hover (`hover:bg-surface-elevated`) inside `--surface` modal | `hover:bg-surface-muted` |
| 448 | Room-count compact input well inside modal | `bg-bg` |
| 453 | Room-label chip/button inside modal | `bg-surface-muted` |
| 551 | Secondary Cancel/Back button hover inside modal | `hover:bg-surface-muted` |

### 2. `src/components/owner/QuickLayoutModal.tsx` (9 hits — pre-existing dirty)
| Line | Context | Target Token |
| :--- | :--- | :--- |
| 217, 228, 246, 257, 272, 280 | Stepper +/- icon button hover inside `--surface` modal | `hover:bg-surface-muted` |
| 354 | Room-count compact input well inside modal | `bg-bg` |
| 359 | Room-label chip/button inside modal | `bg-surface-muted` |
| 377 | Secondary Cancel button hover inside modal | `hover:bg-surface-muted` |

### 3. `src/components/owner/CreateStaffModal.tsx` (8 hits — pre-existing dirty)
| Line | Context | Target Token |
| :--- | :--- | :--- |
| 129, 141, 160, 176, 194, 207, 228 | Form `<input>` / `<select>` wells inside `--surface` modal (7×) | `bg-bg` *(also swap `border-border` → `border-border-control` in Batch C)* |
| 245 | Cancel button hover inside `--surface` modal | `hover:bg-surface-muted` |

### 4. `src/components/owner/LeavePolicyModal.tsx` (7 hits)
| Line | Context | Target Token |
| :--- | :--- | :--- |
| 113, 127, 144 | Form `<input>` wells inside `--surface` modal (3×) | `bg-bg` *(pair with `border-border-control`)* |
| 149 | Add holiday button (`bg-surface-elevated hover:bg-surface`) | `bg-surface-muted hover:bg-hairline` |
| 157 | Empty-holidays placeholder well (`bg-surface-elevated/50`) | `bg-surface-muted/60` |
| 161 | Holidays scrollable list well (`bg-surface-elevated/30`) | `bg-bg` |
| 185 | Cancel button hover inside `--surface` modal | `hover:bg-surface-muted` |

### 5. `src/components/owner/MarkAttendanceModal.tsx` (6 hits — pre-existing dirty)
| Line | Context | Target Token |
| :--- | :--- | :--- |
| 21 | Holiday status badge pill | `bg-surface-muted` |
| 151 | Date `<input>` well inside `--surface` modal | `bg-bg` |
| 166 | Quick-mark-all button (`bg-surface-elevated`) | `bg-surface-muted` |
| 184 | Staff row container well (`bg-surface-elevated/40`) | `bg-surface-muted/50` |
| 201 | Unselected status toggle hover | `hover:bg-surface-muted` |
| 228 | Cancel button hover inside `--surface` modal | `hover:bg-surface-muted` |

### 6. `src/components/owner/PayrollPreviewModal.tsx` (5 hits)
| Line | Context | Target Token |
| :--- | :--- | :--- |
| 91 | Period/filter badge pill | `bg-surface-muted` |
| 103 | 3-column summary metric well (`bg-surface-elevated/40`) | `bg-surface-muted/60` |
| 127 | Table `<thead>` band | `bg-surface-muted` |
| 140 | Table `<tr>` hover (`hover:bg-surface-elevated/20`) | `hover:bg-surface-muted/50` |
| 195 | Close button hover inside `--surface` modal | `hover:bg-surface-muted` |

### 7. `src/routes/owner/attendance.tsx` (20 hits — pre-existing dirty)
| Line | Context | Target Token |
| :--- | :--- | :--- |
| 154 | Search input wrapper well | `bg-bg` |
| 167, 175 | Secondary toolbar action buttons (`bg-surface-elevated hover:bg-surface`) | `bg-surface-muted hover:bg-hairline` |
| 261, 271, 281 | Active tab pill inside tab rail | `bg-surface` *(or `bg-surface-muted` depending on rail bg — verify in Phase 5C)* |
| 262, 272, 282 | Inactive tab hover (`hover:bg-surface-elevated/50`) | `hover:bg-surface-muted/70` |
| 316, 437, 439, 543 | Table `<thead>` and sticky left column `<th>` | `bg-surface-muted` |
| 330, 458, 558 | Table `<tr>` hover (`hover:bg-surface-elevated/20`) | `hover:bg-surface-muted/50` |
| 371 | Inactive status pill | `bg-surface-muted` |
| 386, 418 | Row action button / icon button hover | `hover:bg-surface-muted` |
| 482 | Holiday cell background inside attendance grid | `bg-surface-muted` |

---

## Next Stage (Batch D — `DC-08`)
1. Migrate all 64 callers contextually once pre-existing dirty files are committed/resolved.
2. Verify light & dark rendering on `AddPropertyModal`, `QuickLayoutModal`, `CreateStaffModal`, `LeavePolicyModal`, `MarkAttendanceModal`, `PayrollPreviewModal`, and `owner/attendance.tsx`.
3. Remove `--color-surface-elevated` from `@theme inline` and add a check-palette ratchet blocking new references.

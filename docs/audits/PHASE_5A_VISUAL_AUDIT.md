# Phase 5A — Live Visual Design Audit Report

**Target:** `C:\Users\divak\Downloads\pg-react`  
**Dev Server:** `http://127.0.0.1:5173/` (HTTP `200`)  
**Browser Engine:** Isolated headless Chrome `159.0.8154.113` via CDP (`http://127.0.0.1:9222`, `--user-data-dir=%TEMP%\pg-react-visual-audit`)  
**Mode:** Read-only visual & DOM inspection (**zero source/CSS/token/component modifications**).  
**Note on MCP connector:** Built-in `chrome_devtools` MCP server only checks the default profile's `DevToolsActivePort` (`ENOENT`). Live captures were taken directly via CDP against the isolated Chrome 159 instance.

---

## Screenshot & Metrics Artifact Location
All 16 PNG captures + `metrics.json`:
`C:\Users\divak\.gemini\antigravity\brain\0a428de7-cf00-4852-bdf8-3bb31c2d4568\phase5a_screenshots\`

---

## Live Verification Matrix (Public Routes — 16 Captures)

| Route | Viewport | Theme | Overflow | `<h1>` | Targets `<24px` | Console Errors | Status |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `/landing` | 1280×800 | light | `0px` | `0`* | `0` | `0` | First-load race (`*`) |
| `/landing` | 1280×800 | dark | `0px` | `1` | **`16`** | `0` | `[VERIFIED]` |
| `/landing` | 390×844 | light | **`58px`** | `1` | **`10`** | `0` | `[VERIFIED]` **DEFECT** |
| `/landing` | 390×844 | dark | **`58px`** | `1` | **`10`** | `0` | `[VERIFIED]` **DEFECT** |
| `/login` | 1280×800 | light | `0px` | `1` | **`3`** | `0` | `[VERIFIED]` |
| `/login` | 1280×800 | dark | `0px` | `1` | **`3`** | `0` | `[VERIFIED]` **DEFECT** |
| `/login` | 390×844 | light | `0px` | `1` | **`3`** | `0` | `[VERIFIED]` |
| `/login` | 390×844 | dark | `0px` | `1` | **`3`** | `0` | `[VERIFIED]` |
| `/invite` | 1280×800 | light | `0px` | `1` (404) | `0` | `0` | Route renders 404 |
| `/invite` | 1280×800 | dark | `0px` | `1` (404) | `0` | `0` | Route renders 404 |
| `/invite` | 390×844 | light | `0px` | `1` (404) | `0` | `0` | Route renders 404 |
| `/invite` | 390×844 | dark | `0px` | `1` (404) | `0` | `0` | Route renders 404 |
| `/privacy` | 1280×800 | light | `0px` | `1` | **`7`** | `0` | `[VERIFIED]` |
| `/privacy` | 1280×800 | dark | `0px` | `1` | **`7`** | `0` | `[VERIFIED]` |
| `/privacy` | 390×844 | light | `0px` | `1` | **`7`** | `0` | `[VERIFIED]` |
| `/privacy` | 390×844 | dark | `0px` | `1` | **`7`** | `0` | `[VERIFIED]` |

`*` First cold navigation to `/landing` captured before lazy route chunk finished hydrating; subsequent captures rendered `h1Count=1` (`"Live dignified. Settle transparently."`).

---

## Live-Verified Findings (Public Surface)

### V-01 (P1): `/landing` Mobile Horizontal Overflow (`58px` at 390×844) `[VERIFIED]`
- **Evidence:** Both `landing_mobile_light.png` and `landing_mobile_dark.png` report `scrollWidth=448`, `clientWidth=390` (`overflow=58px`).
- **Root cause:** Below-the-fold element exceeding 390px width (needs targeted DOM overflow audit in Phase 5B).

### V-02 (P1): `/login` Dark-Mode "Firebase Spark Testing Tip" Banner Contrast `[VERIFIED]`
- **Evidence:** Visual inspection of `login_desktop_dark.png` shows the dev tip banner rendered on a washed-out light/grayish surface with low-contrast muted text and teal links in dark mode.
- **Root cause:** Inspect the banner's background/transition classes in `src/routes/login.tsx` (note: dev-only tip card; verify whether mid-transition or incorrect dark-mode tint).

### V-03 (P2): Sub-24px Interactive Target Heights (WCAG 2.5.8) `[VERIFIED]`
- `/landing`: **16** targets on desktop, **10** on mobile (`PG Cashflow` 22px, nav links 18px/16px, CTA links 18px).
- `/privacy`: **7** targets (`PG Cashflow` 22px, `Back to Overview` 16px, footer policy links 16px).
- `/login`: **3** targets (`PG Cashflow` 16px, `Show test numbers` 16px, `Can't access your phone number?` 16px).

### V-04 (Info): `/invite` Renders 404 Page `[VERIFIED]`
- Navigating directly to `/invite` renders `"This page isn't on the ledger"`. Verify canonical invite entry route (`/` or `/join`).

---

### V-03 (P2) — Remaining 4 Target-Size Candidates Assessment (Post-Phase 5B)
| File | Element | Measured | WCAG 2.5.8 Assessment |
| :--- | :--- | :---: | :--- |
| `src/routes/landing.tsx:320` (×3 role cards) | Standalone `Link` CTAs (`Join with Room Code`, `Owner Sign In`, `Owner Sign In`) | `141×18px` / `101×18px` | **Not inline prose** — separated by generous card padding (`spacing` exception likely passes, recommend `min-h-[24px]` in next batch for unambiguous compliance) |
| `src/routes/login.tsx:356` | Standalone `button` (`Can't access your phone number?`) | `183×16px` | **Not inline prose** — separated vertically from Google button (`spacing` exception likely passes, recommend `inline-flex items-center min-h-[24px]` in next batch) |

---

## Phase 5C Status — Authenticated Visual Audit (`[AWAITING TEST SESSION]`)
Public routes are verified. Authenticated surfaces (**Owner**, **9 Finance screens**, **Tenant**, **Manager**) require manual test-account sign-in inside the isolated Chrome profile (`%TEMP%\pg-react-visual-audit`) before live screenshot capture can proceed. No auth bypass or production credentials used.

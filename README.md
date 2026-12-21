# PG Cashflow — Frontend (`pg-react`)

React + TypeScript + Vite Progressive Web App (PWA) for **PG Cashflow**, supporting tenant, owner, and warden/manager workflows with multi-language localization (`en-IN`, Telugu, Tamil, Kannada), Cashfree checkout integration, and Firebase authentication.

## Prerequisites

- **Node.js** (LTS recommended) and **npm**
- Running **`pg-go`** backend API (proxied from `/api` to `http://localhost:8080` in development)

## Quick Start

```bash
npm install
cp .env.example .env.local
# Populate Firebase and Cashfree environment variables in .env.local
npm run dev
```

## Environment Variables

Copy [`.env.example`](.env.example) to `.env.local` (never commit `.env.local`). Key variables:

| Variable | Description |
| --- | --- |
| `VITE_API_BASE_URL` | Backend API base path (default `/api`, proxied to `http://localhost:8080` by Vite) |
| `VITE_FIREBASE_API_KEY` | Firebase Web App API key |
| `VITE_FIREBASE_AUTH_DOMAIN` | Firebase Auth domain (`localhost` and `127.0.0.1` must be authorized) |
| `VITE_FIREBASE_PROJECT_ID` | Firebase project ID |
| `VITE_FIREBASE_APP_ID` | Firebase Web App ID |
| `VITE_FIREBASE_APPCHECK_KEY` | Firebase App Check reCAPTCHA Enterprise site key |
| `VITE_CASHFREE_ENV` | Must match `pg-go` `CASHFREE_ENV` (`sandbox` \| `production`) |
| `R2_*` | Cloudflare R2 storage settings (where applicable) |

## Scripts

All scripts are defined in [`package.json`](package.json):

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start Vite dev server with HMR |
| `npm run build` | Run company check, `tsc -b`, `vite build`, landing prerender, and prerender smoke check |
| `npm run preview` | Preview the production build locally |
| `npm run lint` | Run `oxlint`, palette, typography, i18n, and policy parity checks |
| `npm run lint:palette` | Verify design-system palette compliance |
| `npm run lint:type` | Verify typography rules |
| `npm run lint:i18n` | Verify localization catalogs against baseline |
| `npm run lint:policy` | Verify policy parity with backend |
| `npm test` | Run `check-company.test.mjs`, `tsc -b`, and `vitest run` |
| `npm run test:prerender` | Run landing prerender smoke check |
| `npm run check:error-codes` | Verify error-code mappings |

## Project Structure

```text
pg-react/
├── public/               # Static assets including self-hosted WOFF2 fonts
├── scripts/              # Build, prerender, lint, and parity verification scripts
├── src/                  # Application routes, components, auth, API, i18n, and tests
└── docs/
    ├── architecture/     # Frontend handoff and architectural notes
    ├── audits/           # Synchronized portable copy of shared audit docs
    ├── implementation/   # Implementation notes
    ├── adr/              # Frontend ADRs
    └── *.md              # Design system, craft, brand voice, UX validation
```

## Documentation

- [Frontend Handoff](docs/architecture/frontend-handoff.md) — workflows, routes, and API integration
- [Implementation Notes (Auth, KYC, i18n, Theme)](docs/implementation/auth-kyc-i18n-theme.md)
- [Shared Audit (Auth, KYC, i18n, Theme)](docs/audits/AUDIT_AUTH_KYC_I18N_THEME.md) — synchronized portable copy (authoritative source: `pg-go/docs/audits/AUDIT_AUTH_KYC_I18N_THEME.md`)
- [Design System](docs/DESIGN_SYSTEM.md) · [Craft](docs/CRAFT.md) · [UX Validation](docs/UX_VALIDATION.md) · [Brand Voice](docs/BRAND_VOICE.md)

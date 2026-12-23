# FactoryMind

A web app for factory teams: analyse production (OEE) and downtime data, simulate changes to a production line, track maintenance and keep machine manuals in one place. Each company gets its own workspace with admin, editor and operator roles.

**Live:** https://factorymind-2xcw.onrender.com/

## Contents

- [Overview](#overview)
- [Repository structure](#repository-structure)
- [Requirements](#requirements)
- [Installation](#installation)
- [Running locally](#running-locally)
- [Testing](#testing)
- [Deployment](#deployment)
- [Database](#database)
- [Data](#data)
- [Limitations](#limitations)
- [Troubleshooting](#troubleshooting)
- [License](#license)

## Overview

| Part | Technology |
|---|---|
| Interface | React 19, TypeScript, Tailwind CSS 4, Recharts, Vite |
| Accounts and data | Supabase (Postgres with row-level security, Auth, Edge Functions) |
| Hosting | Render static site, served from `site/` |
| Tests | Vitest (unit), Playwright (browser), PGlite (database rules, offline) |

## Repository structure

```text
FactoryMind/
├── source-code/          # The app: edit code here
│   ├── src/              # React components, pages, i18n
│   ├── public/           # Static files and demo data shipped with the app
│   ├── supabase/         # Migrations, admin SQL, setup SQL, Edge Functions
│   ├── scripts/          # Data generators and database/security checks
│   └── tests/            # Unit, e2e and auth tests
├── site/                 # Built app that Render publishes (do not edit by hand)
├── render.yaml           # Render configuration (publishes ./site)
├── tools/
│   └── serve-site.cjs    # Serve site/ locally without installing anything
├── data/
│   ├── original-zenodo/  # Original measured OEE and downtime dataset
│   ├── synthetic-demos/  # Synthetic demo factories (Lumos LED, VerdePack)
│   ├── starter-kit/      # Empty CSV templates and examples for new users
│   └── data-audit/       # Data-quality audit script and phase 1 reports
├── docs/
│   ├── machine-manuals/  # Links to the manufacturer brochures (the PDFs are not published)
│   └── presentation/     # Project presentation and brochure (PDF)
└── reports/              # Earlier test runs: results/ (JSON), browser-artifacts/, html-report/
```

## Requirements

- Node.js 22.12+, 24 or 26+ (required by Vite 8 and Vitest 5)
- pnpm (the version is pinned in `source-code/package.json`; `npx pnpm@<version>` works without installing it)
- A Supabase project, only to sign in and save data (without one the app runs in demo mode)

## Installation

```bash
cd source-code
pnpm install
```

Create `source-code/.env.local` with your project's public settings:

```text
VITE_SUPABASE_URL=https://<project>.supabase.co
VITE_SUPABASE_ANON_KEY=<publishable key>
```

Never put a service-role or secret key in this file: everything in it ends up in the public bundle.

## Running locally

| Goal | Command (in `source-code/`) |
|---|---|
| Develop with live reload | `pnpm dev` |
| Review locally with sample people and no real data (`http://localhost:5190/review`) | `node scripts/local-review.mjs` |
| Build for production | `pnpm build` (output in `dist/`) |
| Rebuild the interactive brochure | `pnpm build:brochure` (phone page in `public/`, A4 sheet and folding paper factory in `docs/presentation/`) |
| Serve the published build | `node tools/serve-site.cjs` from the repository root, then open http://127.0.0.1:5173/ |

## Testing

| Check | Command (in `source-code/`) | Needs network |
|---|---|---|
| Unit tests | `pnpm test` | No |
| Database rules on a local Postgres (PGlite) | `pnpm test:database` | No |
| Browser tests | `pnpm test:e2e` (first time: `pnpm exec playwright install chromium`) | No |
| Signed-in browser tests (mocked Supabase; needs the app served on port 5173) | `pnpm test:auth` | Only `login.spec.ts`, which tries one invalid sign-in on the live project |
| A build is safe to publish | `pnpm check:site dist` | No |

Known state (23 December 2026):

- `test:e2e` has 16 tests. A few of them, mostly in `core.spec.ts`, fail now and then because a page heading does not appear after navigation; the cause is not known yet.
- `test:auth` passes all 88 tests. The LED drag-ordering test in `layout.spec.ts` fails now and then; run it again.
- After changing a machine model in `source-code/src/machines3d/`, run `node scripts/render-machines.mjs` to redraw its pictures.

## Deployment

Render publishes the `site/` folder as it is (`render.yaml`, build command `true`). To release a new version:

1. `pnpm build` in `source-code/` with `.env.local` filled in.
2. `pnpm check:site dist`: it refuses a build without the Supabase connection, with a secret key, or whose `privacy.html` and `terms.html` do not name the operator. While they do not, they wait in `source-code/legal/` and the app does not mention them; `src/domain/terms.ts` says how to turn them on.
3. Replace the contents of `site/` with `dist/`, commit and push to `main`.

When you change `terms.html`, change its date and `TERMS_VERSION` in `src/domain/terms.ts` together: each new profile stores the version it accepted.

In Supabase Auth, the live address must be the Site URL and an allowed redirect.

## Database

`source-code/supabase/migrations/` holds the schema in order. It is not an export of the live database, and most migrations are already applied there: never run them all blindly against the live project. Scripts in `supabase/admin/` and `supabase/setup/` are one-off operations to run by hand in the Supabase SQL editor.

## Data

- `data/original-zenodo/` is a published, measured dataset (see its `README.md` and `zenodo-record.json` for source and license).
- `data/synthetic-demos/` and `data/starter-kit/` are generated for demonstration; files are marked `SYNTHETIC`.

## Limitations

- The reports in `reports/` show earlier runs; they are not the latest test results.
- No load or concurrency testing has been done, and the simulations are not calibrated against a real plant.

## Troubleshooting

- **Nobody can sign in after a release:** the build was made without `.env.local`. Run `pnpm check:site site` to confirm, then rebuild.
- **`Port 5173 is in use`:** run `FACTORYMIND_PORT=5188 node tools/serve-site.cjs`.
- **Playwright cannot find a browser:** `pnpm exec playwright install chromium`.

## License

No license file is included yet, so the code is publicly visible but not licensed for reuse. Manufacturer brochures belong to their manufacturers and are not in this repository; `docs/machine-manuals/sources/` links to them.

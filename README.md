# Luna Space

Luna Space is a shared workspace for opportunities, projects, deadlines, notes, chat and a
knowledge vault.

**Current mode:** Local UI development with a sample workspace. Sign-in and hosted backend services are bypassed; changes stay in this browser.

## Specifications

| #   | Document                      | Source                                             |
| --- | ----------------------------- | -------------------------------------------------- |
| 01  | Product Requirements          | [docs/specs/01_prd.md](docs/specs/01_prd.md)       |
| 02  | Application Flow & Navigation | [docs/specs/02_flow.md](docs/specs/02_flow.md)     |
| 03  | Implementation Plan           | [docs/specs/03_impl.md](docs/specs/03_impl.md)     |
| 04  | Technical Requirements        | [docs/specs/04_trd.md](docs/specs/04_trd.md)       |
| 05  | UI/UX Specification           | [docs/specs/05_uiux.md](docs/specs/05_uiux.md)     |
| 06  | Backend Schema                | [docs/specs/06_schema.md](docs/specs/06_schema.md) |

PDF versions: `cd tools/docs-pdf && npm install && npm run build` (output in `planning/`).
Decisions that change the specs are recorded in [docs/adr](docs/adr).

## Getting started locally

Prerequisite: Node.js ≥ 22. The app runs in local mode by default: no environment file, account,
Supabase project, or Docker setup is needed. It opens with a sample workspace and saves edits in
this browser's local storage.

```bash
npm install
npm run dev                   # http://localhost:5173
```

To start over, clear this site's local storage in the browser. Local-only actions such as push
delivery, URL extraction, and calendar feed links need hosted services and are unavailable here;
manual entry and the rest of the workspace continue to work.

The Supabase schema, migrations, and database scripts remain in the repository as reference for
future backend work; they are not part of the local startup path.

Database development commands (not needed for UI work):

```bash
npm run db:start              # starts Postgres, Auth, Studio; prints the local URL and anon key
npm run db:test               # pgTAP tests
```

## Scripts

| Script                                      | What it does                                        |
| ------------------------------------------- | --------------------------------------------------- |
| `npm run dev`                               | Vite dev server                                     |
| `npm run build`                             | Type-check and production build to `dist/`          |
| `npm run lint` / `npm run format`           | ESLint / Prettier                                   |
| `npm run typecheck`                         | TypeScript project build (no emit)                  |
| `npm test`                                  | Vitest unit and component tests                     |
| `npm run e2e`                               | Playwright smoke tests (desktop + Android profiles) |
| `npm run check:bundle-secrets`              | Fails if `dist/` contains server secrets            |
| `npm run db:start` / `db:test` / `db:types` | Local Supabase, pgTAP tests, generated types        |

## Project structure

```text
src/app/            router, app shell
src/features/       one folder per module (auth, dashboard, opportunities, …)
src/components/     ui/ primitives and patterns/ shared across features
src/lib/            env, Supabase client, utilities
src/styles/         Tailwind entry and design tokens
supabase/           config, migrations, pgTAP tests, seed (local only)
tests/e2e/          Playwright specs
docs/specs/         the six specifications (Markdown)
tools/docs-pdf/     PDF builder for the specifications
```

## Backend reference

The project specifications, schema, migrations, CI, and hosting files describe the earlier hosted
architecture. They are kept for reference but are not needed to run the current local prototype.

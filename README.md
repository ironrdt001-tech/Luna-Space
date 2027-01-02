# Luna Space

A private multi-workspace hub where student teams and friend groups track hackathons, opportunities, projects, deadlines, notes, chat, and shared resources—all in one place.

![React 19](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)
![TypeScript 6](https://img.shields.io/badge/TypeScript-6-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Vite 8](https://img.shields.io/badge/Vite-8-646CFF?style=flat-square&logo=vite&logoColor=white)
![Tailwind CSS 4](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)
![Supabase RLS](https://img.shields.io/badge/Supabase-Postgres_RLS-3ECF8E?style=flat-square&logo=supabase&logoColor=white)
![Tests](https://img.shields.io/badge/Tests-Vitest_%7C_Playwright_%7C_pgTAP-2EA043?style=flat-square)

---

## Visual Preview

![Luna Space hero landing page](assets/screenshots/hero-landing.png)

|                              How It Works                               |                          Features Overview                           |
| :---------------------------------------------------------------------: | :------------------------------------------------------------------: |
| ![Luna Space How It Works section](assets/screenshots/how-it-works.png) | ![Luna Space Features section](assets/screenshots/hero-features.png) |

_Previews captured from the updated **Luna Space** landing experience (`feat/makeover` makeover)._

---

## What is this? (Explain it like I'm 12)

When you and your friends build something together—a hackathon, a research application, or a weekend project—everything usually ends up scattered across five apps: links in a group chat, deadlines in someone's head, tasks in a doc, and notes lost somewhere else.

Luna Space puts all of that inside one calm, shared room. You can even belong to several separate friend groups at the same time, and each group's projects, chats, and deadlines stay completely separate so nothing leaks or gets mixed up.

---

## How it works (Step-by-step)

```mermaid
flowchart LR
    A["Open or Switch Workspace"] --> B["Track Opportunities & Deadlines"]
    B --> C["Spin Up Project Rooms & Tasks"]
    C --> D["Coordinate in Calendar, Notes, Chat & Vault"]
    D --> E["Data Isolated by Workspace (Local Storage / Postgres RLS)"]
```

1. **Pick a workspace** — Switch between separate groups from the sidebar; each workspace keeps its own members, projects, and activity.
2. **Track opportunities** — Collect hackathons, fellowships, and competitions in one shared pipeline (`Interested` → `Applied` → `Submitted` → `Won`) and celebrate wins on the Trophy Wall.
3. **Run project rooms** — Turn any opportunity or idea into a project with progress rings, phase steppers, tasks, checklists, and optional guest-only access.
4. **Stay in sync** — Use the shared calendar, notes, chat, team finder, global search (`Ctrl K`), and knowledge vault without jumping between apps.
5. **Keep boundaries strict** — In local prototype mode, changes stay inside your browser's `localStorage`; in the Supabase backend reference, PostgreSQL Row Level Security isolates every table by `workspace_id`.

---

## The Nerdy Details (For Developers)

### Verified Tech Stack

- **Frontend:** React 19.3, TypeScript 6 (`strict` + `noUncheckedIndexedAccess`), Vite 8, Tailwind CSS 4 (CSS custom-property design tokens in `src/styles/tokens.css`), React Router 8, TanStack Query 5
- **UI & Forms:** Radix UI (`@radix-ui/react-dialog`, `@radix-ui/react-dropdown-menu`), `@dnd-kit` (sortable boards), React Hook Form + Zod 4, `lucide-react`, `@fontsource-variable/inter` & `jetbrains-mono`
- **Backend Reference & Database:** `@supabase/supabase-js` 2, Supabase CLI 3 (Postgres 17), 25 SQL migrations in `supabase/migrations/`
- **Testing & Guardrails:** Vitest 5 + Testing Library (24 test files in `src/`), Playwright + `@axe-core/playwright` (17 E2E specs in `tests/e2e/`), pgTAP (20 SQL test suites in `supabase/tests/database/`), plus `scripts/check-bundle-secrets.mjs` and `scripts/check-bundle-size.mjs`

### Architecture & Engineering Decisions

- **14 isolated feature modules (`src/features/`):** `auth`, `calendar`, `chat`, `dashboard`, `data`, `mission`, `notes`, `notifications`, `opportunities`, `profile`, `projects`, `search`, `vault`, and `workspace`. Cross-feature imports go strictly through each module's `index.ts` (enforced by ESLint), and `src/app/App.tsx` lazy-loads routes with `React.lazy` (ADR 0022).
- **Multi-workspace PostgreSQL RLS (`supabase/migrations/`):** Every content table scopes access with `workspace_id = (select private.current_workspace_id())` driven by the `x-workspace-id` header (ADR 0018). Default grants are revoked and applied explicitly (`20261118000012_explicit_grants.sql`), content uses soft deletes (`deleted_at`) with no hard `DELETE` policies, and `supabase/tests/database/0000_rls_coverage.test.sql` fails CI if any `public` table lacks RLS.
- **Spec-first repository:** 6 Markdown specifications in `docs/specs/` (PRD, Flow, Implementation, TRD, UI/UX, Schema) and 22 Architecture Decision Records in `docs/adr/` document design trade-offs alongside the code.
- **Accessibility & bundle checks:** `tests/e2e/a11y.spec.ts` runs `@axe-core/playwright` across views, Playwright covers desktop + Android profiles, and `npm run check:bundle-secrets` scans `dist/` to ensure no server secrets reach the browser.

### Honest Limitations

- **Local browser prototype mode by default:** The app currently boots straight into a built-in sample workspace persisted in `localStorage` so anyone can explore the UI without Supabase credentials, Docker, or a `.env` file.
- **Hosted-only features need the backend wired up:** Push delivery, URL metadata extraction, and live calendar sync feeds require hosted Supabase services. The full schema, migrations, and pgTAP tests remain in `supabase/` as the backend reference.

---

## Run it yourself

Prerequisite: **Node.js ≥ 22**. No `.env` file or API keys are needed to run the app locally (`.env.example` confirms local browser mode needs zero variables).

```bash
# 1. Install dependencies
npm install

# 2. Start the dev server (http://localhost:5173)
npm run dev
```

### Verification & Build Commands

```bash
npm run lint && npm run typecheck && npm test
npm run build && npm run check:bundle-secrets
npm run e2e
```

### Optional: Local Supabase Reference (Requires Docker Desktop)

```bash
npm run db:start              # Starts local Postgres, Auth, and Studio
npm run db:test               # Runs the 20 pgTAP database test suites
```

---

## What I learned / What's next

Writing the specs, ADRs, and pgTAP RLS coverage tests alongside the UI taught me how clean boundaries save tons of debugging time—especially when one user can belong to multiple workspaces. Next, I want to finish wiring the hosted Supabase backend, web push notifications, and URL extraction onto this audited UI.

# Luna Space — Product & Engineering Handoff PRD

> Compact, single-source-of-truth brief for AI assistants and collaborators continuing work on **Luna Space** (current branch: `feat/makeover`).

---

## 1. Product Overview

**Luna Space** is a private, installable PWA workspace for small teams of friends/collaborators (multi-workspace, configurable member limit up to 50) to coordinate **hackathons, opportunities, projects, calendars, chat/meetings, and knowledge** in one place—targeting **₹0 running cost** on free tiers (Supabase Free + static host + browser Web Push, with a local-dev fallback in `src/lib/local-backend.ts`).

## 2. Tech Stack

- **Frontend**: React 19, TypeScript 6 (`strict`, `noUncheckedIndexedAccess`), Vite 8, Tailwind CSS 4 (`src/styles/tokens.css`, `src/styles/index.css`), React Router 8, TanStack Query, Zod, React Hook Form, `motion/react` (Framer Motion), Lucide icons.
- **Backend / Data**: Supabase (Postgres 17, RLS, Edge Functions, Realtime, Storage) + `local-backend.ts` for offline/local-dev mode.
- **Testing & Quality**: Vitest 5 + Testing Library (`npm test`), Playwright (`npm run e2e`), pgTAP (`npm run db:test`), ESLint, Prettier, `scripts/check-bundle-secrets.mjs`.

---

## 3. Core Modules & Routes

| Module              | Routes                                        | What It Does                                                                                                                                                                                                                                  |
| ------------------- | --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Dashboard**       | `/`                                           | `Shared` / `Me` toggle, time-aware greeting, Quick Actions, Active Projects, 7-day Agenda, Your Team, Hackathon Radar, Mission Countdown bar.                                                                                                 |
| **Opportunities**   | `/opportunities`, `/teams`, `/trophies`       | Track hackathons, fellowships & internships; URL auto-extraction + review (`ReviewExtractionPage`); Gallery / Timeline / Pipeline views; Team Finder (`/teams`); Trophy Wall (`/trophies`).                                                   |
| **Projects**        | `/projects`, `/projects/:id`, `/tasks`        | Project Rooms (tasks, checklists, notes, files, decisions, people), room-scoped guest access (`/join`, `/guest/*`), My Tasks (`/tasks`), Studio Meeting widget.                                                                               |
| **Calendar**        | `/calendar`                                   | Shared & personal events, recurring schedules, `.ics` sync, automatic opportunity/task deadlines.                                                                                                                                             |
| **Chat & Meet**     | `/chat`, `/chat?view=meet`                    | Real-time `#General` channel, Studio Meeting Room (Google Meet stage + custom link + live teammate presence), Saved Messages, Pinned & Direct Messages, polls, replies, reactions, attachments.                                               |
| **Vault & Search**  | `/vault`, `/notes`, `/search`                 | Bookmarks, files, code snippets, shared Markdown notepad, workspace-wide search.                                                                                                                                                              |
| **Settings & More** | `/more`, `/more/notifications`, `/settings/*` | Profile (`@username`, avatar cropper, auto-timezone, availability), Notifications (Quiet hours, deadline reminders, Web Push), Workspace settings & invites, Data export & Recycle Bin, Dark/Light + 4 accent themes (Gold, Pink, Red, Blue). |

---

## 4. What We Built & Polished (Recent `feat/makeover` Work)

- **Design System & Shell (`AppShell.tsx`, `tokens.css`, `index.css`)**:
  - Atmospheric WebGL/shader covers (`AtmosphericCover.tsx`), glassmorphic top navbar, floating mobile bottom nav with `--nav-h` scroll clearance, and `overflow-x-clip` mobile layout fixes (`HomePage.tsx`, `WorkspaceSettingsPage.tsx`).
- **Chat & Studio Meet Overhaul (`ChatPage.tsx`, `ChatMeetSegmentedToggle.tsx`, `StudioMeetView.tsx`, `MeetingCard.tsx`)**:
  - Pinned sidebar order: `Studio Meeting Room` → `#General` → `Saved Messages` → pinned DMs.
  - iOS-style `Chat / Meet` segmented toggle with smooth sliding thumb (`280ms cubic-bezier(0.22, 1, 0.36, 1)`).
  - iOS Messages-style thread: accent-colored own bubbles with `--color-on-primary` contrast, nested reply quotes, cut-in overlapping reaction pills, consecutive grouping & timestamps.
  - Studio Meet view: enlarged `Link:` / URL controls, grouped iOS inset-list Teammates card, and `MemberPresence.tsx` cut-in status dots (`8px` on `sm` sidebar DMs, `12–14px` on `md` rows).
- **Unified Controls & Cards**:
  - **`Switch.tsx`**: Standardized `56×34px` iOS-style toggle with `36×28px` elongated pill thumb across all forms/dialogs.
  - **Moon Phase Pills**: Frosted dark pill (`bg-black/40 backdrop-blur-md`) inside atmospheric covers on `/projects` (`ProjectVisuals.tsx`), `/opportunities` (`OpportunityStageTrack.tsx`), and `/more`.
  - **Dropdowns & Profile**: `CustomSelect.tsx` viewport auto-flip, unclipped card containers (`NotificationSettingsPage.tsx`), `ProfileSettingsPage.tsx` (`@username`, avatar crop modal, auto-timezone).

---

## 5. What We Are Building Next (Roadmap)

1. **Immediate Next**:
   - Commit and checkpoint `feat/makeover` after running full verification (`format:check`, `lint`, `typecheck`, `test`, `build`, `check:bundle-secrets`, `e2e`).
2. **Release 2 (`docs/specs/03_impl.md`)**:
   - **Academics & Calendar+**: Class timetables, exam tracking, smarter clash detection.
   - **Opportunity Intelligence & Productivity**: Deadline alerts, goals, habits, focus timer, skill tracking.
   - **Offline & PWA Sync**: Background sync queue for offline mutations.
3. **Release 3–4**:
   - Travel coordination (opt-in time-limited location), verified Portfolio & Contacts directory, Google Meet API auto-links, in-app calls/screen-sharing, optional AI assistants.

---

## 6. Non-Negotiable Engineering Rules

- **Specs & Architecture**: Follow `AGENTS.md` and `docs/specs/01_prd.md`–`06_schema.md`. Keep feature imports strictly through `src/features/<feature>/index.ts`.
- **Database & Security**: Migration → RLS (`workspace_id = (select private.current_workspace_id())`) → pgTAP tests → `npm run db:types` → hooks → UI → e2e. Soft delete via `deleted_at` only; explicit `revoke all` + `grant`; never leak secrets into `dist/` (`npm run check:bundle-secrets`).
- **Dates & Styling**: Date-only values stay SQL `date` / ISO `YYYY-MM-DD` strings in TS (never pass through `new Date()`). Use CSS design tokens (`bg-surface`, `text-muted`, `text-primary`), never raw hex colors for theme UI.
- **Verification Commands**:
  ```bash
  npm run format:check && npm run lint && npm run typecheck && npm test
  npm run build && npm run check:bundle-secrets
  npm run e2e
  ```

# Changes From Old Luna (`luna space 2`)

Standalone clean copy of the new **Luna Space** workspace, sourced from `feat/makeover` (`44e050f`) plus the uncommitted Dec 20, 2026 working tree in `luna-space-main`. Old reference dumps, backups, demos, and slop artifacts have been excluded so any coding agent can start cleanly.

**Baseline comparison:**

- **Old Luna:** `master` commit `ac8b458` (`chore: baseline handover before audit and makeover`) / `luna handover`
- **New Luna (`luna space 2`):** `feat/makeover` (`44e050f`) + Dec 20 working tree (with unreferenced demos/slop removed)

---

## Design System & Visual Language

- Restyled from the old multi-palette/glow/sticker UI to an Apple iOS-inspired light and dark design language using **Bricolage Grotesque** typography.
- Unified semantic design tokens in `src/styles/tokens.css` and `src/styles/index.css`.
- Standardized menu motion spec across dropdowns, selects, and popovers via `useMenuMotion` in `src/components/ui/staggered-variants.ts` (matching `AccountMenuDropdown` open/close timing and `prefers-reduced-motion`).
- Added/upgraded shared UI primitives:
  - Frosted-glass `CustomSelect` replacing native `<select>` elements across the app (with auto-flip direction to avoid clipping).
  - `SegmentedControl`, `TaskCheckbox`, `PageHeader`, tactile `SearchInput`, solar corona `Spinner`, and `src/lib/celebrate.ts`.

## Public Landing & Auth Experience

- Integrated the obsidian-and-gold editorial `src/app/LandingPage.tsx` (with `public/landing/` assets, WebGL2 hero fibres, scroll-drawn `01-02-03` step progression, FLIP-filtered campus hub, and reduced-motion fallbacks), served to signed-out visitors at `/` and `/welcome`.
- Redesigned `AuthLayout`, `SignInPage`, `SignUpPage`, `UpdatePasswordPage`, and added `PasswordField` with ambient `public/auth/` media.

## Navigation & Account Shell

- Balanced mobile bottom navigation bar dimensions, vertical spacing, and icon weight in `src/app/AppShell.tsx`.
- Redesigned `src/components/patterns/AccountMenuDropdown.tsx` with staggered spring animation, inline workspace switcher, theme switcher, and danger-styled logout.
- Streamlined the `MorePage` hero workspace card and added auto-detected timezone plus `ErrorBoundary` / defensive profile field guards in `src/features/profile/ProfileSettingsPage.tsx`.

## Core Feature Upgrades

- **Dashboard / Home:** Psychology-reordered layout promoting active projects and team strip; simplified hero (removed duplicate/clutter stats), `MyTasksHomeCard`, and `TeamWidgets`.
- **Opportunities & Hackathons:** Unified Opportunities and India Hackathons radar (`src/features/opportunities/hackathons/IndiaHackathonsView.tsx`), moon-phase stage tracks, atmospheric project/opportunity cards, Team Finder, and builder identity spotlight.
- **Chat & Meet:** Borderless Telegram-style chat layout, editable group titles with dynamic workspace suffix, real-time online/offline DM presence, tactile 32px circular send button, frequent contacts search filtering, and a minimalist Team Studio Meeting card (removed embedded meeting room from project rooms).
- **Calendar & Notes:** Added `src/features/calendar/CalendarCardsView.tsx`, 12-hour clock formatting for quiet hours and reminders, and fixed the Notes invalid-date crash and routing sanitization.
- **Notifications:** Added stacked notifications UI in `src/features/notifications/`.

## Old Slop Removed in `luna space 2`

Excluded during copy:

- `.git/` (replaced with a fresh standalone git repository; old worktree links and 40+ MB of reference video blobs dropped)
- `node_modules/` (cleanly reinstalled via `npm ci`)
- `dist/`
- `test-results/`
- `luna landing refference/` (39.90 MB backup/reference videos and pre-antislop snapshots)
- `fluid-aurora/` (standalone prototype folder)
- `pickup anti-gravity.pickup/` (old session handoff scratch notes)
- `.claude/`
- `SLOP-REPORT.md`

Removed unreferenced files inside `luna space 2`:

- `public/fluid-aurora.html`
- `public/fonts/review/`
- `src/components/ui/cloud-shader-demo.tsx`
- `src/components/ui/cloud-shader.tsx`
- `src/components/ui/demo.tsx`

## Quick Start for Any Coding Agent

```powershell
npm run dev                  # Start Vite dev server at http://localhost:5173
npm run lint                 # ESLint check
npm run typecheck            # TypeScript build check (tsc -b)
npm test                     # Vitest unit tests
npm run build                # Production build (dist/)
npm run check:bundle-secrets # Verify no secrets leaked into dist/
```

Note: `.env.local` is preserved locally for development and stays git-ignored (never committed).

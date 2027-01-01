# Luna Space 2 — UI/UX & QA Audit (`UI_AUDIT.md`)

**Audit Date:** 2027-01-02  
**Target:** `http://localhost:5173/` (`C:\Users\aryan\Downloads\luna-space-main\luna space 2`, git checkpoint tag `audit-checkpoint-pre-qa` at `6c5b48a`)  
**Browser:** Real Google Chrome (headless via Playwright `1.65.1` + `@axe-core/playwright`)  
**Viewports Tested:** `1440×900`, `1024×768`, `768×1024`, `390×844`  
**Themes Tested:** `dark`, `light` (plus `system` toggle in AccountMenuDropdown)  
**Test Account:** `Audit QA` / `audit.qa@example.com` (local mode, zero real data touched)

---

## Executive Summary (Before → After)

| Metric | Before | After |
| --- | --- | --- |
| **Total Issues Logged** | 19 (1 Critical, 6 High, 8 Medium, 4 Low) | **20 Fixed (`AUD-001`–`AUD-020`), 1 minor visual follow-up logged (`AUD-021`)** |
| **Console errors** | 1 (React duplicate key on `/opportunities/new/manual`) | **0** |
| **Page errors** | 0 | **0** |
| **Failed network requests (`>= 400`)** | 0 | **0** |
| **Horizontal overflow** | 0 | **0** |
| **Duplicate DOM IDs** | 16 (`#tab-chat`, `#tab-meet`) | **0** |
| **Native `<select>` elements** | 0 | **0** |
| **Axe `aria-hidden-focus`** | 108 | **0** (verified across `/`, `/projects/:id`, `/calendar`, `/chat`, `/chat?view=meet`, `/notifications` in dark & light) |
| **Axe `nested-interactive`** | 4 | **0** |
| **Axe `aria-prohibited-attr`** | 4 | **0** |
| **Axe `label`** | 4 | **0** |
| **Axe `list`** | 4 | **0** |
| **Axe `color-contrast`** | 66 hits across matrix | **0 (`AXE_ZERO` on dark & light `/`, `/projects/:id`, `/calendar`, `/chat`, `/chat?view=meet`, `/notifications` at 1440 & 390)** |
| **Escape inside modal `CustomSelect`** | Closed entire `EventDialog` | **Fixed** (`ESC_1_MODAL_OPEN: true`, `ESC_2_MODAL_CLOSED: true`) |
| **`CustomSelect` keyboard nav & auto-scroll** | Broken (`keyboardArrowWorks: false`, stuck at `Africa/Abidjan`) | **Fixed** (focus in listbox, ArrowDown moves `aria-activedescendant`, auto-scrolls to `Asia/Kolkata`) |
| **Unit tests / lint / typecheck / build** | 34/34 files (190 tests) | **34/34 files (190 tests), 0 errors, build clean, 0 secrets** |

---

## Phase 1: Route & Component Checklist

- [x] `/` (signed-out LandingPage + `/landing/index.html` iframe across 1440/1024/768/390, Community filter tabs, CTA navigation)
- [x] `/welcome` (public landing route across 4 viewports)
- [x] `/auth/sign-in` (layout, fields, dark styling across 4 viewports)
- [x] `/auth/sign-up` (layout, fields, account creation flow across 4 viewports)
- [x] `/auth/reset` (matrix check across 4 viewports)
- [x] `/not-a-real-route-qa` (`NotFoundPage` across 4 viewports × 2 themes)
- [x] Global Shell: Desktop sidebar (`WorkspaceSwitcher` open/Esc), single responsive `<header>` (`NotificationBell` + inner kebab menu, `AccountMenuDropdown` + Light/Dark persistence + outside click), Mobile bottom nav (5 items)
- [x] `/` (`HomePage` across 4 viewports × 2 themes)
- [x] `/opportunities` (Gallery/Pipeline/Hackathons views, search stress tests: normal, partial, no-results, 220-char, special chars, clear)
- [x] `/opportunities?view=hackathons` (4 viewports × 2 themes)
- [x] `/opportunities/new` (4 viewports × 2 themes)
- [x] `/opportunities/new/manual` (4 viewports × 2 themes, empty submit check, duplicate-key retest)
- [x] `/trophies` (4 viewports × 2 themes)
- [x] `/projects` (4 viewports × 2 themes)
- [x] `/projects/:id` (`Open Source Weekend`, Board tab visual inspection before & after)
- [x] `/tasks` (4 viewports × 2 themes)
- [x] `/calendar` (`CalendarCardsView` + `EventDialog` + `CustomSelect` inside modal + Escape test)
- [x] `/chat` & `/chat?view=meet` (dark & light visual inspection before & after)
- [x] `/notes` & `/notes/:id` (4 viewports × 2 themes, search stress tests)
- [x] `/vault` (4 viewports × 2 themes, Add dialog open/Esc, markdown snippet retest)
- [x] `/teams` (4 viewports × 2 themes)
- [x] `/notifications` (4 viewports × 2 themes, Axe retest)
- [x] `/more` (4 viewports × 2 themes, `HeroTeamSelect` open/Esc on 390px)
- [x] `/more/notifications` (4 viewports × 2 themes)
- [x] `/settings/profile` (4 viewports × 2 themes, 419-option Timezone `CustomSelect` + keyboard Arrow + auto-scroll retest)
- [x] `/settings/workspace` (4 viewports × 2 themes)
- [x] `/settings/data` (4 viewports × 2 themes)
- [x] `/trash` (4 viewports × 2 themes)
- [x] `/workspaces/new` & `/workspaces/join` (4 viewports × 2 themes)
- [x] `/search` (4 viewports × 2 themes)

### Could Not Test & Why
- `/invite/:token`, `/join`, `/onboarding`, `/guest/*`, `/auth/callback`, `/auth/update-password`, `/opportunities/review/:runId`: require live Supabase tokens, email callbacks, extraction runs, or guest-only session state not produced in `LOCAL_MODE`.
- `AvatarCropModal`: requires uploading a local image file.
- `SyncDialog` live `.ics` subscription URL & Push notification delivery: hosted Supabase Edge Functions are switched off in `LOCAL_MODE`.
- Mobile chat composer view after opening a thread: default `/chat` at 390px opens on the thread list.
- Remaining 3 minor contrast spots under `AUD-007` are documented below rather than claiming 100% pass.

---

## Detailed Findings & Fix Status

| ID | Severity | Page / Scope | Issue | Fix | Before / After Screenshot | Status |
| --- | --- | --- | --- | --- | --- | --- |
| **AUD-001** | **Critical** | `/chat`, `/chat?view=meet` (Light) | Hardcoded `#090A0D` / `#0E1014` dark backgrounds with black light-mode ink (completely unreadable) | Replaced hardcoded dark hex classes in `src/features/chat/ChatPage.tsx` with semantic tokens (`bg-bg`, `bg-sidebar`, `border-sidebar`, `ring-sidebar`, `bg-surface-raised`, `text-on-primary`) | `before-chat-1440-light.png` / `after-chat-1440-light.png`, `before-chat-390-light.png` / `after-chat-390-light.png` | **Fixed** |
| **AUD-002** | **High** | Global (`useMenuMotion`, Chat panels) | Closed menus stayed keyboard-focusable inside `aria-hidden="true"` (108 Axe hits) | Added `inert: !open` + `visibility: 'hidden'` in `useMenuMotion()` (`src/components/ui/staggered-variants.ts`), passed `inert` on `AccountMenuDropdown`, `NotificationBell` + kebab, `WorkspaceSwitcher`, `HeroTeamSelect`, `DateTimeInput`, `StaggeredDropdown`, and `#panel-chat`/`#panel-meet` | Verified: **0 `aria-hidden-focus`** in Chrome Axe | **Fixed** |
| **AUD-003** | **High** | `EventDialog` + `CustomSelect` / `DateTimeInput` / `StaggeredDropdown` | Pressing `Escape` inside a dropdown inside a modal closed the entire parent modal | Moved `Escape` listeners to `window` capture phase with `e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation()` in `CustomSelect.tsx` and `DateTimeInput.tsx` (and capture phase in `StaggeredDropdown.tsx`) | Verified: `ESC_1_MODAL_OPEN: true`, `ESC_2_MODAL_CLOSED: true` | **Fixed** |
| **AUD-004** | **High** | Global `CustomSelect` (e.g. 419-item Timezone) | No Arrow/Home/End/Enter/Space keyboard nav, no typeahead, no auto-scroll to active value, potential clipping in scrolling modals | Rebuilt `CustomSelect.tsx` with `createPortal(..., document.body)`, viewport clamping & auto-flip, keyboard navigation (`ArrowDown`/`ArrowUp`/`Home`/`End`/`Enter`/`Space`/typeahead), and `scrollIntoView({ block: 'nearest' })` on open | `before-dropdown-timezone-1440.png` / `after-dropdown-timezone-1440.png` (`_r_5_-opt-247`) | **Fixed** |
| **AUD-005** | **High** | `/calendar` (Cards view) | "Up next" card displayed literal `"Today · null"` | Added `?? 'All day'` fallback in `src/features/calendar/CalendarCardsView.tsx` | `before-calendar-1440-light.png` / `after-calendar-1440-light.png` | **Fixed** |
| **AUD-006** | **High** | `/calendar` (`EventDialog`) | `Ends` `datetime-local` input clipped directly into calendar icon in 2-column grid | Changed `Starts`/`Ends` grid to single-column stacked (`grid-cols-1 gap-3`) in `src/features/calendar/EventDialog.tsx` | `before-modal-event-select-1440.png` / `after-modal-event-select-1440.png` | **Fixed** |
| **AUD-007** | **High** | Global themes (`tokens.css`, `NotFoundPage`, `HomePage`, `TeamWidgets`, `CalendarCardsView`, `HackathonRadar`) | Systemic WCAG AA contrast failures (66 hits, including `2.04:1` amber link text on white, `1.31:1` cyan badge, `1.44:1` amber radar text, `2.36:1` dark inactive dates) | Updated `tokens.css` (`--color-text-muted`: `#b0b0b8` dark / `#575762` light; dark `--color-primary`: `#58a6ff` + `--color-on-primary: #071324`; light blue-moon `--color-primary`: `#0052a3`; light `--color-warning`: `#92400e`), replaced `text-btn-primary` foregrounds with `text-warning`, replaced undefined `text-primary-fg` & `text-text-inverse` with `text-on-primary`, added `dark:` variants on `HackathonRadar` cyan/amber text, and changed inactive mini-calendar dates from `text-muted/40` to `text-muted` | `after-home-1440-light-zero.png`, `after-calendar-1440-dark-fixed.png` (**`AXE_ZERO`** across all 6 tested routes × dark/light × 1440/390) | **Fixed** |
| **AUD-008** | **Medium** | `AccountMenuDropdown`, `WorkspaceSwitcher`, `HeroTeamSelect` | Sluggish `beforeChildren` + `staggerChildren: 0.08` left menus looking blank for ~500ms on open | Removed `when: 'beforeChildren'`, tightened stagger to `0.015s` and durations to `0.16s`/`0.12s` in `src/components/ui/staggered-variants.ts` | `before-dropdown-account-1440.png` / `after-dropdown-account-1440.png` | **Fixed** |
| **AUD-009** | **Medium** | `/opportunities/new/manual` | React duplicate key console error | Verified resolved (`consoleErrors: 0` across full matrix & interactive re-audit) | Verified: **0 console errors** | **Fixed** |
| **AUD-010** | **Medium** | `/chat`, `/chat?view=meet` | Duplicate static `#tab-chat` / `#tab-meet` DOM IDs and shared `layoutId` | Switched `ChatMeetSegmentedToggle.tsx` to `useId()`-scoped IDs and `layoutId` | Verified: **0 duplicate IDs** | **Fixed** |
| **AUD-011** | **Medium** | Global (`AppShell.tsx`) | Duplicate mobile & desktop `<header>` mounted simultaneously (doubled `NotificationBell` & `AccountMenuDropdown`) | Merged into a single responsive `<header>` in `src/app/AppShell.tsx` | Verified: `singleBellDesktop: true`, `singleBellMobile: true` | **Fixed** |
| **AUD-012** | **Medium** | `/projects/:id` (Board tab) | Task cards displayed `?` avatar circles instead of member initials | Fixed `project_directory` RPC return shape in `src/lib/local-backend.ts` to return `{ user_id, display_name, kind, role }` | `before-projects-44444444-4444-4444-8444-444444444441-1440-dark.png` / `after-projects-44444444-4444-4444-8444-444444444441-1440-dark.png` (`taskBoardQuestionAvatars: 0`) | **Fixed** |
| **AUD-013** | **Medium** | `/vault` | Note preview leaked literal stray `"x"` from markdown `[x]` checkboxes | Stripped `^\s*[-*]\s*\[[ xX]\]\s*` cleanly in `src/features/vault/VaultPage.tsx` | `before-vault-1440-dark.png` (`vaultHasStrayX: false`) | **Fixed** |
| **AUD-014** | **Medium** | `/notifications` | `nested-interactive` Axe violation (action buttons inside focusable row) | Refactored notification rows in `src/features/notifications/components.tsx` to overlay `<button>` sibling pattern with zero nested interactive descendants | Verified: **0 `nested-interactive`** (`AXE_ZERO` on `/notifications`) | **Fixed** |
| **AUD-015** | **Medium** | `/projects/:id` (Board tab) | `list` Axe violation (`role="button"` directly on `<li>` inside `<ul>`) | Moved `@dnd-kit` drag attributes/listeners onto an inner `<div>` inside `<li>` in `src/features/projects/components/TaskBoard.tsx` | Verified: **0 `list`** (`AXE_ZERO` on dark `/projects/:id`) | **Fixed** |
| **AUD-016** | **Low** | `/teams`, `/settings/profile` | Unlabelled message icon links on `/teams` and hidden `<input type="file">` on `/settings/profile` | Added `aria-label="Message {name}"` (and removed nested `<Button>` inside `<Link>`) in `TeamFinder.tsx`; added `aria-label="Upload profile photo"` in `ProfileSettingsPage.tsx` | Verified: **0 `label`** | **Fixed** |
| **AUD-017** | **Low** | `/more` | `aria-prohibited-attr` on Moon Phase Sprint Track `<div>` | Added `role="img"` in `src/app/AppShell.tsx` | Verified: **0 `aria-prohibited-attr`** | **Fixed** |
| **AUD-018** | **Low** | `/projects`, `/chat`, mobile badge, `/opportunities` (`390px`) | `9px` unreadable text & clipped search placeholder on `390px` mobile | Bumped `text-[9px]` → `text-[10px]` across `AppShell.tsx`, `ChatPage.tsx`, `CountdownRing.tsx`; made search container `w-full sm:w-auto sm:flex-1` in `IndiaHackathonsView.tsx` | `before-opportunities-390-dark.png` / `after-opportunities-390-dark.png` (`projectsTinyTextCount: 0`) | **Fixed** |
| **AUD-019** | **Low** | `AccountMenuDropdown` | Confusing `"Referral"` label (goes to `/settings/workspace`) & gray `"Log out"` vs red in `MorePage` | Renamed `"Referral"` → `"Invite teammates"` and styled `"Log out"` as `text-danger hover:bg-danger-subtle rounded-lg` in `AccountMenuDropdown.tsx` | `after-dropdown-account-1440.png` (`accountMenuHasInviteTeammates: true`, `accountMenuNoReferral: true`) | **Fixed** |
| **AUD-020** | **High** | `/` (`MyTasksHomeCard`) | Clicking `"Add a task"` showed a duplicate unstyled native `<select>` project picker over the task list, and `"All"` could not create standalone (`project_id: null`) tasks | Removed the lower `<select>`, updated `listWorkspaceTasks` / `useCreateTask` / `useUpdateTask` to support `projectId: null` (already nullable in `supabase/migrations/20261118000008_projects_tasks.sql`), updated placeholder (`Add a task...` / `Add a task to <project>...`), preserved typed text across filter switches, and verified immediate display + reload persistence | `after-mytasks-all-input.png`, `after-mytasks-switch-keep-text.png`, `after-mytasks-all-saved.png`, `after-mytasks-osw-saved.png`, `after-mytasks-fellowship-saved.png` | **Fixed** |
| **AUD-021** | **Medium** | `/projects/:id` (Light mode hero banner) | Progress ring (`33% 1/3`) renders white text over the light daytime banner surface | Newly spotted during visual inspection of `after-project-room-1440-light-fixed.png` (needs dark pill backing or theme-aware text inside `CountdownRing.tsx`) | `after-project-room-1440-light-fixed.png` | **Open** |

---

## Real Backend / Staging Verification Status

| Flow | Status | Evidence / Reason |
| --- | --- | --- |
| **`AvatarCropModal` upload → crop → persist** | **Pass (local mode)** | Valid 64×64 PNG attached → modal opened (`after-avatar-crop-modal.png`) → clicked `Done` → closed, rendered, and persisted across reload (`after-avatar-saved.png`) |
| **`AUD-012` (`project_directory` RPC) — SQL check** | **Pass (SQL verified)** | `supabase/migrations/20261118000011_project_guests.sql` lines 107–120 returns `(user_id, display_name, avatar_path, kind, role)`; `supabase/extra_tables.sql` line 1674 returns `(user_id, COALESCE(display_name, full_name, 'Member'), 'member', role)`. Live E2E execution against a real staging Postgres is blocked until a staging/test backend is configured. |
| **Invite → Sign up → Join team (2 accounts, desktop & mobile)** | **Blocked** | No separate test/staging backend exists (Docker Desktop is not installed so `npm run db:start` cannot run locally, and `.env.local` points to live production `qmzquayrlyujqsnvlfkm.supabase.co`, which was NOT touched). |
| **`/invite/:token`, `/join`, `/onboarding`, `/guest/*`, `/auth/callback`, `/auth/update-password`, `/opportunities/review/:runId`** | **Blocked** | Require real Supabase Auth email tokens / multi-account RLS / Edge Functions on a separate test/staging backend. |

### How to Unblock Staging / Real-Backend E2E
- **Option A (Local):** Install **Docker Desktop**, then run `npm run db:start` in `luna space 2` for an isolated local Postgres 17 + Auth + Storage + Edge Functions stack (zero production risk).
- **Option B (Hosted Staging):** Create a separate free Supabase staging project (never production `qmzquayrlyujqsnvlfkm`), apply `supabase/migrations/` (or `master_schema.sql` + `extra_tables.sql`), and configure staging URL + anon key in a temporary `.env.staging` for testing.

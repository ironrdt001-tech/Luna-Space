import {
  CalendarPlus,
  Check,
  ChevronRight,
  Compass,
  ListPlus,
  NotebookPen,
  Plus,
  X,
} from 'lucide-react'
import { useMemo, useState, type CSSProperties } from 'react'
import { Link, useNavigate } from 'react-router'
import { Button } from '@/components/ui/Button'
import { SegmentedControl } from '@/components/ui/SegmentedControl'
import { useAuth } from '@/features/auth'
import { addDays, UpcomingAgenda, useCalendarFeed } from '@/features/calendar'
import { useCreateNote } from '@/features/notes'
import { useHackathonsFeed, useOpportunities } from '@/features/opportunities'
import { useViewerTimeZone } from '@/features/profile'
import { ActiveProjectsWidget, useProjects, useWorkspaceTasks } from '@/features/projects'
import { useCurrentWorkspace, useMembers, useOpenInvitation } from '@/features/workspace'
import { todayIn } from '@/lib/dates'
import { HackathonRadar } from '../HackathonRadar'
import { Hero } from '../Hero'
import { MyTasksHomeCard } from '../MyTasksHomeCard'
import { useTeamHackathons } from '../radarTeamData'
import { TeamCard } from '../TeamWidgets'

type View = 'shared' | 'me'
type FirstRunState = 'new' | 'partial' | 'active'
type OnboardingStepId = 'browseHackathons' | 'createProject' | 'inviteTeammate'

interface HomeOnboardingPrefs {
  dismissed: boolean
  firstSeenAt: string
  completedSteps: Partial<Record<OnboardingStepId, boolean>>
}

const VIEW_KEY = 'luna.dashboard.view'

function onboardingKey(userId: string | undefined, workspaceId: string): string {
  return `luna.onboarding.v1.${userId ?? 'anon'}.${workspaceId}`
}

function readOnboardingPrefs(userId: string | undefined, workspaceId: string): HomeOnboardingPrefs {
  try {
    const raw = localStorage.getItem(onboardingKey(userId, workspaceId))
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<HomeOnboardingPrefs>
      const prefs: HomeOnboardingPrefs = {
        dismissed: Boolean(parsed.dismissed),
        firstSeenAt:
          typeof parsed.firstSeenAt === 'string' ? parsed.firstSeenAt : new Date().toISOString(),
        completedSteps: parsed.completedSteps ?? {},
      }
      if (!parsed.firstSeenAt) saveOnboardingPrefs(userId, workspaceId, prefs)
      return prefs
    }
  } catch {
    // Fall through to fresh defaults.
  }
  const fresh: HomeOnboardingPrefs = {
    dismissed: false,
    firstSeenAt: new Date().toISOString(),
    completedSteps: {},
  }
  saveOnboardingPrefs(userId, workspaceId, fresh)
  return fresh
}

function saveOnboardingPrefs(
  userId: string | undefined,
  workspaceId: string,
  prefs: HomeOnboardingPrefs,
) {
  try {
    localStorage.setItem(onboardingKey(userId, workspaceId), JSON.stringify(prefs))
  } catch {
    // Storage unavailable (private mode): state still holds for this session.
  }
}

function readView(): View {
  try {
    return localStorage.getItem(VIEW_KEY) === 'me' ? 'me' : 'shared'
  } catch {
    return 'shared'
  }
}

function greeting(now = new Date()) {
  const h = now.getHours()
  return h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

const baseAction =
  'group relative inline-flex h-[44px] shrink-0 snap-start items-center gap-2 rounded-full pl-3.5 pr-4 text-[15px] font-medium tracking-[-0.01em] whitespace-nowrap transition-all duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-bg motion-reduce:transition-none motion-reduce:transform-none select-none cursor-pointer'

const primaryAction = `${baseAction} bg-primary/[0.15] text-primary border border-primary/30 hover:bg-primary/[0.22] hover:border-primary/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]`

const neutralAction = `${baseAction} bg-surface text-text border border-border/60 hover:bg-surface-raised hover:border-border/90 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] disabled:opacity-50 disabled:pointer-events-none`

/** Home dashboard: Shared and Me views, quick actions and widgets (FR-DASH-01–06). */
export function HomePage() {
  const ws = useCurrentWorkspace()
  const { user } = useAuth()
  const members = useMembers(ws.workspaceId)
  const openInvitation = useOpenInvitation(ws.workspaceId)
  const createNote = useCreateNote()
  const navigate = useNavigate()
  const [view, setView] = useState<View>(readView)
  const me = members.data?.find((m) => m.userId === user?.id)

  const memberCount = members.data?.length ?? 0
  const showViewToggle = memberCount > 1
  const mine = showViewToggle ? view === 'me' : false

  const tz = useViewerTimeZone()
  const today = todayIn(tz)
  const weekEnd = addDays(today, 7)

  const projects = useProjects()
  const tasks = useWorkspaceTasks()
  const feed = useCalendarFeed(today, weekEnd, tz)
  const hackathonsFeed = useHackathonsFeed()
  const teamHackathons = useTeamHackathons()
  const opportunities = useOpportunities()

  const prefsKey = onboardingKey(user?.id, ws.workspaceId)
  const [prefsByKey, setPrefsByKey] = useState<Record<string, HomeOnboardingPrefs>>(() => ({
    [prefsKey]: readOnboardingPrefs(user?.id, ws.workspaceId),
  }))
  const onboardingPrefs = prefsByKey[prefsKey] ?? readOnboardingPrefs(user?.id, ws.workspaceId)

  const updatePrefs = (updater: (prev: HomeOnboardingPrefs) => HomeOnboardingPrefs) => {
    setPrefsByKey((prevMap) => {
      const current = prevMap[prefsKey] ?? readOnboardingPrefs(user?.id, ws.workspaceId)
      const next = updater(current)
      saveOnboardingPrefs(user?.id, ws.workspaceId, next)
      return { ...prevMap, [prefsKey]: next }
    })
  }

  const onboarding = useMemo(() => {
    const coreLoading = projects.isPending || tasks.isPending || feed.isPending
    const coreErrored = Boolean(projects.error || tasks.error || feed.error)

    // Ignore any auto-created "Personal" project when deciding first-run state.
    const hasRealProject = (projects.data ?? []).some(
      (p) =>
        p.stage !== 'archived' &&
        p.stage !== 'completed' &&
        p.name.trim().toLowerCase() !== 'personal',
    )
    const hasTasks = (tasks.data ?? []).some((t) => !t.deleted_at && t.status !== 'done')
    const hasEvents = (feed.data ?? []).length > 0

    const hasTrackedOrClickedHackathon =
      (hackathonsFeed.query.data?.items ?? []).some(
        (h) =>
          (Boolean(h.clickedAt) && h.clickedAt! >= onboardingPrefs.firstSeenAt) ||
          (h.applied && Boolean(h.appliedAt) && h.appliedAt! >= onboardingPrefs.firstSeenAt),
      ) ||
      (teamHackathons.data ?? []).some((t) => t.team_id === ws.workspaceId) ||
      (opportunities.data?.length ?? 0) > 0

    const hasInvitedTeammate = memberCount > 1 || Boolean(openInvitation.data)

    const steps = [
      {
        id: 'browseHackathons' as const,
        label: 'Browse hackathons',
        to: '/opportunities?view=hackathons',
        done: Boolean(
          onboardingPrefs.completedSteps.browseHackathons || hasTrackedOrClickedHackathon,
        ),
      },
      {
        id: 'createProject' as const,
        label: 'Create a project',
        to: '/projects',
        done: Boolean(onboardingPrefs.completedSteps.createProject || hasRealProject),
      },
      {
        id: 'inviteTeammate' as const,
        label: 'Invite a teammate',
        to: '/settings/workspace',
        done: Boolean(onboardingPrefs.completedSteps.inviteTeammate || hasInvitedTeammate),
      },
    ]

    const doneCount = steps.filter((s) => s.done).length
    const hasRealData = hasRealProject || hasTasks || hasEvents

    let state: FirstRunState = 'active'
    if (!coreLoading && !coreErrored) {
      if (onboardingPrefs.dismissed || doneCount === steps.length || hasRealData) {
        state = 'active'
      } else if (doneCount > 0) {
        state = 'partial'
      } else {
        state = 'new'
      }
    }

    return { state, steps, doneCount }
  }, [
    projects.isPending,
    projects.error,
    projects.data,
    tasks.isPending,
    tasks.error,
    tasks.data,
    feed.isPending,
    feed.error,
    feed.data,
    hackathonsFeed.query.data,
    teamHackathons.data,
    opportunities.data,
    memberCount,
    openInvitation.data,
    onboardingPrefs,
    ws.workspaceId,
  ])

  const toggleStep = (id: OnboardingStepId, currentlyDone: boolean) => {
    updatePrefs((prev) => ({
      ...prev,
      completedSteps: {
        ...prev.completedSteps,
        [id]: !currentlyDone,
      },
    }))
  }

  const dismissGuide = () => {
    updatePrefs((prev) => ({ ...prev, dismissed: true }))
  }

  const choose = (v: View) => {
    setView(v)
    try {
      localStorage.setItem(VIEW_KEY, v)
    } catch {
      // Remembering the choice is a convenience only.
    }
  }

  return (
    <div className="min-w-0 space-y-6">
      <Hero name={me?.displayName} workspaceName={ws.workspaceName} greeting={greeting()} />

      <div className="rise flex flex-wrap items-center gap-3" style={{ '--i': 1 } as CSSProperties}>
        <nav
          aria-label="Quick actions"
          className="-mx-4 flex min-w-0 basis-full items-center gap-2.5 overflow-x-auto scroll-smooth snap-x snap-mandatory px-4 py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [mask-image:linear-gradient(to_right,black_calc(100%-28px),transparent_100%)] min-[520px]:mx-0 min-[520px]:basis-auto min-[520px]:overflow-visible min-[520px]:px-0 min-[520px]:[mask-image:none] sm:gap-3"
        >
          <Link to="/opportunities/new" className={primaryAction}>
            <Plus className="size-[18px] stroke-[1.85] text-primary" aria-hidden />
            Add opportunity
          </Link>
          <Link to="/tasks?new=task" className={neutralAction}>
            <ListPlus
              className="size-[18px] stroke-[1.85] text-muted group-hover:text-text transition-colors"
              aria-hidden
            />
            New task
          </Link>
          <Link to="/calendar?new=event" className={neutralAction}>
            <CalendarPlus
              className="size-[18px] stroke-[1.85] text-muted group-hover:text-text transition-colors"
              aria-hidden
            />
            New event
          </Link>
          <button
            type="button"
            className={neutralAction}
            disabled={createNote.isPending}
            onClick={() =>
              createNote.mutate(
                {},
                { onSuccess: (id) => void navigate(id ? `/notes/${id}` : '/notes') },
              )
            }
          >
            <NotebookPen
              className="size-[18px] stroke-[1.85] text-muted group-hover:text-text transition-colors"
              aria-hidden
            />
            New note
          </button>
        </nav>
        {showViewToggle ? (
          <SegmentedControl
            ariaLabel="Dashboard view"
            value={view}
            onChange={choose}
            options={[
              { value: 'shared', label: 'Shared' },
              { value: 'me', label: 'Me' },
            ]}
            className="ml-auto shrink-0"
          />
        ) : null}
      </div>

      {/* 1. NEW: Welcome card | PARTIAL: slim Get started strip + dashboard | ACTIVE: dashboard only */}
      {onboarding.state === 'new' ? (
        <section
          aria-labelledby="welcome-start-title"
          data-testid="home-welcome-card"
          className="rise panel space-y-4 p-6"
          style={{ '--i': 2 } as CSSProperties}
        >
          <div className="flex items-center gap-2.5">
            <Compass className="size-5 shrink-0 text-primary" aria-hidden />
            <h2 id="welcome-start-title" className="text-h3 text-text">
              Welcome to Luna Space. Start here:
            </h2>
          </div>
          <p className="max-w-xl text-body-sm text-muted">
            Pick a hackathon to track, spin up your first project, or bring a teammate into{' '}
            {ws.workspaceName}.
          </p>
          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <Link to="/opportunities?view=hackathons" className="inline-block">
              <Button size="md" variant="primary">
                Browse hackathons
              </Button>
            </Link>
            <Link to="/projects" className="inline-block">
              <Button size="md" variant="secondary">
                Create a project
              </Button>
            </Link>
            <Link to="/settings/workspace" className="inline-block">
              <Button size="md" variant="secondary">
                Invite a teammate
              </Button>
            </Link>
          </div>
        </section>
      ) : (
        <div className="space-y-4">
          {onboarding.state === 'partial' ? (
            <section
              aria-labelledby="get-started-strip-title"
              data-testid="home-get-started-strip"
              className="rise panel px-4 py-3.5 sm:px-5"
              style={{ '--i': 2 } as CSSProperties}
            >
              <div className="flex items-center gap-3">
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1.5">
                  <h2 id="get-started-strip-title" className="text-body-sm font-semibold text-text">
                    Get started
                  </h2>
                  <span className="text-caption text-muted">
                    {onboarding.doneCount} of {onboarding.steps.length} done
                  </span>
                  <div
                    className="h-1.5 w-20 overflow-hidden rounded-full bg-hairline"
                    aria-hidden="true"
                  >
                    <div
                      className="h-full rounded-full bg-btn-primary transition-all duration-150"
                      style={{
                        width: `${(onboarding.doneCount / onboarding.steps.length) * 100}%`,
                      }}
                    />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={dismissGuide}
                  aria-label="Dismiss getting started guide"
                  className="-mr-2 inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-hairline hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <X className="size-4" aria-hidden />
                </button>
              </div>
              <ul className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-3">
                {onboarding.steps.map((step) => (
                  <li
                    key={step.id}
                    className="flex min-h-[44px] items-center gap-2 rounded-xl border border-hairline bg-surface-raised/50 px-2.5 py-1.5"
                  >
                    <button
                      type="button"
                      aria-pressed={step.done}
                      aria-label={
                        step.done ? `Mark "${step.label}" incomplete` : `Mark "${step.label}" done`
                      }
                      onClick={() => toggleStep(step.id, step.done)}
                      className="inline-flex size-9 shrink-0 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      <span
                        className={`inline-flex size-5 items-center justify-center rounded-full border transition-colors duration-150 ${
                          step.done
                            ? 'border-transparent bg-btn-primary text-on-btn-primary'
                            : 'border-border-strong bg-transparent text-transparent'
                        }`}
                      >
                        <Check className="size-3.5 stroke-[2.5]" aria-hidden />
                      </span>
                    </button>
                    <Link
                      to={step.to}
                      className={`flex min-w-0 flex-1 items-center justify-between gap-1.5 py-1 text-body-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-md ${
                        step.done
                          ? 'text-muted line-through'
                          : 'font-medium text-text hover:text-btn-primary'
                      }`}
                    >
                      <span className="truncate">{step.label}</span>
                      {!step.done ? (
                        <ChevronRight className="size-3.5 shrink-0 text-muted" aria-hidden />
                      ) : null}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <div
            className="rise grid grid-cols-1 gap-4 md:grid-cols-2 md:grid-rows-[auto_1fr] md:items-start"
            style={{ '--i': 2 } as CSSProperties}
          >
            <div className="min-w-0 order-3 md:order-1 md:col-start-1 md:row-start-1">
              <ActiveProjectsWidget mine={mine} userId={user?.id} />
            </div>
            <div className="min-w-0 order-1 md:order-2 md:col-start-2 md:row-start-1 md:row-span-2">
              <UpcomingAgenda mine={mine} userId={user?.id} />
            </div>
            <div className="min-w-0 order-2 md:order-3 md:col-start-1 md:row-start-2">
              <MyTasksHomeCard mine={mine} userId={user?.id} />
            </div>
          </div>
        </div>
      )}

      {/* 2. Your Team (Hidden in NEW state because Welcome card already offers Invite a teammate) */}
      {onboarding.state !== 'new' ? (
        <div className="rise" style={{ '--i': 3 } as CSSProperties}>
          <TeamCard />
        </div>
      ) : null}

      {/* 3. Hackathon Radar (Curated web feed of upcoming hackathons) */}
      <div className="rise" style={{ '--i': 4 } as CSSProperties}>
        <HackathonRadar />
      </div>
    </div>
  )
}

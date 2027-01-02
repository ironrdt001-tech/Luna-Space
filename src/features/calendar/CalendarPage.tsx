import { useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, CalendarSync, ChevronLeft, ChevronRight, Lock, Repeat } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { EmptyState } from '@/components/patterns/EmptyState'
import { PageHeader } from '@/components/patterns/PageHeader'
import { Button } from '@/components/ui/Button'
import { Alert } from '@/components/ui/Card'
import { PageSpinner } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/Toast'
import { useAuth } from '@/features/auth'
import { useViewerTimeZone } from '@/features/profile'
import { celebrate, useCompletionSounds } from '@/lib/celebrate'
import { formatDateOnly, todayIn, utcIsoToZonedLocal, type DateOnly } from '@/lib/dates'
import { requireSupabase } from '@/lib/supabase'
import { CalendarCardsView } from './CalendarCardsView'
import { EventDialog } from './EventDialog'
import { calendarKeys, useCalendarEvent, useCalendarFeed, useMoveEvent } from './hooks'
import {
  addDays,
  addMonths,
  findClashes,
  groupByDate,
  isoWeekday,
  itemKey,
  itemTime,
  LAYERS,
  layerOf,
  monthGrid,
  monthOf,
  normalizeCalendarItems,
  sourcePath,
  startOfWeek,
  weekDays,
  type ExtendedFeedItem,
  type FeedItem,
  type Layer,
} from './model'
import { SyncDialog } from './SyncDialog'
import { TimeGrid } from './TimeGrid'

type TopMode = 'cards' | 'calendar'
type CalendarSubView = 'month' | 'week' | 'day'
type EffectiveView = 'cards' | CalendarSubView

interface CalendarViewPrefs {
  mode: TopMode
  subView: CalendarSubView
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

function prefsKey(userId: string | undefined): string {
  return `luna.calendar.prefs.v1.${userId ?? 'anon'}`
}

function defaultSubViewForViewport(): CalendarSubView {
  if (typeof window !== 'undefined' && window.innerWidth < 640) return 'day'
  return 'month'
}

function readCalendarPrefs(userId: string | undefined): CalendarViewPrefs {
  try {
    const raw = localStorage.getItem(prefsKey(userId))
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<CalendarViewPrefs>
      const mode: TopMode = parsed.mode === 'calendar' ? 'calendar' : 'cards'
      const subView: CalendarSubView =
        parsed.subView === 'month' || parsed.subView === 'week' || parsed.subView === 'day'
          ? parsed.subView
          : defaultSubViewForViewport()
      return { mode, subView }
    }
  } catch {
    // Ignore storage errors
  }
  return { mode: 'cards', subView: defaultSubViewForViewport() }
}

function saveCalendarPrefs(userId: string | undefined, prefs: CalendarViewPrefs): void {
  try {
    localStorage.setItem(prefsKey(userId), JSON.stringify(prefs))
  } catch {
    // Ignore storage errors
  }
}

function formatLastSynced(tsMs: number | null, nowMs: number): string {
  if (!tsMs) return ''
  const mins = Math.max(0, Math.floor((nowMs - tsMs) / 60_000))
  if (mins === 0) return 'Synced just now'
  return `Last synced ${mins} min ago`
}

// Glassy chips with a glowing edge in the layer's colour (ADR 0020).
const glass = 'backdrop-blur-sm border-l-[3px] shadow-[inset_0_1px_0_rgb(255_255_255/0.06)]'
const tone: Record<Layer, string> = {
  shared: `bg-primary/18 text-text border-primary/40 border-l-primary ${glass}`,
  personal: `bg-rose/15 text-text border-rose/40 border-l-rose ${glass}`,
  deadlines: `bg-highlight/14 text-text border-highlight/45 border-l-highlight ${glass}`,
  tasks: `bg-info/14 text-text border-info/40 border-l-info ${glass}`,
  projects: `bg-accent/14 text-text border-accent/40 border-l-accent ${glass}`,
}
const dot: Record<Layer, string> = {
  shared: 'bg-primary',
  personal: 'bg-rose',
  deadlines: 'bg-highlight',
  tasks: 'bg-info',
  projects: 'bg-accent',
}

/** /calendar — Cards (default) and Calendar (Month / Week / Day) views (FR-CAL-01–04). */
export function CalendarPage() {
  const { user } = useAuth()
  const tz = useViewerTimeZone()
  const today = todayIn(tz)
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const toast = useToast()
  const { enabled: soundsEnabled } = useCompletionSounds(user?.id)

  const [savedPrefs, setSavedPrefs] = useState<CalendarViewPrefs>(() => readCalendarPrefs(user?.id))
  const [weeksShown, setWeeksShown] = useState(2)
  const [staggerKey, setStaggerKey] = useState(0)
  const [completingTaskIds, setCompletingTaskIds] = useState<Record<string, boolean>>({})
  const [nowTickMs, setNowTickMs] = useState(() => Date.now())
  const [lastSyncedMs, setLastSyncedMs] = useState<number | null>(() => Date.now())
  const [syncError, setSyncError] = useState<string | null>(null)
  const [isSyncRefreshing, setIsSyncRefreshing] = useState(false)

  // Resolve effective view: URL ?view= takes precedence; otherwise saved per-user choice; default 'cards'
  const urlViewParam = params.get('view')
  const effectiveView: EffectiveView =
    urlViewParam === 'cards' || urlViewParam === 'agenda'
      ? 'cards'
      : urlViewParam === 'month' || urlViewParam === 'week' || urlViewParam === 'day'
        ? urlViewParam
        : savedPrefs.mode === 'calendar'
          ? savedPrefs.subView
          : 'cards'

  const topMode: TopMode = effectiveView === 'cards' ? 'cards' : 'calendar'
  const calendarSubView: CalendarSubView =
    effectiveView === 'cards' ? savedPrefs.subView : effectiveView

  const focus = (params.get('date') ?? today) as DateOnly
  const hideParam = params.get('hide') ?? ''
  const hidden = useMemo(
    () => new Set(hideParam.split(',').filter(Boolean) as Layer[]),
    [hideParam],
  )
  const [editing, setEditing] = useState<{
    id: string | null
    day: DateOnly
    startMinutes?: number | null
    occurrence?: DateOnly | null
  } | null>(() => (params.get('new') === 'event' ? { id: null, day: today } : null))
  const editEvent = useCalendarEvent(editing?.id ?? null)
  const move = useMoveEvent()
  const [showClashes, setShowClashes] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const nowMinutes = useNowMinutes(tz)

  useEffect(() => {
    const t = window.setInterval(() => setNowTickMs(Date.now()), 60_000)
    return () => window.clearInterval(t)
  }, [])

  // Fetch window covers visible weeks in Cards (+ mini-month/closing-soon buffer) or current grid in Calendar
  const days = useMemo(() => {
    if (effectiveView === 'cards') {
      const ws = startOfWeek(focus)
      return Array.from({ length: Math.max(weeksShown * 7, 35) }, (_, i) => addDays(ws, i))
    }
    if (effectiveView === 'month') return monthGrid(monthOf(focus))
    if (effectiveView === 'week') return weekDays(focus)
    return [focus]
  }, [effectiveView, focus, weeksShown])

  const from = days[0]!
  const to = days[days.length - 1]!
  const feed = useCalendarFeed(from, to, tz)

  const normalizedAll = useMemo(
    () => normalizeCalendarItems((feed.data ?? []) as ExtendedFeedItem[]),
    [feed.data],
  )
  const visible = useMemo(
    () => normalizedAll.filter((i) => !hidden.has(layerOf(i))),
    [normalizedAll, hidden],
  )
  const byDate = useMemo(() => groupByDate(visible, tz), [visible, tz])
  const clashes = useMemo(
    () => findClashes(normalizedAll, tz).filter((c) => c.day >= from && c.day <= to),
    [normalizedAll, tz, from, to],
  )
  const clashKeys = useMemo(
    () => new Set(clashes.flatMap((c) => [itemKey(c.a), itemKey(c.b)])),
    [clashes],
  )

  const update = useCallback(
    (patch: Record<string, string | null>) => {
      const next = new URLSearchParams(params)
      for (const [k, v] of Object.entries(patch)) {
        if (v === null) next.delete(k)
        else next.set(k, v)
      }
      setParams(next, { replace: false })
    },
    [params, setParams],
  )

  const chooseTopMode = useCallback(
    (mode: TopMode) => {
      const nextPrefs: CalendarViewPrefs = { mode, subView: savedPrefs.subView }
      setSavedPrefs(nextPrefs)
      saveCalendarPrefs(user?.id, nextPrefs)
      update({ view: mode === 'cards' ? 'cards' : nextPrefs.subView })
    },
    [savedPrefs.subView, user?.id, update],
  )

  const chooseSubView = useCallback(
    (subView: CalendarSubView) => {
      const nextPrefs: CalendarViewPrefs = { mode: 'calendar', subView }
      setSavedPrefs(nextPrefs)
      saveCalendarPrefs(user?.id, nextPrefs)
      update({ view: subView })
    },
    [user?.id, update],
  )

  // Keyboard shortcut: press "V" to toggle between Cards and Calendar (ignored in inputs)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return
      if (e.key.toLowerCase() !== 'v') return
      const target = e.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return
      }
      e.preventDefault()
      chooseTopMode(topMode === 'cards' ? 'calendar' : 'cards')
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [topMode, chooseTopMode])

  const step = (dir: 1 | -1) => {
    if (effectiveView === 'cards' || effectiveView === 'week') {
      update({ date: addDays(focus, dir * 7) })
    } else if (effectiveView === 'month') {
      update({ date: `${addMonths(monthOf(focus), dir)}-01` })
    } else {
      update({ date: addDays(focus, dir) })
    }
  }

  const toggleLayer = (l: Layer) => {
    const next = new Set(hidden)
    if (next.has(l)) next.delete(l)
    else next.add(l)
    update({ hide: next.size ? [...next].join(',') : null })
  }

  const openItem = (item: FeedItem) => {
    if (item.sourceType === 'event')
      setEditing({ id: item.sourceId, day: focus, occurrence: item.occurrence })
    else {
      const path = sourcePath(item)
      if (path) void navigate(path)
    }
  }

  const handleCompleteTaskInCards = useCallback(
    (item: ExtendedFeedItem, originEl: HTMLButtonElement | null) => {
      if (completingTaskIds[item.sourceId]) return
      celebrate({ originEl, allClear: false, soundEnabled: soundsEnabled })
      setCompletingTaskIds((prev) => ({ ...prev, [item.sourceId]: true }))
      window.setTimeout(async () => {
        try {
          const { error } = await requireSupabase()
            .from('tasks')
            .update({ status: 'done', completed_at: new Date().toISOString() })
            .eq('id', item.sourceId)
          if (error) throw error
          await Promise.all([
            qc.invalidateQueries({ queryKey: calendarKeys.all }),
            qc.invalidateQueries({ queryKey: ['projects'] }),
          ])
          toast.show('Task completed.', 'success', {
            duration: 5000,
            action: {
              label: 'Undo',
              onClick: () => {
                void requireSupabase()
                  .from('tasks')
                  .update({ status: 'todo', completed_at: null })
                  .eq('id', item.sourceId)
                  .then(() => {
                    void qc.invalidateQueries({ queryKey: calendarKeys.all })
                    void qc.invalidateQueries({ queryKey: ['projects'] })
                  })
              },
            },
          })
        } catch {
          toast.show("Couldn't complete task.", 'error')
        } finally {
          setCompletingTaskIds((prev) => {
            const next = { ...prev }
            delete next[item.sourceId]
            return next
          })
        }
      }, 650)
    },
    [completingTaskIds, soundsEnabled, qc, toast],
  )

  const handleRefreshSync = useCallback(async () => {
    setSyncError(null)
    setIsSyncRefreshing(true)
    try {
      const res = await feed.refetch()
      if (res.error) throw res.error
      setLastSyncedMs(Date.now())
      setStaggerKey((k) => k + 1)
    } catch {
      setSyncError("Couldn't sync calendar right now.")
    } finally {
      setIsSyncRefreshing(false)
    }
  }, [feed])

  const heading = useMemo(() => {
    if (effectiveView === 'month') {
      return new Intl.DateTimeFormat('en-IN', {
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
      }).format(Date.UTC(+focus.slice(0, 4), +focus.slice(5, 7) - 1, 1))
    }
    if (effectiveView === 'day') return formatDateOnly(focus, { weekday: true })
    const wk = weekDays(focus)
    return `${formatDateOnly(wk[0]!)} – ${formatDateOnly(wk[6]!)}`
  }, [effectiveView, focus])

  const isEmpty = !feed.isPending && !feed.error && visible.length === 0 && hidden.size === 0
  const openNewEvent = (day?: DateOnly) =>
    setEditing({
      id: null,
      day: day ?? (focus < today && effectiveView !== 'month' ? today : focus),
    })

  return (
    <section aria-labelledby="calendar-title" className="space-y-4">
      <PageHeader
        id="calendar-title"
        eyebrow="Calendar"
        title={heading}
        titleTestId="calendar-heading"
        isEmpty={isEmpty}
        secondaryActions={
          <div className="flex items-center gap-2">
            {lastSyncedMs && !syncError ? (
              <span className="hidden text-caption text-muted sm:inline">
                {formatLastSynced(lastSyncedMs, nowTickMs)}
              </span>
            ) : null}
            <Button
              variant="secondary"
              loading={isSyncRefreshing}
              icon={<CalendarSync className="size-4" aria-hidden />}
              onClick={() => {
                setSyncing(true)
                void handleRefreshSync()
              }}
            >
              Sync
            </Button>
          </div>
        }
        createAction={{ label: 'New event', onClick: () => openNewEvent() }}
      />

      {syncError ? (
        <Alert tone="danger">
          {syncError}{' '}
          <button type="button" className="underline" onClick={() => void handleRefreshSync()}>
            Try again
          </button>
        </Alert>
      ) : null}

      {/* Shared toolbar: Cards | Calendar top-level pill (+ Month/Week/Day when Calendar), navigation & layer chips */}
      <div className="flex flex-wrap items-center gap-2">
        {/* Top-level Cards | Calendar switcher (sticky on phones) */}
        <div
          role="radiogroup"
          aria-label="Calendar mode"
          data-testid="calendar-mode-switcher"
          className="inline-flex items-center gap-1 rounded-full border border-border bg-surface p-1"
        >
          {(
            [
              { id: 'cards', label: 'Cards' },
              { id: 'calendar', label: 'Calendar' },
            ] as const
          ).map((opt) => {
            const active = topMode === opt.id
            return (
              <button
                key={opt.id}
                role="radio"
                type="button"
                aria-checked={active}
                onClick={() => chooseTopMode(opt.id)}
                className={`min-h-[36px] rounded-full px-3.5 py-1 text-body-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer ${
                  active ? 'nav-active text-text' : 'text-muted hover:text-text'
                }`}
              >
                {opt.label}
              </button>
            )
          })}
        </div>

        {/* Month | Week | Day sub-pills (visible only when Calendar mode is active) */}
        {topMode === 'calendar' ? (
          <div
            role="radiogroup"
            aria-label="Calendar grid view"
            data-testid="calendar-subview-switcher"
            className="flex gap-1.5"
          >
            {(['month', 'week', 'day'] as const).map((v) => (
              <button
                key={v}
                role="radio"
                type="button"
                aria-checked={calendarSubView === v}
                onClick={() => chooseSubView(v)}
                className={`min-h-[36px] rounded-full px-3.5 py-1 text-body-sm capitalize transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer ${
                  calendarSubView === v
                    ? 'nav-active text-text'
                    : 'border border-border text-muted hover:text-text'
                }`}
              >
                {v}
              </button>
            ))}
          </div>
        ) : null}

        {/* Prev / Today / Next (Calendar grid views only; Cards view has these in the sticky week strip) */}
        {topMode === 'calendar' ? (
          <div className="flex items-center gap-1" data-testid="calendar-header-nav">
            <button
              type="button"
              aria-label="Previous"
              onClick={() => step(-1)}
              className="grid size-9 place-items-center rounded-full text-muted hover:bg-hairline hover:text-text cursor-pointer"
            >
              <ChevronLeft className="size-4" aria-hidden />
            </button>
            <Button variant="secondary" size="sm" onClick={() => update({ date: null })}>
              Today
            </Button>
            <button
              type="button"
              aria-label="Next"
              onClick={() => step(1)}
              className="grid size-9 place-items-center rounded-full text-muted hover:bg-hairline hover:text-text cursor-pointer"
            >
              <ChevronRight className="size-4" aria-hidden />
            </button>
          </div>
        ) : null}

        {/* Layer filter chips */}
        <div className="flex flex-wrap gap-1.5 sm:ml-auto" role="group" aria-label="Layers">
          {LAYERS.map((l) => (
            <button
              key={l.id}
              type="button"
              aria-pressed={!hidden.has(l.id)}
              onClick={() => toggleLayer(l.id)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-caption transition-opacity cursor-pointer ${
                hidden.has(l.id)
                  ? 'border-hairline text-muted opacity-60'
                  : 'border-border text-text'
              }`}
            >
              <span aria-hidden className={`size-2 rounded-full ${dot[l.id]}`} />
              {l.label}
            </button>
          ))}
        </div>
      </div>

      {clashes.length ? (
        <div className="panel border-warning/40 p-3" data-testid="clash-banner">
          <button
            type="button"
            onClick={() => setShowClashes((v) => !v)}
            aria-expanded={showClashes}
            className="flex w-full items-center gap-2 text-left text-body-sm"
          >
            <AlertTriangle className="size-4 shrink-0 text-warning" aria-hidden />
            <span className="flex-1">
              {clashes.length} {clashes.length === 1 ? 'clash' : 'clashes'} in this view
            </span>
            <span className="text-caption text-muted">{showClashes ? 'Hide' : 'Show'}</span>
          </button>
          {showClashes ? (
            <ul className="mt-2 space-y-1 text-body-sm text-muted">
              {clashes.map((c) => (
                <li key={`${itemKey(c.a)}|${itemKey(c.b)}`}>
                  {formatDateOnly(c.day)}: <span className="text-text">{c.a.title}</span>{' '}
                  {c.kind === 'overlap'
                    ? 'overlaps'
                    : c.kind === 'exam'
                      ? 'is an exam on the day of'
                      : 'is within 24 hours of'}{' '}
                  <span className="text-text">{c.b.title}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {/* Main view body with 150ms crossfade */}
      <div
        key={effectiveView}
        className="fade-in transition-opacity duration-150 motion-reduce:transition-none"
      >
        {feed.error ? (
          <Alert tone="danger">
            Couldn&apos;t load the calendar.{' '}
            <button type="button" className="underline" onClick={() => void feed.refetch()}>
              Try again
            </button>
          </Alert>
        ) : isEmpty && effectiveView === 'cards' ? (
          <div className="panel">
            <EmptyState
              title="Nothing scheduled yet"
              primaryAction={
                <Button onClick={() => openNewEvent()}>Create your first event</Button>
              }
              secondaryAction={
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <Button
                    variant="secondary"
                    onClick={() => void navigate('/opportunities?view=hackathons')}
                  >
                    Browse hackathons
                  </Button>
                  <Button variant="secondary" onClick={() => setSyncing(true)}>
                    Connect Google Calendar
                  </Button>
                </div>
              }
            >
              Add an event, or save an opportunity with a deadline to see it here.
            </EmptyState>
          </div>
        ) : effectiveView === 'cards' ? (
          <CalendarCardsView
            items={visible}
            allItems={normalizedAll}
            focus={focus}
            today={today}
            tz={tz}
            weeksShown={weeksShown}
            onShowNextWeek={() => setWeeksShown((w) => w + 1)}
            onSelectDate={(d) => update({ date: d })}
            onStepWeek={(dir) => update({ date: addDays(focus, dir * 7) })}
            onGoToday={() => update({ date: null })}
            onOpenItem={openItem}
            onAddEventOnDate={(d) => openNewEvent(d)}
            onBrowseHackathons={() => void navigate('/opportunities?view=hackathons')}
            onCompleteTask={handleCompleteTaskInCards}
            completingTaskIds={completingTaskIds}
            staggerKey={staggerKey}
            isLoading={feed.isPending}
          />
        ) : feed.isPending ? (
          <PageSpinner label="Loading calendar" />
        ) : effectiveView === 'week' || effectiveView === 'day' ? (
          <TimeGrid
            days={days}
            items={visible}
            tz={tz}
            today={today}
            nowMinutes={nowMinutes}
            clashKeys={clashKeys}
            onOpen={openItem}
            onCreateAt={(day, minutes) => setEditing({ id: null, day, startMinutes: minutes })}
            onMove={(item, delta) =>
              move.mutate(
                {
                  id: item.sourceId,
                  startsAt: item.startsAt!,
                  endsAt: item.endsAt,
                  deltaMinutes: delta,
                },
                {
                  onSuccess: () => toast.show(`Moved "${item.title}"`, 'success'),
                  onError: () => toast.show("Couldn't move the event.", 'error'),
                },
              )
            }
          />
        ) : (
          <div className="panel overflow-hidden p-0" data-testid="calendar-month">
            <div className="grid grid-cols-7 border-b border-hairline">
              {WEEKDAYS.map((d) => (
                <div key={d} className="eyebrow px-2 py-2 text-center">
                  {d}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7">
              {days.map((d) => {
                const items = byDate.get(d) ?? []
                const outside = monthOf(d) !== monthOf(focus)
                const max = 3
                return (
                  <div
                    key={d}
                    data-date={d}
                    className={`group relative min-h-24 border-b border-l border-hairline p-1.5 first:border-l-0 sm:min-h-28 [&:nth-child(7n+1)]:border-l-0 ${outside ? 'opacity-45' : ''} ${d === today ? 'bg-primary/[0.07] shadow-[inset_0_0_0_1px_var(--color-primary-subtle)]' : isoWeekday(d) >= 6 ? 'bg-hairline/40' : ''}`}
                  >
                    <button
                      type="button"
                      onClick={() => setEditing({ id: null, day: d })}
                      aria-label={`Add an event on ${formatDateOnly(d)}`}
                      className={`mb-1 grid size-7 place-items-center rounded-full text-caption ${d === today ? 'btn-primary font-semibold shadow-[0_0_14px_-2px_var(--color-highlight)]' : 'text-muted hover:bg-hairline hover:text-text'}`}
                    >
                      {Number(d.slice(8))}
                    </button>
                    <ul className="space-y-1">
                      {items.slice(0, max).map((item) => (
                        <li key={`${itemKey(item)}:${d}`}>
                          <ItemChip
                            item={item}
                            tz={tz}
                            onOpen={openItem}
                            clash={clashKeys.has(itemKey(item))}
                          />
                        </li>
                      ))}
                      {items.length > max ? (
                        <li>
                          <button
                            type="button"
                            className="px-1 text-caption text-muted hover:text-text"
                            onClick={() => update({ view: 'cards', date: d })}
                          >
                            +{items.length - max} more
                          </button>
                        </li>
                      ) : null}
                    </ul>
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </div>

      <SyncDialog open={syncing} onOpenChange={setSyncing} />

      {editing && (!editing.id || editEvent.data) ? (
        <EventDialog
          key={editing.id ?? `new-${editing.day}`}
          open
          onOpenChange={(open) => {
            if (open) return
            setEditing(null)
            if (params.has('new')) {
              const next = new URLSearchParams(params)
              next.delete('new')
              setParams(next, { replace: true })
            }
          }}
          event={editing.id ? (editEvent.data ?? null) : null}
          day={editing.day}
          viewerTz={tz}
          startMinutes={editing.startMinutes ?? null}
          occurrence={editing.occurrence ?? null}
          others={normalizedAll.filter((i) => i.sourceType === 'event' && !i.allDay)}
        />
      ) : null}
    </section>
  )
}

function ItemChip({
  item,
  tz,
  onOpen,
  clash = false,
}: {
  item: FeedItem
  tz: string
  onOpen: (i: FeedItem) => void
  clash?: boolean
}) {
  const layer = layerOf(item)
  const time = itemTime(item, tz)
  return (
    <button
      type="button"
      onClick={() => onOpen(item)}
      title={item.title}
      data-testid="calendar-item"
      className={`flex w-full items-center gap-1 truncate rounded-md border px-1.5 py-0.5 text-left text-[11px] leading-4 hover:brightness-125 ${tone[layer]}`}
    >
      {clash ? <AlertTriangle className="size-3 shrink-0 text-warning" aria-label="Clash" /> : null}
      {time ? <span className="shrink-0 text-muted">{time}</span> : null}
      {item.rrule ? <Repeat className="size-2.5 shrink-0" aria-label="Repeats" /> : null}
      {item.visibility === 'private' ? (
        <Lock className="size-2.5 shrink-0" aria-label="Private" />
      ) : null}
      <span className="truncate">{item.title}</span>
    </button>
  )
}

/** Minutes since local midnight in the viewer's zone, refreshed every minute (the "now" line). */
function useNowMinutes(tz: string): number {
  const read = () => {
    const local = utcIsoToZonedLocal(new Date().toISOString(), tz)
    return Number(local.slice(11, 13)) * 60 + Number(local.slice(14, 16))
  }
  const [minutes, setMinutes] = useState(read)
  useEffect(() => {
    const t = window.setInterval(() => setMinutes(read()), 60_000)
    return () => window.clearInterval(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tz])
  return minutes
}

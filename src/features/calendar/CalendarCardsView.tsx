import {
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Plus,
  Sparkles,
} from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useEffect, useMemo, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Skeleton } from '@/components/ui/Skeleton'
import { TaskCheckbox } from '@/components/ui/TaskCheckbox'
import { formatDateOnly, utcIsoToZonedLocal, zonedLocalToUtcIso, type DateOnly } from '@/lib/dates'
import {
  addDays,
  addMonths,
  daysBetween,
  groupByDate,
  itemDates,
  itemKey,
  itemTime,
  layerOf,
  monthGrid,
  monthOf,
  weekDays,
  type ExtendedFeedItem,
  type Layer,
} from './model'

const WEEKDAYS_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

const LAYER_DOT: Record<Layer, string> = {
  shared: 'bg-primary',
  personal: 'bg-rose',
  deadlines: 'bg-highlight',
  tasks: 'bg-info',
  projects: 'bg-accent',
}

function typeLabelOf(item: ExtendedFeedItem): 'Event' | 'Deadline' | 'Task' | 'Project' {
  if (item.sourceType === 'opportunity_date' || item.kind === 'deadline') return 'Deadline'
  if (item.sourceType === 'task' || item.sourceType === 'checklist_item') return 'Task'
  if (item.sourceType === 'project_end') return 'Project'
  return 'Event'
}

function isDeadlineItem(item: ExtendedFeedItem): boolean {
  return (
    item.sourceType === 'opportunity_date' ||
    item.sourceType === 'project_end' ||
    item.kind === 'deadline'
  )
}

function itemInstantMs(item: ExtendedFeedItem, viewerTz: string): number {
  if (!item.allDay && item.startsAt) return Date.parse(item.startsAt)
  const d = item.occurrence ?? item.startDate
  if (!d) return Number.POSITIVE_INFINITY
  // Deadlines end at end-of-day (23:59), all-day events start at 09:00 local for countdown
  const time = isDeadlineItem(item) ? '23:59' : '09:00'
  return Date.parse(zonedLocalToUtcIso(`${d}T${time}`, viewerTz))
}

function formatCountdown(
  targetMs: number,
  nowMs: number,
  isDeadline: boolean,
): {
  text: string
  urgent: boolean
} {
  const diffMs = targetMs - nowMs
  const verb = isDeadline ? 'Closes' : 'Starts'
  if (diffMs <= 0) {
    return { text: isDeadline ? 'Closing now' : 'Happening now', urgent: true }
  }
  const totalMins = Math.max(1, Math.round(diffMs / 60_000))
  const hours = Math.floor(totalMins / 60)
  const mins = totalMins % 60
  if (hours < 24) {
    const label = hours === 0 ? `${mins}m` : mins === 0 ? `${hours}h` : `${hours}h ${mins}m`
    return { text: `${verb} in ${label}`, urgent: true }
  }
  const days = Math.ceil(diffMs / 86_400_000)
  return { text: `${verb} in ${days}d`, urgent: false }
}

function allDayBadgeText(item: ExtendedFeedItem, targetDate: DateOnly, viewerTz: string): string {
  const dates = itemDates(item, viewerTz)
  if (dates.length > 1) {
    const idx = dates.indexOf(targetDate)
    return `Day ${idx >= 0 ? idx + 1 : 1} of ${dates.length}`
  }
  return 'All day'
}

type UpNextTimed = {
  kind: 'timed'
  item: ExtendedFeedItem
  atMs: number
  isDeadline: boolean
  localDate: DateOnly
}

type UpNextState =
  | { primary: UpNextTimed; nextTimed: null }
  | {
      primary: { kind: 'allDay'; item: ExtendedFeedItem; targetDate: DateOnly; badge: string }
      nextTimed: UpNextTimed | null
    }

function formatShortDayHeader(d: DateOnly, today: DateOnly): string {
  const diff = daysBetween(today, d)
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Tomorrow'
  return formatDateOnly(d, { weekday: true }).replace(/,?\s*\d{4}$/, '')
}

function formatCompactDate(d: DateOnly): string {
  return formatDateOnly(d, { weekday: true }).replace(/,?\s*\d{4}$/, '')
}

export interface CalendarCardsViewProps {
  items: ExtendedFeedItem[]
  allItems: ExtendedFeedItem[]
  focus: DateOnly
  today: DateOnly
  tz: string
  weeksShown: number
  onShowNextWeek: () => void
  onSelectDate: (d: DateOnly) => void
  onStepWeek: (dir: 1 | -1) => void
  onGoToday: () => void
  onOpenItem: (item: ExtendedFeedItem) => void
  onAddEventOnDate: (d: DateOnly) => void
  onBrowseHackathons: () => void
  onCompleteTask: (item: ExtendedFeedItem, originEl: HTMLButtonElement | null) => void
  completingTaskIds: Record<string, boolean>
  staggerKey: number
  isLoading: boolean
}

export function CalendarCardsView({
  items,
  allItems,
  focus,
  today,
  tz,
  weeksShown,
  onShowNextWeek,
  onSelectDate,
  onStepWeek,
  onGoToday,
  onOpenItem,
  onAddEventOnDate,
  onBrowseHackathons,
  onCompleteTask,
  completingTaskIds,
  staggerKey,
  isLoading,
}: CalendarCardsViewProps) {
  const reducedMotion = useReducedMotion()
  const [nowMs, setNowMs] = useState(() => Date.now())
  const [earlierExpanded, setEarlierExpanded] = useState(false)
  const [googlePreview, setGooglePreview] = useState<ExtendedFeedItem | null>(null)
  const [miniMonth, setMiniMonth] = useState(() => monthOf(focus))

  // Live 1-minute countdown ticker
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 60_000)
    return () => window.clearInterval(id)
  }, [])

  const currentWeekDays = useMemo(() => weekDays(focus), [focus])
  const weekStart = currentWeekDays[0]!

  // Dates displayed in the visible weeks (starting from weekStart, weeksShown * 7 days)
  const visibleDays = useMemo(
    () => Array.from({ length: weeksShown * 7 }, (_, i) => addDays(weekStart, i)),
    [weekStart, weeksShown],
  )

  const byDate = useMemo(() => groupByDate(items, tz), [items, tz])
  const allByDate = useMemo(() => groupByDate(allItems, tz), [allItems, tz])

  // "Up next" hero item:
  // - Prefer the next upcoming timed event or deadline.
  // - If the only items today are all-day, show the all-day event (with "All day" or "Day X of Y",
  //   never "Starts in ..."), plus the next upcoming timed event/deadline below it.
  const upNext = useMemo<UpNextState | null>(() => {
    const timedCandidates: UpNextTimed[] = items
      .filter((item) => (!item.allDay && Boolean(item.startsAt)) || isDeadlineItem(item))
      .map((item) => {
        const isDeadline = isDeadlineItem(item)
        const localDate: DateOnly =
          !item.allDay && item.startsAt
            ? utcIsoToZonedLocal(item.startsAt, tz).slice(0, 10)
            : (item.occurrence ?? item.startDate ?? today)
        return {
          kind: 'timed' as const,
          item,
          atMs: itemInstantMs(item, tz),
          isDeadline,
          localDate,
        }
      })
      .filter((c) => Number.isFinite(c.atMs) && c.atMs >= nowMs - 30 * 60_000)
      .sort((a, b) => a.atMs - b.atMs)

    const nextTimed = timedCandidates[0] ?? null
    const allDayToday = items.filter(
      (item) => item.allDay && !isDeadlineItem(item) && itemDates(item, tz).includes(today),
    )

    if (nextTimed && nextTimed.localDate === today) {
      return { primary: nextTimed, nextTimed: null }
    }

    if (allDayToday[0]) {
      const item = allDayToday[0]
      return {
        primary: {
          kind: 'allDay',
          item,
          targetDate: today,
          badge: allDayBadgeText(item, today, tz),
        },
        nextTimed,
      }
    }

    if (nextTimed) {
      return { primary: nextTimed, nextTimed: null }
    }

    const futureAllDay = items
      .filter((item) => item.allDay && !isDeadlineItem(item))
      .map((item) => {
        const firstFuture = itemDates(item, tz).find((d) => d >= today) ?? null
        return firstFuture ? { item, targetDate: firstFuture } : null
      })
      .filter((entry): entry is { item: ExtendedFeedItem; targetDate: DateOnly } => entry !== null)
      .sort((a, b) => a.targetDate.localeCompare(b.targetDate))

    if (futureAllDay[0]) {
      const { item, targetDate } = futureAllDay[0]
      return {
        primary: {
          kind: 'allDay',
          item,
          targetDate,
          badge: allDayBadgeText(item, targetDate, tz),
        },
        nextTimed: null,
      }
    }

    return null
  }, [items, tz, nowMs, today])

  // "Closing soon" right-rail card: next 3 hackathon & project deadlines
  const closingSoon = useMemo(() => {
    return allItems
      .filter((item) => isDeadlineItem(item))
      .map((item) => ({ item, atMs: itemInstantMs(item, tz) }))
      .filter(({ atMs }) => Number.isFinite(atMs) && atMs >= nowMs)
      .sort((a, b) => a.atMs - b.atMs)
      .slice(0, 3)
  }, [allItems, tz, nowMs])

  // Split visibleDays into "Earlier this week" (< today when viewing current week) and main days
  const { earlierDays, mainDays } = useMemo(() => {
    const isViewingCurrentWeek = weekStart <= today && addDays(weekStart, 6) >= today
    if (!isViewingCurrentWeek) return { earlierDays: [] as DateOnly[], mainDays: visibleDays }
    const earlier = visibleDays.filter((d) => d < today)
    const main = visibleDays.filter((d) => d >= today)
    return { earlierDays: earlier, mainDays: main }
  }, [visibleDays, weekStart, today])

  const earlierItems = useMemo(() => {
    const out: { day: DateOnly; item: ExtendedFeedItem }[] = []
    for (const d of earlierDays) {
      for (const it of byDate.get(d) ?? []) {
        out.push({ day: d, item: it as ExtendedFeedItem })
      }
    }
    return out
  }, [earlierDays, byDate])

  // Group consecutive empty days in mainDays so they collapse into one muted line
  const groupedBlocks = useMemo(() => {
    type Block =
      | { kind: 'day'; day: DateOnly; items: ExtendedFeedItem[] }
      | { kind: 'empty'; from: DateOnly; to: DateOnly }
    const blocks: Block[] = []
    for (const d of mainDays) {
      const dayItems = (byDate.get(d) ?? []) as ExtendedFeedItem[]
      if (dayItems.length > 0) {
        blocks.push({ kind: 'day', day: d, items: dayItems })
      } else {
        const last = blocks[blocks.length - 1]
        if (last && last.kind === 'empty') {
          last.to = d
        } else {
          blocks.push({ kind: 'empty', from: d, to: d })
        }
      }
    }
    return blocks
  }, [mainDays, byDate])

  const miniMonthGrid = useMemo(() => monthGrid(miniMonth), [miniMonth])
  const miniMonthLabel = useMemo(
    () =>
      new Intl.DateTimeFormat('en-IN', {
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
      }).format(Date.UTC(+miniMonth.slice(0, 4), +miniMonth.slice(5, 7) - 1, 1)),
    [miniMonth],
  )

  const handleRowOpen = (item: ExtendedFeedItem) => {
    if (item.externalSource === 'google') {
      setGooglePreview(item)
      return
    }
    onOpenItem(item)
  }

  const jumpToDay = (d: DateOnly) => {
    onSelectDate(d)
    setMiniMonth(monthOf(d))
    requestAnimationFrame(() => {
      const el = document.getElementById(`day-card-${d}`)
      if (el) {
        el.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' })
      }
    })
  }

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_296px]">
        <div className="space-y-4">
          <div className="panel flex gap-2 p-3">
            {Array.from({ length: 7 }).map((_, i) => (
              <Skeleton key={i} className="h-14 flex-1 rounded-xl" />
            ))}
          </div>
          <div className="panel space-y-3 p-5">
            <Skeleton className="h-4 w-20" />
            <Skeleton className="h-6 w-2/3" />
            <Skeleton className="h-4 w-1/3" />
          </div>
          <div className="panel space-y-3 p-5">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-11 w-full" />
            <Skeleton className="h-11 w-full" />
          </div>
        </div>
        <div className="hidden space-y-4 lg:block">
          <div className="panel p-4">
            <Skeleton className="h-48 w-full" />
          </div>
          <div className="panel space-y-2.5 p-4">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        </div>
      </div>
    )
  }

  return (
    <div
      data-testid="calendar-agenda"
      className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_296px]"
    >
      {/* Left column: Sticky week strip + Up next + Day cards */}
      <div className="min-w-0 space-y-4">
        {/* 1. Sticky Week Strip */}
        <div
          data-testid="calendar-week-strip"
          className="sticky top-14 z-20 -mx-1 rounded-2xl border border-border bg-bg/95 px-2.5 py-2 backdrop-blur-sm lg:top-16"
        >
          <div className="mb-2 flex items-center justify-between gap-2 px-1">
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Previous week"
                onClick={() => onStepWeek(-1)}
                className="inline-flex size-9 items-center justify-center rounded-full text-muted transition-colors hover:bg-hairline hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
              >
                <ChevronLeft className="size-4" aria-hidden />
              </button>
              <button
                type="button"
                onClick={onGoToday}
                className="rounded-full border border-border bg-surface px-3 py-1 text-caption font-medium text-text transition-colors hover:bg-surface-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
              >
                Today
              </button>
              <button
                type="button"
                aria-label="Next week"
                onClick={() => onStepWeek(1)}
                className="inline-flex size-9 items-center justify-center rounded-full text-muted transition-colors hover:bg-hairline hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
              >
                <ChevronRight className="size-4" aria-hidden />
              </button>
            </div>
            <span className="text-caption text-muted">
              {formatDateOnly(currentWeekDays[0]!)} – {formatDateOnly(currentWeekDays[6]!)}
            </span>
          </div>

          <div className="grid grid-cols-7 gap-1">
            {currentWeekDays.map((d, idx) => {
              const isToday = d === today
              const isSelected = d === focus
              const dayItems = (byDate.get(d) ?? []) as ExtendedFeedItem[]
              const layers = Array.from(new Set(dayItems.map((it) => layerOf(it)))).slice(0, 3)

              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => jumpToDay(d)}
                  aria-current={isToday ? 'date' : undefined}
                  className={`flex min-h-[54px] flex-col items-center justify-center gap-1 rounded-xl px-1 py-1.5 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer ${
                    isToday
                      ? 'bg-btn-primary/15 text-warning border border-btn-primary/35'
                      : isSelected
                        ? 'bg-surface-raised text-text border border-border'
                        : 'text-muted hover:bg-surface hover:text-text border border-transparent'
                  }`}
                >
                  <span className="text-[11px] font-medium leading-none">
                    {WEEKDAYS_SHORT[idx]}
                  </span>
                  <span
                    className={`text-body-sm font-semibold leading-none ${isToday ? 'text-warning' : 'text-text'}`}
                  >
                    {Number(d.slice(8))}
                  </span>
                  <span className="sr-only">
                    {`, ${formatDateOnly(d)}, ${dayItems.length} ${dayItems.length === 1 ? 'item' : 'items'}`}
                  </span>
                  <span className="flex h-1.5 items-center gap-0.5" aria-hidden="true">
                    {layers.map((l) => (
                      <span key={l} className={`size-1.5 rounded-full ${LAYER_DOT[l]}`} />
                    ))}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        {/* 2. Up next hero card */}
        <section
          aria-labelledby="up-next-title"
          data-testid="calendar-up-next"
          className="panel p-5"
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <span id="up-next-title" className="eyebrow">
              Up next
            </span>
            {upNext ? (
              upNext.primary.kind === 'timed' ? (
                <span
                  data-testid="up-next-badge"
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-caption font-semibold ${
                    formatCountdown(upNext.primary.atMs, nowMs, upNext.primary.isDeadline).urgent
                      ? 'bg-btn-primary/15 text-warning'
                      : 'bg-surface-raised text-muted'
                  }`}
                >
                  <Clock className="size-3.5" aria-hidden />
                  {formatCountdown(upNext.primary.atMs, nowMs, upNext.primary.isDeadline).text}
                </span>
              ) : (
                <span
                  data-testid="up-next-badge"
                  className="inline-flex items-center gap-1.5 rounded-full bg-surface-raised px-2.5 py-0.5 text-caption font-semibold text-text"
                >
                  <Calendar className="size-3.5 text-muted" aria-hidden />
                  {upNext.primary.badge}
                </span>
              )
            ) : null}
          </div>

          {upNext ? (
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => handleRowOpen(upNext.primary.item)}
                className="flex min-h-[44px] w-full flex-col gap-1 rounded-xl text-left transition-colors hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-h3 font-semibold text-text">
                    {upNext.primary.item.title}
                  </span>
                  <span className="rounded-md bg-surface-raised px-2 py-0.5 text-[11px] font-medium text-muted">
                    {typeLabelOf(upNext.primary.item)}
                  </span>
                  {upNext.primary.item.externalSource === 'google' ? (
                    <span className="rounded-md border border-border px-1.5 py-0.5 text-[11px] font-medium text-muted">
                      Google
                    </span>
                  ) : null}
                </div>
                <p className="text-body-sm text-muted">
                  {upNext.primary.kind === 'allDay'
                    ? `${formatShortDayHeader(upNext.primary.targetDate, today)} · All day`
                    : `${formatShortDayHeader(upNext.primary.localDate, today)} · ${itemTime(upNext.primary.item, tz) ?? 'All day'}`}
                </p>
              </button>

              {upNext.nextTimed ? (
                <button
                  type="button"
                  onClick={() => handleRowOpen(upNext.nextTimed!.item)}
                  data-testid="up-next-secondary"
                  className="flex w-full items-center justify-between gap-2 border-t border-hairline pt-2 text-left text-caption text-muted transition-colors hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
                >
                  <span className="truncate">
                    Next:{' '}
                    <span className="font-medium text-text">{upNext.nextTimed.item.title}</span>
                  </span>
                  <span className="shrink-0 tabular-nums">
                    {
                      formatCountdown(upNext.nextTimed.atMs, nowMs, upNext.nextTimed.isDeadline)
                        .text
                    }
                  </span>
                </button>
              ) : null}
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <p className="text-body-sm text-muted">Nothing upcoming in this range.</p>
              <div className="flex flex-wrap items-center gap-2">
                <Button size="sm" variant="secondary" onClick={() => onAddEventOnDate(today)}>
                  New event
                </Button>
                <Button size="sm" variant="secondary" onClick={onBrowseHackathons}>
                  Browse hackathons
                </Button>
              </div>
            </div>
          )}
        </section>

        {/* 3a. Collapsed "Earlier this week" past items */}
        {earlierItems.length > 0 ? (
          <section aria-label="Earlier this week" className="space-y-2">
            <button
              type="button"
              onClick={() => setEarlierExpanded((v) => !v)}
              aria-expanded={earlierExpanded}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-1 text-caption font-medium text-muted transition-colors hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
            >
              {earlierExpanded ? (
                <ChevronDown className="size-3.5" aria-hidden />
              ) : (
                <ChevronRight className="size-3.5" aria-hidden />
              )}
              <span className="eyebrow">Earlier this week · {earlierItems.length}</span>
            </button>
            <AnimatePresence initial={false}>
              {earlierExpanded ? (
                <motion.div
                  initial={reducedMotion ? false : { opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={
                    reducedMotion
                      ? { opacity: 0, transition: { duration: 0.1 } }
                      : { opacity: 0, height: 0, transition: { duration: 0.2 } }
                  }
                  className="overflow-hidden"
                >
                  <ul className="panel divide-y divide-hairline overflow-hidden p-0">
                    {earlierItems.map(({ day, item }) => (
                      <DayItemRow
                        key={`earlier-${itemKey(item)}-${day}`}
                        day={day}
                        item={item}
                        tz={tz}
                        nowMs={nowMs}
                        onOpen={handleRowOpen}
                        onCompleteTask={onCompleteTask}
                        isCompleting={Boolean(completingTaskIds[item.sourceId])}
                      />
                    ))}
                  </ul>
                </motion.div>
              ) : null}
            </AnimatePresence>
          </section>
        ) : null}

        {/* 3b. Day Cards */}
        <div key={staggerKey} className="space-y-3" data-testid="calendar-day-cards">
          {groupedBlocks.map((block, idx) => {
            if (block.kind === 'empty') {
              const label =
                block.from === block.to
                  ? `Nothing on ${formatCompactDate(block.from)}`
                  : `Nothing from ${formatCompactDate(block.from)} to ${formatCompactDate(block.to)}`
              return (
                <div
                  key={`empty-${block.from}-${block.to}`}
                  id={`day-card-${block.from}`}
                  className="flex items-center justify-between gap-2 px-2 py-1.5 text-caption text-muted"
                >
                  <span>{label}</span>
                  <button
                    type="button"
                    onClick={() => onAddEventOnDate(block.from)}
                    aria-label={`Add event on ${formatDateOnly(block.from)}`}
                    className="inline-flex size-8 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface-raised hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
                  >
                    <Plus className="size-3.5" aria-hidden />
                  </button>
                </div>
              )
            }

            const dayLabel = formatShortDayHeader(block.day, today)
            const delay = reducedMotion ? 0 : Math.min(idx * 0.06, 0.36)

            return (
              <motion.section
                key={block.day}
                id={`day-card-${block.day}`}
                aria-labelledby={`day-heading-${block.day}`}
                initial={reducedMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: reducedMotion ? 0 : 0.2, delay, ease: 'easeOut' }}
                className="panel overflow-hidden p-0 scroll-mt-36"
                data-testid={`day-card-${block.day}`}
              >
                <div className="flex items-center justify-between gap-2 border-b border-hairline px-4 py-2.5">
                  <div className="flex items-center gap-2">
                    <h2
                      id={`day-heading-${block.day}`}
                      className={`text-body-sm font-semibold ${
                        block.day === today ? 'text-warning' : 'text-text'
                      }`}
                    >
                      {dayLabel}
                    </h2>
                    <span className="text-caption text-muted">
                      {block.items.length} {block.items.length === 1 ? 'item' : 'items'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onAddEventOnDate(block.day)}
                    aria-label={`Add event on ${formatDateOnly(block.day)}`}
                    className="inline-flex size-11 -mr-2 items-center justify-center rounded-full text-muted transition-colors hover:bg-hairline hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
                  >
                    <Plus className="size-4" aria-hidden />
                  </button>
                </div>

                <ul className="divide-y divide-hairline">
                  {block.items.map((item) => (
                    <DayItemRow
                      key={`${itemKey(item)}-${block.day}`}
                      day={block.day}
                      item={item}
                      tz={tz}
                      nowMs={nowMs}
                      onOpen={handleRowOpen}
                      onCompleteTask={onCompleteTask}
                      isCompleting={Boolean(completingTaskIds[item.sourceId])}
                    />
                  ))}
                </ul>
              </motion.section>
            )
          })}
        </div>

        {/* Show next week button (no endless scroll) */}
        <div className="flex justify-center pt-1">
          <Button variant="secondary" size="md" onClick={onShowNextWeek}>
            Show next week
          </Button>
        </div>
      </div>

      {/* Right sticky rail on desktop (>= 1024px): Mini-month + Closing soon */}
      <aside className="hidden space-y-4 lg:sticky lg:top-20 lg:block">
        {/* Mini-month */}
        <section aria-label="Jump to date" className="panel p-4" data-testid="calendar-mini-month">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-body-sm font-semibold text-text">{miniMonthLabel}</h2>
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                aria-label="Previous month"
                onClick={() => setMiniMonth((m) => addMonths(m, -1))}
                className="inline-flex size-8 items-center justify-center rounded-full text-muted hover:bg-hairline hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
              >
                <ChevronLeft className="size-4" aria-hidden />
              </button>
              <button
                type="button"
                aria-label="Next month"
                onClick={() => setMiniMonth((m) => addMonths(m, 1))}
                className="inline-flex size-8 items-center justify-center rounded-full text-muted hover:bg-hairline hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
              >
                <ChevronRight className="size-4" aria-hidden />
              </button>
            </div>
          </div>

          <div className="mb-1 grid grid-cols-7 text-center text-[10px] font-medium text-muted">
            {WEEKDAYS_SHORT.map((w) => (
              <span key={w}>{w.slice(0, 1)}</span>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-0.5">
            {miniMonthGrid.map((d) => {
              const outside = monthOf(d) !== miniMonth
              const isToday = d === today
              const isSelected = d === focus
              const hasItems = (allByDate.get(d)?.length ?? 0) > 0
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => jumpToDay(d)}
                  aria-label={formatDateOnly(d, { weekday: true })}
                  className={`relative flex size-8 flex-col items-center justify-center rounded-full text-caption transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer ${
                    isToday
                      ? 'bg-btn-primary font-semibold text-on-btn-primary'
                      : isSelected
                        ? 'bg-surface-raised font-semibold text-text'
                        : outside
                          ? 'text-muted hover:bg-hairline'
                          : 'text-text hover:bg-hairline'
                  }`}
                >
                  <span>{Number(d.slice(8))}</span>
                  {hasItems && !isToday ? (
                    <span
                      aria-hidden="true"
                      className="absolute bottom-1 size-1 rounded-full bg-btn-primary"
                    />
                  ) : null}
                </button>
              )
            })}
          </div>
        </section>

        {/* Closing soon card (next 3 hackathon & project deadlines) */}
        <section
          aria-labelledby="closing-soon-title"
          className="panel space-y-3 p-4"
          data-testid="calendar-closing-soon"
        >
          <div className="flex items-center gap-2">
            <Sparkles className="size-4 text-warning" aria-hidden />
            <h2 id="closing-soon-title" className="text-body-sm font-semibold text-text">
              Closing soon
            </h2>
          </div>

          {closingSoon.length === 0 ? (
            <p className="text-caption text-muted">No upcoming deadlines tracked yet.</p>
          ) : (
            <ul className="divide-y divide-hairline">
              {closingSoon.map(({ item, atMs }) => {
                const cd = formatCountdown(atMs, nowMs, true)
                return (
                  <li key={itemKey(item)} className="py-2 first:pt-0 last:pb-0">
                    <button
                      type="button"
                      onClick={() => handleRowOpen(item)}
                      className="flex min-h-[44px] w-full flex-col justify-center gap-0.5 rounded-lg text-left transition-colors hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
                    >
                      <span className="truncate text-body-sm font-medium text-text">
                        {item.title}
                      </span>
                      <span
                        className={`text-caption ${
                          cd.urgent ? 'font-semibold text-warning' : 'text-muted'
                        }`}
                      >
                        {cd.urgent
                          ? cd.text
                          : formatDateOnly(item.occurrence ?? item.startDate ?? today)}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      </aside>

      {/* Read-only Google event detail dialog */}
      <Dialog
        open={googlePreview !== null}
        onOpenChange={(o) => {
          if (!o) setGooglePreview(null)
        }}
        title={googlePreview?.title ?? 'Google Calendar event'}
        description="Synced from Google Calendar (read-only)."
        footer={
          <>
            <Button variant="secondary" onClick={() => setGooglePreview(null)}>
              Close
            </Button>
            <a
              href={googlePreview?.externalUrl || 'https://calendar.google.com'}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-11 min-h-[44px] items-center justify-center gap-2 rounded-xl bg-btn-primary px-5 text-body-sm font-semibold text-on-btn-primary hover:bg-btn-primary-hover"
            >
              <ExternalLink className="size-4" aria-hidden />
              Edit in Google Calendar
            </a>
          </>
        }
      >
        {googlePreview ? (
          <div className="space-y-2 text-body-sm text-muted">
            <p className="flex items-center gap-2">
              <Calendar className="size-4 shrink-0" aria-hidden />
              <span>
                {googlePreview.allDay
                  ? `${formatDateOnly(googlePreview.startDate ?? today)} · All day`
                  : googlePreview.startsAt
                    ? `${formatDateOnly(utcIsoToZonedLocal(googlePreview.startsAt, tz).slice(0, 10))} · ${itemTime(googlePreview, tz)}`
                    : 'Scheduled event'}
              </span>
            </p>
            <p className="text-caption text-muted">
              Changes made in Google Calendar will appear here on the next sync.
            </p>
          </div>
        ) : null}
      </Dialog>
    </div>
  )
}

function DayItemRow({
  day,
  item,
  tz,
  nowMs,
  onOpen,
  onCompleteTask,
  isCompleting,
}: {
  day: DateOnly
  item: ExtendedFeedItem
  tz: string
  nowMs: number
  onOpen: (item: ExtendedFeedItem) => void
  onCompleteTask: (item: ExtendedFeedItem, originEl: HTMLButtonElement | null) => void
  isCompleting: boolean
}) {
  const layer = layerOf(item)
  const time = itemTime(item, tz)
  const typeLabel = typeLabelOf(item)
  const deadline = isDeadlineItem(item)
  const atMs = itemInstantMs(item, tz)
  const countdown = deadline ? formatCountdown(atMs, nowMs, true) : null

  // Multi-day indicator ("Day 2 of 3")
  const spanDates = itemDates(item, tz)
  const multiDayLabel =
    spanDates.length > 1
      ? `Day ${Math.max(1, spanDates.indexOf(day) + 1)} of ${spanDates.length}`
      : null

  return (
    <li
      className={`flex min-h-[52px] items-center gap-2 px-4 py-1.5 transition-colors hover:bg-hairline ${
        isCompleting ? 'task-row-sweep opacity-60' : ''
      }`}
    >
      {item.sourceType === 'task' ? (
        <TaskCheckbox
          checked={isCompleting}
          taskTitle={item.title}
          onToggle={(_next, el) => onCompleteTask(item, el)}
        />
      ) : (
        <div className="flex w-16 shrink-0 items-center gap-2">
          <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${LAYER_DOT[layer]}`} />
          <span className="text-caption text-muted tabular-nums">{time ?? 'All day'}</span>
        </div>
      )}

      <button
        type="button"
        onClick={() => onOpen(item)}
        data-testid="calendar-item"
        className="flex min-h-[44px] min-w-0 flex-1 flex-wrap items-center justify-between gap-2 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
      >
        <span className="min-w-0 flex-1">
          <span
            className={`block truncate text-body-sm font-medium ${
              isCompleting ? 'task-strike-line text-muted' : 'text-text'
            }`}
          >
            {item.title}
          </span>
          <span className="flex flex-wrap items-center gap-1.5 text-caption text-muted">
            <span>{typeLabel}</span>
            {multiDayLabel ? (
              <>
                <span aria-hidden="true">·</span>
                <span>{multiDayLabel}</span>
              </>
            ) : null}
            <span aria-hidden="true">·</span>
            <span>{item.externalSource === 'google' ? 'Google' : 'Luna'}</span>
          </span>
        </span>

        <span className="flex shrink-0 items-center gap-2">
          {item.externalSource === 'google' ? (
            <span className="rounded-md border border-border bg-surface-raised px-1.5 py-0.5 text-[11px] font-medium text-muted">
              Google
            </span>
          ) : null}
          {deadline && countdown ? (
            <span
              className={`text-caption ${
                countdown.urgent ? 'font-semibold text-warning' : 'text-muted'
              }`}
            >
              {countdown.urgent ? countdown.text : formatDateOnly(day)}
            </span>
          ) : null}
        </span>
      </button>
    </li>
  )
}

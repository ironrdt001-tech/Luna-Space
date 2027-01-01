import {
  Bookmark,
  BookmarkCheck,
  Check,
  Clock,
  ExternalLink,
  Info,
  MapPin,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Tag,
  Trash2,
  Trophy,
  Wifi,
  X,
} from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { EmptyState } from '@/components/patterns/EmptyState'
import { Alert } from '@/components/ui/Card'
import { CustomSelect } from '@/components/ui/CustomSelect'
import {
  DROPDOWN_CLOSE_DURATION,
  DROPDOWN_EASE,
  DROPDOWN_OPEN_DURATION,
} from '@/components/ui/staggered-variants'
import { SkeletonList } from '@/components/ui/Skeleton'
import {
  HACKATHON_CATEGORIES,
  HACKATHON_PLATFORMS,
  type HackathonCategory,
  type HackathonFeeType,
  type HackathonMode,
  type HackathonPlatform,
  type HackathonWithHistory,
} from '@/lib/local-backend'
import { daysUntilDeadline, formatRelativeTime, useHackathonsFeed } from './useHackathonsFeed'

type SegmentTab = 'discover' | 'applied' | 'history'
type SortOption = 'closing_soon' | 'newest' | 'prize'

interface FilterValues {
  platform: HackathonPlatform | ''
  city: string
  university: string
  mode: HackathonMode | 'all'
  fee: HackathonFeeType | 'all'
  universityOnly: boolean
}

const DEFAULT_FILTERS: FilterValues = {
  platform: '',
  city: '',
  university: '',
  mode: 'all',
  fee: 'all',
  universityOnly: false,
}

const MODE_LABELS: Record<HackathonMode, string> = {
  online: 'Online',
  offline: 'Offline',
  hybrid: 'Hybrid',
}

function parsePrizeValue(prizePool?: string): number {
  if (!prizePool) return 0
  const numeric = Number(prizePool.replace(/[^0-9.]/g, ''))
  if (Number.isNaN(numeric)) return 0
  return prizePool.includes('$') ? numeric * 85 : numeric
}

function formatCountdown(days: number): { label: string; urgent: boolean } {
  if (days < 0) return { label: 'Closed', urgent: false }
  if (days === 0) return { label: 'Closes today', urgent: true }
  if (days === 1) return { label: 'Closes in 1 day', urgent: true }
  return { label: `Closes in ${days} days`, urgent: false }
}

export function IndiaHackathonsView({ embedded = false }: { embedded?: boolean }) {
  const reducedMotion = useReducedMotion()
  const { query, refresh, trackClick, toggleApplied, clearHistoryItem } = useHackathonsFeed()

  const [tab, setTab] = useState<SegmentTab>('discover')
  const [search, setSearch] = useState('')
  const [closingTodayOnly, setClosingTodayOnly] = useState(false)
  const [sort, setSort] = useState<SortOption>('closing_soon')
  const [category, setCategory] = useState<HackathonCategory | 'all'>('all')
  const [filters, setFilters] = useState<FilterValues>(DEFAULT_FILTERS)
  const [draftFilters, setDraftFilters] = useState<FilterValues>(DEFAULT_FILTERS)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [infoOpen, setInfoOpen] = useState(false)
  const [nowTick, setNowTick] = useState(() => Date.now())

  const filterAnchorRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 30_000)
    return () => window.clearInterval(id)
  }, [])

  useEffect(() => {
    if (!filtersOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFiltersOpen(false)
    }
    const onClickOutside = (e: MouseEvent) => {
      if (filterAnchorRef.current && !filterAnchorRef.current.contains(e.target as Node)) {
        // Only auto-close desktop popover when clicking outside; mobile sheet uses backdrop.
        if (window.innerWidth >= 640) setFiltersOpen(false)
      }
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('mousedown', onClickOutside)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('mousedown', onClickOutside)
    }
  }, [filtersOpen])

  const items = useMemo(() => query.data?.items ?? [], [query.data?.items])
  const lastSyncedLabel = formatRelativeTime(query.data?.lastSyncedAt, nowTick)

  const counts = useMemo(() => {
    let closingToday = 0
    let applied = 0
    let history = 0
    const byCategory = new Map<HackathonCategory, number>()

    for (const item of items) {
      const days = daysUntilDeadline(item.deadlineDate)
      if (days === 0) closingToday += 1
      if (item.applied) applied += 1
      if (item.clickedAt || item.applied) history += 1
      byCategory.set(item.category, (byCategory.get(item.category) ?? 0) + 1)
    }
    return { closingToday, applied, history, byCategory }
  }, [items])

  const universities = useMemo(() => {
    const set = new Set<string>()
    for (const item of items) {
      if (item.university) set.add(item.university)
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b))
  }, [items])

  const cities = useMemo(() => {
    const set = new Set<string>()
    for (const item of items) {
      if (item.city) set.add(item.city)
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b))
  }, [items])

  const activeFilterCount =
    (filters.platform ? 1 : 0) +
    (filters.city ? 1 : 0) +
    (filters.university ? 1 : 0) +
    (filters.mode !== 'all' ? 1 : 0) +
    (filters.fee !== 'all' ? 1 : 0) +
    (filters.universityOnly ? 1 : 0)

  const visibleItems = useMemo(() => {
    const needle = search.trim().toLowerCase()

    const base = items.filter((item) => {
      if (tab === 'applied' && !item.applied) return false
      if (tab === 'history' && !item.clickedAt && !item.applied) return false

      const days = daysUntilDeadline(item.deadlineDate)
      if (closingTodayOnly && days !== 0) return false

      if (needle) {
        const hay =
          `${item.title} ${item.organizer} ${item.university ?? ''} ${item.city} ${item.category} ${item.platform}`.toLowerCase()
        if (!hay.includes(needle)) return false
      }

      if (filters.platform && item.platform !== filters.platform) return false
      if (filters.city && item.city !== filters.city) return false
      if (filters.university && item.university !== filters.university) return false
      if (filters.mode !== 'all' && item.mode !== filters.mode) return false
      if (filters.fee !== 'all' && item.feeType !== filters.fee) return false
      if (filters.universityOnly && !item.isUniversityLevel) return false
      if (category !== 'all' && item.category !== category) return false

      return true
    })

    if (tab === 'history') {
      return base.sort((a, b) => {
        const ta = b.appliedAt ?? b.clickedAt ?? ''
        const tb = a.appliedAt ?? a.clickedAt ?? ''
        return ta.localeCompare(tb)
      })
    }

    return base.sort((a, b) => {
      if (sort === 'newest') return b.publishedAt.localeCompare(a.publishedAt)
      if (sort === 'prize') {
        const diff = parsePrizeValue(b.prizePool) - parsePrizeValue(a.prizePool)
        return diff !== 0 ? diff : a.deadlineDate.localeCompare(b.deadlineDate)
      }
      const diff = a.deadlineDate.localeCompare(b.deadlineDate)
      return diff !== 0 ? diff : a.title.localeCompare(b.title)
    })
  }, [items, tab, closingTodayOnly, search, filters, category, sort])

  const openFilters = () => {
    setDraftFilters(filters)
    setFiltersOpen((prev) => !prev)
  }

  const applyDraftFilters = () => {
    setFilters(draftFilters)
    setFiltersOpen(false)
  }

  const clearAllFilters = () => {
    setDraftFilters(DEFAULT_FILTERS)
    setFilters(DEFAULT_FILTERS)
    setClosingTodayOnly(false)
    setCategory('all')
    setSearch('')
  }

  const activeChips: { key: string; label: string; onClear: () => void }[] = []
  if (filters.platform) {
    activeChips.push({
      key: 'platform',
      label: filters.platform,
      onClear: () => setFilters((f) => ({ ...f, platform: '' })),
    })
  }
  if (filters.city) {
    activeChips.push({
      key: 'city',
      label: filters.city,
      onClear: () => setFilters((f) => ({ ...f, city: '' })),
    })
  }
  if (filters.university) {
    activeChips.push({
      key: 'university',
      label: filters.university,
      onClear: () => setFilters((f) => ({ ...f, university: '' })),
    })
  }
  if (filters.mode !== 'all') {
    activeChips.push({
      key: 'mode',
      label: MODE_LABELS[filters.mode],
      onClear: () => setFilters((f) => ({ ...f, mode: 'all' })),
    })
  }
  if (filters.fee !== 'all') {
    activeChips.push({
      key: 'fee',
      label: filters.fee === 'free' ? 'Free' : 'Paid',
      onClear: () => setFilters((f) => ({ ...f, fee: 'all' })),
    })
  }
  if (filters.universityOnly) {
    activeChips.push({
      key: 'uni',
      label: 'University level',
      onClear: () => setFilters((f) => ({ ...f, universityOnly: false })),
    })
  }

  if (query.isPending) {
    return <SkeletonList label="Loading hackathons" rows={4} />
  }

  if (query.error) {
    return <Alert tone="danger">Couldn&apos;t load hackathons. Please refresh to try again.</Alert>
  }

  return (
    <div
      className="min-w-0 space-y-4 pb-[calc(var(--nav-h)+1.5rem)] lg:pb-8"
      data-testid="india-hackathons-view"
    >
      {/* 1. Standalone Header Row (hidden when embedded under Opportunities) */}
      {embedded ? null : (
        <header className="flex items-center justify-between gap-3">
          <div className="relative flex items-center gap-2 min-w-0">
            <h1 className="font-sans text-h1 tracking-tight text-text">Hackathons</h1>
            <button
              type="button"
              aria-label="About Hackathons feed"
              aria-expanded={infoOpen}
              title="Live hackathons from Unstop, Devfolio, Devpost & HackerEarth — filter by track, apply in one tap, and track history."
              onClick={() => setInfoOpen((v) => !v)}
              onBlur={() => setInfoOpen(false)}
              className="inline-flex size-8 min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface-raised hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
            >
              <Info className="size-4" aria-hidden />
            </button>
            {infoOpen ? (
              <div
                role="tooltip"
                className="absolute top-full left-0 z-40 mt-1.5 w-72 rounded-xl border border-border bg-surface-raised p-3 text-caption text-text shadow-lg"
              >
                Live hackathons from Unstop, Devfolio, Devpost &amp; HackerEarth — filter by track,
                apply in one tap, and track history.
              </div>
            ) : null}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <span
              className="text-caption text-muted whitespace-nowrap"
              data-testid="hackathons-last-synced"
            >
              Updated {lastSyncedLabel}
            </span>
            <button
              type="button"
              aria-label="Refresh hackathons"
              title="Refresh"
              onClick={() => {
                refresh.mutate()
                setNowTick(Date.now())
              }}
              disabled={refresh.isPending}
              className="inline-flex size-9 min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface-raised hover:text-text active:scale-[0.96] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
            >
              <RefreshCw
                className={`size-4 ${refresh.isPending ? 'animate-spin' : ''}`}
                aria-hidden
              />
            </button>
          </div>
        </header>
      )}

      {/* 2. Single Segmented Control: [ Discover ] [ Applied ] [ History ] */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline pb-4">
        <div
          role="tablist"
          aria-label="Hackathons view"
          className="relative inline-grid grid-cols-3 rounded-full border border-border bg-surface-raised p-[3px]"
        >
          {(
            [
              { id: 'discover', label: 'Discover', count: items.length },
              { id: 'applied', label: 'Applied', count: counts.applied },
              { id: 'history', label: 'History', count: counts.history },
            ] as const
          ).map((item) => {
            const active = tab === item.id
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(item.id)}
                className={`relative z-10 inline-flex h-[34px] min-h-[44px] sm:min-h-0 items-center justify-center gap-1.5 rounded-full px-3.5 sm:px-4 text-body-sm font-medium transition-colors duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer ${
                  active ? 'text-on-btn-primary font-semibold' : 'text-muted hover:text-text'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="hackathons-segment-thumb"
                    transition={
                      reducedMotion ? { duration: 0 } : { duration: 0.18, ease: [0.22, 1, 0.36, 1] }
                    }
                    className="absolute inset-0 -z-10 rounded-full bg-btn-primary shadow-xs"
                  />
                )}
                <span>{item.label}</span>
                <span className={`text-[11px] ${active ? 'opacity-80' : 'text-muted'}`}>
                  {item.count}
                </span>
              </button>
            )
          })}
        </div>

        <div className="flex items-center gap-3">
          <span className="text-caption text-muted" data-testid="hackathons-count">
            {visibleItems.length} {visibleItems.length === 1 ? 'hackathon' : 'hackathons'}
          </span>
          {embedded ? (
            <div className="relative flex items-center gap-1 shrink-0">
              <button
                type="button"
                aria-label="About Hackathons feed"
                aria-expanded={infoOpen}
                title="Live hackathons from Unstop, Devfolio, Devpost & HackerEarth — filter by track, apply in one tap, and track history."
                onClick={() => setInfoOpen((v) => !v)}
                onBlur={() => setInfoOpen(false)}
                className="inline-flex size-8 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface-raised hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
              >
                <Info className="size-3.5" aria-hidden />
              </button>
              {infoOpen ? (
                <div
                  role="tooltip"
                  className="absolute top-full right-0 z-40 mt-1.5 w-72 rounded-xl border border-border bg-surface-raised p-3 text-caption text-text shadow-lg"
                >
                  Live hackathons from Unstop, Devfolio, Devpost &amp; HackerEarth — filter by
                  track, apply in one tap, and track history.
                </div>
              ) : null}
              <span
                className="text-caption text-muted whitespace-nowrap"
                data-testid="hackathons-last-synced"
              >
                Updated {lastSyncedLabel}
              </span>
              <button
                type="button"
                aria-label="Refresh hackathons"
                title="Refresh"
                onClick={() => {
                  refresh.mutate()
                  setNowTick(Date.now())
                }}
                disabled={refresh.isPending}
                className="inline-flex size-8 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface-raised hover:text-text active:scale-[0.96] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
              >
                <RefreshCw
                  className={`size-3.5 ${refresh.isPending ? 'animate-spin' : ''}`}
                  aria-hidden
                />
              </button>
            </div>
          ) : null}
        </div>
      </div>

      {/* 3. One Control Row: Search + Closing today chip + Filters + Sort */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full min-w-[200px] sm:w-auto sm:flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted"
              aria-hidden
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search hackathons, IIT, city..."
              aria-label="Search India hackathons"
              className="h-11 sm:h-10 w-full rounded-xl border border-border bg-surface pl-9 pr-3 text-body-sm text-text placeholder:text-muted focus:border-border-strong focus:outline-none focus:ring-2 focus:ring-primary/30 transition-colors"
            />
          </div>

          <button
            type="button"
            aria-pressed={closingTodayOnly}
            onClick={() => setClosingTodayOnly((v) => !v)}
            className={`inline-flex h-11 sm:h-10 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-body-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer ${
              closingTodayOnly
                ? 'border-btn-primary bg-btn-primary text-on-btn-primary font-semibold'
                : 'border-border bg-surface text-muted hover:border-border-hover hover:text-text'
            }`}
          >
            <span>Closing today ({counts.closingToday})</span>
          </button>

          {/* Filters button + Popover (Desktop) / Bottom Sheet (Mobile) */}
          <div ref={filterAnchorRef} className="relative">
            <button
              type="button"
              aria-expanded={filtersOpen}
              aria-haspopup="dialog"
              onClick={openFilters}
              className="inline-flex h-11 sm:h-10 shrink-0 items-center gap-2 rounded-xl border border-border bg-surface px-3.5 text-body-sm font-medium text-text transition-colors duration-150 hover:bg-surface-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
            >
              <SlidersHorizontal className="size-4 text-muted" aria-hidden />
              <span>Filters</span>
              {activeFilterCount > 0 ? (
                <span className="inline-flex size-5 items-center justify-center rounded-full bg-surface-raised text-[11px] font-semibold text-text">
                  {activeFilterCount}
                </span>
              ) : null}
            </button>

            <AnimatePresence>
              {filtersOpen ? (
                <>
                  {/* Mobile Backdrop */}
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{
                      opacity: 1,
                      transition: {
                        duration: reducedMotion ? 0 : DROPDOWN_OPEN_DURATION,
                        ease: DROPDOWN_EASE,
                      },
                    }}
                    exit={{
                      opacity: 0,
                      transition: {
                        duration: reducedMotion ? 0 : DROPDOWN_CLOSE_DURATION,
                        ease: DROPDOWN_EASE,
                      },
                    }}
                    onClick={() => setFiltersOpen(false)}
                    className="fixed inset-0 z-40 bg-black/50 backdrop-blur-[2px] sm:hidden"
                    aria-hidden="true"
                  />

                  {/* Desktop Popover / Mobile Bottom Sheet */}
                  <motion.div
                    role="dialog"
                    aria-label="Filter hackathons"
                    initial={reducedMotion ? { opacity: 1 } : { opacity: 0, scaleY: 0 }}
                    animate={{
                      opacity: 1,
                      scaleY: 1,
                      transition: {
                        duration: reducedMotion ? 0 : DROPDOWN_OPEN_DURATION,
                        ease: DROPDOWN_EASE,
                      },
                    }}
                    exit={
                      reducedMotion
                        ? { opacity: 0, transition: { duration: 0 } }
                        : {
                            opacity: 0,
                            scaleY: 0,
                            transition: {
                              duration: DROPDOWN_CLOSE_DURATION,
                              ease: DROPDOWN_EASE,
                            },
                          }
                    }
                    style={{ originY: 0 }}
                    className="fixed inset-x-0 bottom-0 z-50 max-h-[85dvh] overflow-y-auto rounded-t-2xl border border-border bg-surface p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-2xl sm:absolute sm:inset-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[340px] sm:rounded-2xl sm:p-4"
                  >
                    <div className="mb-3 flex items-center justify-between">
                      <span className="text-body font-semibold text-text">Filters</span>
                      <button
                        type="button"
                        aria-label="Close filters"
                        onClick={() => setFiltersOpen(false)}
                        className="inline-flex size-8 items-center justify-center rounded-full text-muted hover:bg-surface-raised hover:text-text cursor-pointer"
                      >
                        <X className="size-4" aria-hidden />
                      </button>
                    </div>

                    <div className="space-y-3">
                      <div className="space-y-1">
                        <label className="block text-caption font-medium text-muted">
                          Platform
                        </label>
                        <CustomSelect
                          ariaLabel="Platform"
                          value={draftFilters.platform}
                          onChange={(v) =>
                            setDraftFilters((f) => ({
                              ...f,
                              platform: v as HackathonPlatform | '',
                            }))
                          }
                          options={[
                            { value: '', label: 'All platforms' },
                            ...HACKATHON_PLATFORMS.map((p) => ({ value: p, label: p })),
                          ]}
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="block text-caption font-medium text-muted">City</label>
                        <CustomSelect
                          ariaLabel="City"
                          value={draftFilters.city}
                          onChange={(v) => setDraftFilters((f) => ({ ...f, city: v }))}
                          options={[
                            { value: '', label: 'All cities' },
                            ...cities.map((c) => ({ value: c, label: c })),
                          ]}
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="block text-caption font-medium text-muted">
                          College / University
                        </label>
                        <CustomSelect
                          ariaLabel="College"
                          value={draftFilters.university}
                          onChange={(v) => setDraftFilters((f) => ({ ...f, university: v }))}
                          options={[
                            { value: '', label: 'All colleges' },
                            ...universities.map((u) => ({ value: u, label: u })),
                          ]}
                        />
                      </div>

                      <div className="space-y-1">
                        <span className="block text-caption font-medium text-muted">Mode</span>
                        <div className="grid grid-cols-4 gap-1 rounded-xl border border-border bg-surface-raised p-1">
                          {(['all', 'online', 'offline', 'hybrid'] as const).map((m) => {
                            const active = draftFilters.mode === m
                            return (
                              <button
                                key={m}
                                type="button"
                                onClick={() => setDraftFilters((f) => ({ ...f, mode: m }))}
                                className={`h-8 rounded-lg text-caption font-medium transition-colors cursor-pointer ${
                                  active
                                    ? 'bg-surface text-text font-semibold shadow-xs'
                                    : 'text-muted hover:text-text'
                                }`}
                              >
                                {m === 'all' ? 'All' : MODE_LABELS[m]}
                              </button>
                            )
                          })}
                        </div>
                      </div>

                      <div className="space-y-1">
                        <span className="block text-caption font-medium text-muted">Fee</span>
                        <div className="grid grid-cols-3 gap-1 rounded-xl border border-border bg-surface-raised p-1">
                          {(
                            [
                              { id: 'all', label: 'All' },
                              { id: 'free', label: 'Free' },
                              { id: 'paid', label: 'Paid' },
                            ] as const
                          ).map((feeOpt) => {
                            const active = draftFilters.fee === feeOpt.id
                            return (
                              <button
                                key={feeOpt.id}
                                type="button"
                                onClick={() => setDraftFilters((f) => ({ ...f, fee: feeOpt.id }))}
                                className={`h-8 rounded-lg text-caption font-medium transition-colors cursor-pointer ${
                                  active
                                    ? 'bg-surface text-text font-semibold shadow-xs'
                                    : 'text-muted hover:text-text'
                                }`}
                              >
                                {feeOpt.label}
                              </button>
                            )
                          })}
                        </div>
                      </div>

                      <label className="flex min-h-[44px] cursor-pointer items-center justify-between gap-2 rounded-xl border border-border bg-surface-raised/60 px-3 py-2">
                        <span className="text-body-sm text-text">University level only</span>
                        <input
                          type="checkbox"
                          checked={draftFilters.universityOnly}
                          onChange={(e) =>
                            setDraftFilters((f) => ({ ...f, universityOnly: e.target.checked }))
                          }
                          className="size-4 accent-[var(--color-btn-primary)]"
                        />
                      </label>
                    </div>

                    <div className="mt-4 flex items-center justify-between gap-2 border-t border-hairline pt-3">
                      <button
                        type="button"
                        onClick={clearAllFilters}
                        className="h-10 rounded-xl px-3 text-body-sm font-medium text-muted hover:text-text cursor-pointer"
                      >
                        Clear all
                      </button>
                      <button
                        type="button"
                        onClick={applyDraftFilters}
                        className="h-10 rounded-xl bg-btn-primary px-5 text-body-sm font-semibold text-on-btn-primary hover:bg-btn-primary-hover cursor-pointer"
                      >
                        Apply
                      </button>
                    </div>
                  </motion.div>
                </>
              ) : null}
            </AnimatePresence>
          </div>

          <CustomSelect
            ariaLabel="Sort hackathons"
            align="right"
            className="w-36 sm:w-40"
            buttonClassName="flex h-11 sm:h-10 w-full items-center justify-between gap-2 rounded-xl border border-border bg-surface px-3 text-body-sm font-medium text-text transition-colors hover:bg-surface-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            value={sort}
            onChange={(v) => setSort(v as SortOption)}
            options={[
              { value: 'closing_soon', label: 'Closing soon' },
              { value: 'newest', label: 'Newest' },
              { value: 'prize', label: 'Prize' },
            ]}
          />
        </div>

        {/* Active filter dismissible chips (only shown when active) */}
        {activeChips.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1.5">
            {activeChips.map((chip) => (
              <button
                key={chip.key}
                type="button"
                onClick={chip.onClear}
                className="inline-flex h-7 items-center gap-1 rounded-full border border-border bg-surface-raised px-2.5 text-caption text-text transition-colors hover:border-border-hover cursor-pointer"
              >
                <span>{chip.label}</span>
                <X className="size-3 text-muted" aria-hidden />
              </button>
            ))}
            <button
              type="button"
              onClick={clearAllFilters}
              className="px-2 text-caption text-muted hover:text-text cursor-pointer"
            >
              Clear all
            </button>
          </div>
        ) : null}
      </div>

      {/* 5. Category Chips: ONE horizontally scrollable row with subtle edge fade, NO arrow buttons */}
      <div
        role="group"
        aria-label="Hackathon categories"
        className="flex items-center gap-1.5 overflow-x-auto py-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [mask-image:linear-gradient(to_right,black_calc(100%-24px),transparent)]"
      >
        <button
          type="button"
          aria-pressed={category === 'all'}
          onClick={() => setCategory('all')}
          className={`inline-flex h-8 min-h-[44px] sm:min-h-0 shrink-0 items-center gap-1.5 rounded-full border px-3 text-caption font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer ${
            category === 'all'
              ? 'border-btn-primary bg-btn-primary text-on-btn-primary font-semibold'
              : 'border-border bg-transparent text-muted hover:border-border-hover hover:text-text'
          }`}
        >
          <span>All</span>
          <span className={category === 'all' ? 'opacity-80' : 'text-muted'}>{items.length}</span>
        </button>

        {HACKATHON_CATEGORIES.map((cat) => {
          const active = category === cat
          const count = counts.byCategory.get(cat) ?? 0
          return (
            <button
              key={cat}
              type="button"
              aria-pressed={active}
              onClick={() => setCategory(cat)}
              className={`inline-flex h-8 min-h-[44px] sm:min-h-0 shrink-0 items-center gap-1.5 rounded-full border px-3 text-caption font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer ${
                active
                  ? 'border-btn-primary bg-btn-primary text-on-btn-primary font-semibold'
                  : 'border-border bg-transparent text-muted hover:border-border-hover hover:text-text'
              }`}
            >
              <span>{cat}</span>
              <span className={active ? 'opacity-80' : 'text-muted'}>{count}</span>
            </button>
          )
        })}
      </div>

      {/* 6. Cards Grid (2 columns desktop, 1 column mobile) */}
      {visibleItems.length === 0 ? (
        <EmptyState
          title={
            tab === 'applied'
              ? 'No applied hackathons yet'
              : tab === 'history'
                ? 'No hackathon history yet'
                : 'No matching hackathons'
          }
          action={
            tab === 'discover' ? (
              <button
                type="button"
                onClick={clearAllFilters}
                className="rounded-full bg-btn-primary px-4 py-2 text-body-sm font-semibold text-on-btn-primary cursor-pointer"
              >
                Clear filters
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setTab('discover')}
                className="rounded-full bg-btn-primary px-4 py-2 text-body-sm font-semibold text-on-btn-primary cursor-pointer"
              >
                Discover hackathons
              </button>
            )
          }
        >
          {tab === 'discover'
            ? 'Try clearing a filter or searching another college, city, or track.'
            : 'Tap Apply on any hackathon or save one to track it here.'}
        </EmptyState>
      ) : (
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2" data-testid="hackathons-grid">
          {visibleItems.map((item) => (
            <li key={item.id}>
              <HackathonCard
                item={item}
                showHistoryActions={tab === 'history'}
                nowTick={nowTick}
                onApplyClick={() => trackClick.mutate(item.id)}
                onToggleApplied={() => toggleApplied.mutate(item.id)}
                onRemoveHistory={() => clearHistoryItem.mutate(item.id)}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function HackathonCard({
  item,
  showHistoryActions,
  nowTick,
  onApplyClick,
  onToggleApplied,
  onRemoveHistory,
}: {
  item: HackathonWithHistory
  showHistoryActions: boolean
  nowTick: number
  onApplyClick: () => void
  onToggleApplied: () => void
  onRemoveHistory: () => void
}) {
  const days = daysUntilDeadline(item.deadlineDate)
  const countdown = formatCountdown(days)

  return (
    <article
      className="flex h-full flex-col justify-between gap-4 rounded-2xl border border-border bg-surface p-4 sm:p-5 transition-colors duration-150 hover:border-border-hover"
      data-testid="hackathon-card"
    >
      <div className="space-y-2.5">
        {/* Title & muted organizer + platform */}
        <div className="space-y-1">
          <h2 className="text-h3 font-semibold leading-snug text-text line-clamp-2">
            {item.title}
          </h2>
          <p className="text-caption text-muted">
            {item.organizer} · {item.platform}
            {showHistoryActions && (item.appliedAt || item.clickedAt) ? (
              <>
                {' · '}
                {item.applied && item.appliedAt
                  ? `Applied ${formatRelativeTime(item.appliedAt, nowTick)}`
                  : `Clicked ${formatRelativeTime(item.clickedAt, nowTick)}`}
              </>
            ) : null}
          </p>
        </div>

        {/* Single line of key facts: prize, mode, fee */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-caption text-muted">
          {item.prizePool ? (
            <span className="inline-flex items-center gap-1.5">
              <Trophy className="size-3.5 shrink-0" aria-hidden />
              <span>{item.prizePool}</span>
            </span>
          ) : null}

          <span className="inline-flex items-center gap-1.5">
            {item.mode === 'online' ? (
              <Wifi className="size-3.5 shrink-0" aria-hidden />
            ) : (
              <MapPin className="size-3.5 shrink-0" aria-hidden />
            )}
            <span>
              {MODE_LABELS[item.mode]} · {item.city}
            </span>
          </span>

          <span className="inline-flex items-center gap-1.5">
            <Tag className="size-3.5 shrink-0" aria-hidden />
            <span>{item.feeType === 'free' ? 'Free' : (item.feeAmount ?? 'Paid')}</span>
          </span>
        </div>
      </div>

      {/* Footer: Deadline countdown on left; secondary icon buttons + primary Apply on right */}
      <div className="flex items-center justify-between gap-3 border-t border-hairline pt-3">
        <span
          className={`inline-flex items-center gap-1.5 text-caption font-medium ${
            countdown.urgent ? 'text-warning' : 'text-muted'
          }`}
        >
          <Clock className="size-3.5 shrink-0" aria-hidden />
          <span>{countdown.label}</span>
        </span>

        <div className="flex items-center gap-1.5 shrink-0">
          {item.clickedAt && !item.applied ? (
            <span
              title={`Clicked ${formatRelativeTime(item.clickedAt, nowTick)}`}
              aria-label="Clicked"
              className="inline-flex size-9 items-center justify-center rounded-full text-muted"
            >
              <Check className="size-4" aria-hidden />
            </span>
          ) : null}

          <button
            type="button"
            aria-pressed={item.applied}
            aria-label={
              item.applied ? `Remove ${item.title} from Applied` : `Save ${item.title} as Applied`
            }
            title={item.applied ? 'Applied (click to undo)' : 'Mark as Applied'}
            onClick={onToggleApplied}
            className={`inline-flex size-10 min-h-[44px] min-w-[44px] sm:size-9 sm:min-h-0 sm:min-w-0 items-center justify-center rounded-full border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer ${
              item.applied
                ? 'border-border-strong bg-surface-raised text-text'
                : 'border-border bg-transparent text-muted hover:border-border-hover hover:text-text'
            }`}
          >
            {item.applied ? (
              <BookmarkCheck className="size-4" aria-hidden />
            ) : (
              <Bookmark className="size-4" aria-hidden />
            )}
          </button>

          {showHistoryActions ? (
            <button
              type="button"
              aria-label={`Remove ${item.title} from history`}
              title="Remove from history"
              onClick={onRemoveHistory}
              className="inline-flex size-10 min-h-[44px] min-w-[44px] sm:size-9 sm:min-h-0 sm:min-w-0 items-center justify-center rounded-full border border-border text-muted transition-colors duration-150 hover:border-border-hover hover:text-danger focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
            >
              <Trash2 className="size-4" aria-hidden />
            </button>
          ) : null}

          <a
            href={item.externalUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onApplyClick}
            className="inline-flex h-10 min-h-[44px] sm:h-9 sm:min-h-0 items-center gap-1.5 rounded-full bg-btn-primary px-4 text-body-sm font-semibold text-on-btn-primary transition-colors duration-150 hover:bg-btn-primary-hover active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <span>Apply</span>
            <ExternalLink className="size-3.5" aria-hidden />
          </a>
        </div>
      </div>
    </article>
  )
}

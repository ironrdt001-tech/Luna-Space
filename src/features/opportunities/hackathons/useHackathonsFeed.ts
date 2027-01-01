import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { daysBetween, todayIn } from '@/lib/dates'
import {
  localHackathonProvider,
  type HackathonCategory,
  type HackathonFeedState,
  type HackathonPlatform,
  type HackathonProvider,
  type HackathonWithHistory,
} from '@/lib/local-backend'
import { LOCAL_MODE } from '@/lib/local-backend'
import { rawFrom } from '@/lib/supabase'

export const HACKATHONS_QUERY_KEY = ['opportunities', 'india-hackathons'] as const

function mapPlatform(source: unknown): HackathonPlatform {
  const s = String(source ?? '').toLowerCase()
  if (s === 'unstop') return 'Unstop'
  if (s === 'devpost') return 'Devpost'
  if (s === 'hackerearth') return 'HackerEarth'
  return 'Devfolio'
}

function mapCategory(tags: string[]): HackathonCategory {
  const joined = tags.join(' ').toLowerCase()
  if (joined.includes('web3') || joined.includes('blockchain') || joined.includes('zk'))
    return 'Web3'
  if (joined.includes('fintech') || joined.includes('upi') || joined.includes('quant'))
    return 'FinTech'
  if (joined.includes('robot') || joined.includes('hardware') || joined.includes('iot'))
    return 'Hardware'
  if (joined.includes('security') || joined.includes('cyber')) return 'Cybersecurity'
  if (joined.includes('design') || joined.includes('ui') || joined.includes('ux')) return 'UI / UX'
  if (joined.includes('ai') || joined.includes('ml') || joined.includes('agent')) return 'AI & ML'
  if (joined.includes('full') || joined.includes('react') || joined.includes('typescript'))
    return 'Full Stack'
  return 'Open Track'
}

async function fetchLiveMergedFeed(provider: HackathonProvider): Promise<HackathonFeedState> {
  const base = await provider.getHackathons()
  if (LOCAL_MODE) return base

  const { data, error } = await rawFrom('hackathons')
    .select('*')
    .gte('end_date', todayIn('Asia/Kolkata'))
    .order('end_date', { ascending: true })

  if (error || !data || data.length === 0) return base

  const byId = new Map(base.items.map((i) => [i.id, i]))
  const existingTitles = new Set(base.items.map((i) => i.title.toLowerCase()))

  const liveExtras: HackathonWithHistory[] = []
  for (const r of data) {
    const id = String(r.id)
    const title = String(r.title ?? '')
    if (byId.has(id) || existingTitles.has(title.toLowerCase())) continue
    const tags = Array.isArray(r.tags) ? (r.tags as string[]) : []
    const modeRaw = String(r.mode ?? 'online')
    const mode = modeRaw === 'in-person' ? 'offline' : modeRaw === 'hybrid' ? 'hybrid' : 'online'
    liveExtras.push({
      id,
      title,
      organizer: String(r.organizer ?? 'Community'),
      platform: mapPlatform(r.source),
      mode,
      feeType: 'free',
      isUniversityLevel: Boolean(r.college),
      university: r.college ? String(r.college) : undefined,
      city: r.city ? String(r.city) : 'Online',
      category: mapCategory(tags),
      deadlineDate: String(r.end_date ?? todayIn('Asia/Kolkata')).slice(0, 10),
      externalUrl: String(r.url ?? 'https://devfolio.co/hackathons'),
      coverStyle: 'indigo',
      coverMonogram: title.slice(0, 2).toUpperCase() || 'LH',
      prizePool: r.prize_label ? String(r.prize_label) : undefined,
      isLive: true,
      publishedAt: String(r.created_at ?? new Date().toISOString()),
      applied: false,
    })
  }

  return {
    items: [...liveExtras, ...base.items],
    lastSyncedAt: base.lastSyncedAt,
  }
}

export function useHackathonsFeed(provider: HackathonProvider = localHackathonProvider) {
  const qc = useQueryClient()

  const query = useQuery({
    queryKey: HACKATHONS_QUERY_KEY,
    queryFn: () => fetchLiveMergedFeed(provider),
    staleTime: 60_000,
  })

  const setFeed = (next: HackathonFeedState) => {
    qc.setQueryData(HACKATHONS_QUERY_KEY, (prev: HackathonFeedState | undefined) => {
      if (!prev) return next
      const liveExtras = prev.items.filter((p) => !next.items.some((n) => n.id === p.id))
      return {
        items: [...liveExtras, ...next.items],
        lastSyncedAt: next.lastSyncedAt,
      }
    })
  }

  const refresh = useMutation({
    mutationFn: () => provider.refreshHackathons(),
    onSuccess: () => void qc.invalidateQueries({ queryKey: HACKATHONS_QUERY_KEY }),
  })

  const trackClick = useMutation({
    mutationFn: (id: string) => provider.trackHackathonClick(id),
    onSuccess: setFeed,
  })

  const toggleApplied = useMutation({
    mutationFn: (id: string) => provider.toggleHackathonApplied(id),
    onSuccess: setFeed,
  })

  const clearHistoryItem = useMutation({
    mutationFn: (id: string) => provider.clearHackathonHistoryItem(id),
    onSuccess: setFeed,
  })

  return {
    query,
    refresh,
    trackClick,
    toggleApplied,
    clearHistoryItem,
  }
}

/** Formats an ISO instant as a compact relative time label ("Just now", "6m ago", "2h ago"). */
export function formatRelativeTime(iso: string | undefined, nowMs = Date.now()): string {
  if (!iso) return 'Just now'
  const ts = Date.parse(iso)
  if (Number.isNaN(ts)) return 'Just now'
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000))
  if (diffSec < 45) return 'Just now'
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return `${diffMin}m ago`
  const diffHr = Math.floor(diffMin / 60)
  if (diffHr < 24) return `${diffHr}h ago`
  const diffDay = Math.floor(diffHr / 24)
  return `${diffDay}d ago`
}

/** Days until a date-only deadline in Asia/Kolkata (0 = closing today, < 0 = closed). */
export function daysUntilDeadline(deadlineDate: string, timeZone = 'Asia/Kolkata'): number {
  const today = todayIn(timeZone)
  return daysBetween(today, deadlineDate)
}

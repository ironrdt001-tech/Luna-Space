/**
 * Syncs upcoming hackathons from public Devpost & DoraHacks JSON endpoints into Supabase.
 *
 * Usage:
 *   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node --experimental-strip-types scripts/sync-hackathons.ts
 */
import { createClient } from '@supabase/supabase-js'

export type HackathonMode = 'online' | 'in-person' | 'hybrid'

export interface NormalizedHackathon {
  source: string
  organizer: string
  title: string
  url: string
  start_date: string | null
  end_date: string
  prize_label: string
  tags: string[]
  mode: HackathonMode
  city: string | null
  country: string | null
  is_beginner_friendly: boolean
  updated_at: string
}

function todayIsoUtc(): string {
  return new Date().toISOString().slice(0, 10)
}

function toIsoDate(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw.trim()) return null
  const isoMatch = /^(\d{4}-\d{2}-\d{2})/.exec(raw.trim())
  if (isoMatch?.[1]) return isoMatch[1]
  const parsed = Date.parse(raw)
  if (Number.isNaN(parsed)) return null
  return new Date(parsed).toISOString().slice(0, 10)
}

function stripHtml(text: string): string {
  return text.replace(/<[^>]+>/g, '').trim()
}

function normalizeUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const trimmed = raw.trim()
  return /^https?:\/\/[^\s/$.?#][^\s]*$/i.test(trimmed) ? trimmed : null
}

async function fetchDevpost(today: string): Promise<NormalizedHackathon[]> {
  const endpoint =
    'https://devpost.com/api/hackathons?status[]=upcoming&status[]=open&order_by=deadline'
  const res = await fetch(endpoint, { headers: { Accept: 'application/json' } })
  if (!res.ok) {
    throw new Error(`Devpost fetch failed: ${res.status} ${res.statusText}`)
  }

  const payload = (await res.json()) as {
    hackathons?: Array<{
      title?: string
      organization_name?: string
      url?: string
      submission_period_dates?: string
      displayed_location?: { location?: string }
      open_state?: string
      prize_amount?: string
      themes?: Array<{ name?: string }>
      online_only?: boolean
    }>
  }

  const rows: NormalizedHackathon[] = []
  const nowIso = new Date().toISOString()

  for (const h of payload.hackathons ?? []) {
    const url = normalizeUrl(h.url)
    const title = h.title?.trim()
    if (!url || !title) continue

    // Devpost's submission_period_dates looks like "Jun 01 - Jun 21, 2026"
    const period = h.submission_period_dates ?? ''
    const parts = period.split('–').map((s) => s.trim())
    const dashParts = parts.length > 1 ? parts : period.split('-').map((s) => s.trim())
    const endRaw = dashParts[dashParts.length - 1] ?? ''
    const endDate = toIsoDate(endRaw) ?? today
    if (endDate < today) continue

    const startDate =
      dashParts.length > 1 ? toIsoDate(`${dashParts[0]} ${endDate.slice(0, 4)}`) : null
    const location = h.displayed_location?.location?.trim() ?? ''
    const isOnline = h.online_only === true || /online/i.test(location)
    const mode: HackathonMode = isOnline
      ? 'online'
      : /hybrid/i.test(location)
        ? 'hybrid'
        : 'in-person'

    const tags = (h.themes ?? [])
      .map((t) => t.name?.trim() ?? '')
      .filter(Boolean)
      .slice(0, 5)

    const isBeginner = tags.some((t) => /beginner/i.test(t))
    const prizeLabel = stripHtml(h.prize_amount ?? '') || 'Prizes & Swag'

    rows.push({
      source: 'devpost',
      organizer: h.organization_name?.trim() || 'Devpost',
      title,
      url,
      start_date: startDate,
      end_date: endDate,
      prize_label: prizeLabel,
      tags: tags.length > 0 ? tags : ['Open Track'],
      mode,
      city: isOnline ? null : location.split(',')[0]?.trim() || null,
      country: isOnline ? null : location.split(',')[1]?.trim() || null,
      is_beginner_friendly: isBeginner,
      updated_at: nowIso,
    })
  }

  return rows
}

async function fetchDoraHacks(today: string): Promise<NormalizedHackathon[]> {
  const endpoint = 'https://dorahacks.io/api/hackathon/?page=1&page_size=24&status=ongoing'
  const res = await fetch(endpoint, { headers: { Accept: 'application/json' } })
  if (!res.ok) {
    throw new Error(`DoraHacks fetch failed: ${res.status} ${res.statusText}`)
  }

  const payload = (await res.json()) as {
    results?: Array<{
      id?: number | string
      uname?: string
      title?: string
      organizer?: string
      start_time?: number | string
      end_time?: number | string
      prize?: string | number
      tags?: string[]
      venue?: string
      city?: string
      country?: string
    }>
  }

  const rows: NormalizedHackathon[] = []
  const nowIso = new Date().toISOString()

  for (const h of payload.results ?? []) {
    const title = h.title?.trim()
    const slug = h.uname?.trim() || (h.id !== undefined ? String(h.id) : '')
    const url = slug ? normalizeUrl(`https://dorahacks.io/hackathon/${slug}`) : null
    if (!title || !url) continue

    const endDate =
      typeof h.end_time === 'number'
        ? new Date(h.end_time * 1000).toISOString().slice(0, 10)
        : toIsoDate(h.end_time)
    if (!endDate || endDate < today) continue

    const startDate =
      typeof h.start_time === 'number'
        ? new Date(h.start_time * 1000).toISOString().slice(0, 10)
        : toIsoDate(h.start_time)

    const venue = (h.venue ?? '').toLowerCase()
    const mode: HackathonMode = venue.includes('hybrid')
      ? 'hybrid'
      : venue.includes('offline') || h.city
        ? 'in-person'
        : 'online'

    const tags = (h.tags ?? [])
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 5)
    const prizeLabel = h.prize ? String(h.prize) : 'Grants & Prizes'

    rows.push({
      source: 'dorahacks',
      organizer: h.organizer?.trim() || 'DoraHacks',
      title,
      url,
      start_date: startDate,
      end_date: endDate,
      prize_label: prizeLabel,
      tags: tags.length > 0 ? tags : ['Web3', 'Open Source'],
      mode,
      city: h.city?.trim() || null,
      country: h.country?.trim() || null,
      is_beginner_friendly: tags.some((t) => /beginner/i.test(t)),
      updated_at: nowIso,
    })
  }

  return rows
}

async function main() {
  const supabaseUrl = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error('Missing SUPABASE_URL (or VITE_SUPABASE_URL) and SUPABASE_SERVICE_ROLE_KEY')
  }

  const today = todayIsoUtc()
  const settled = await Promise.allSettled([fetchDevpost(today), fetchDoraHacks(today)])

  const collected: NormalizedHackathon[] = []
  for (const result of settled) {
    if (result.status === 'fulfilled') {
      collected.push(...result.value)
    } else {
      console.warn('[sync-hackathons] source warning:', result.reason)
    }
  }

  // Deduplicate by URL and enforce end_date >= today
  const byUrl = new Map<string, NormalizedHackathon>()
  for (const item of collected) {
    if (item.end_date >= today) {
      byUrl.set(item.url, item)
    }
  }
  const rows = Array.from(byUrl.values())

  if (rows.length === 0) {
    console.log('[sync-hackathons] No upcoming hackathons to upsert.')
    return
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  const { error } = await supabase.from('hackathons').upsert(rows, { onConflict: 'url' })
  if (error) {
    throw new Error(`Supabase upsert failed: ${error.message}`)
  }

  console.log(`[sync-hackathons] Upserted ${rows.length} upcoming hackathons.`)
}

main().catch((err) => {
  console.error('[sync-hackathons] Fatal:', err)
  process.exit(1)
})

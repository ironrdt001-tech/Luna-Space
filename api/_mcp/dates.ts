/**
 * Pure date-only (YYYY-MM-DD) and IANA timezone helpers for MCP.
 * Date-only values are NEVER passed through `new Date('YYYY-MM-DD')` or local-TZ Date methods,
 * so dates never shift by ±1 day regardless of server or viewer timezone (ADR 0003).
 *
 * Recurrence and timezone-conversion rules match `src/lib/dates.ts`,
 * `src/features/calendar/recurrence.ts`, and SQL `private.occurrence_dates()`.
 */
export const DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/

const DAY_MS = 86_400_000
const WEEKDAY_CODES = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'] as const
type WeekdayCode = (typeof WEEKDAY_CODES)[number]

export function isDateOnly(value: unknown): value is string {
  if (typeof value !== 'string' || !DATE_ONLY_RE.test(value)) return false
  const y = Number(value.slice(0, 4))
  const m = Number(value.slice(5, 7))
  const d = Number(value.slice(8, 10))
  if (m < 1 || m > 12 || d < 1 || d > 31) return false
  const check = new Date(Date.UTC(y, m - 1, d))
  return check.getUTCFullYear() === y && check.getUTCMonth() === m - 1 && check.getUTCDate() === d
}

function toUtcMs(dateOnly: string): number {
  return Date.UTC(
    Number(dateOnly.slice(0, 4)),
    Number(dateOnly.slice(5, 7)) - 1,
    Number(dateOnly.slice(8, 10)),
  )
}

function fromUtcMs(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10)
}

export function addDays(dateOnly: string, days: number): string {
  return fromUtcMs(toUtcMs(dateOnly) + days * DAY_MS)
}

/** Whole days from `a` to `b` (negative when `b` is earlier). */
export function daysBetween(a: string, b: string): number {
  return Math.round((toUtcMs(b) - toUtcMs(a)) / DAY_MS)
}

function safeTimeZone(timeZone: string | null | undefined, now = new Date()): string {
  const candidate = timeZone || 'UTC'
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone: candidate }).format(now)
    return candidate
  } catch {
    return 'UTC'
  }
}

const pad = (n: number, w = 2) => String(n).padStart(w, '0')

function partsIn(instant: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(instant)
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value)
  return {
    year: get('year'),
    month: get('month'),
    day: get('day'),
    hour: get('hour'),
    minute: get('minute'),
    second: get('second'),
  }
}

function timeZoneOffsetMs(instant: Date, timeZone: string): number {
  const p = partsIn(instant, timeZone)
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second)
  return asUtc - Math.floor(instant.getTime() / 1000) * 1000
}

export function todayInTimeZone(timeZone: string, now = new Date()): string {
  const p = partsIn(now, safeTimeZone(timeZone, now))
  return `${pad(p.year, 4)}-${pad(p.month)}-${pad(p.day)}`
}

/** ISO instant -> wall-clock "YYYY-MM-DDTHH:mm" in a time zone (matches `src/lib/dates.ts`). */
export function utcIsoToZonedLocal(iso: string, timeZone: string): string {
  const instant = new Date(iso)
  const p = partsIn(instant, safeTimeZone(timeZone, instant))
  return `${pad(p.year, 4)}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`
}

/**
 * Converts a wall-clock time in a time zone ("2026-12-20T23:59" in Asia/Kolkata) to an ISO instant.
 * Handles daylight-saving zones by re-checking the offset at the candidate instant.
 */
export function zonedLocalToUtcIso(local: string, timeZone: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(local)
  if (!m) throw new Error(`Not a local date-time: ${local}`)
  const wall = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]))
  const tz = safeTimeZone(timeZone, new Date(wall))
  let guess = wall - timeZoneOffsetMs(new Date(wall), tz)
  const corrected = wall - timeZoneOffsetMs(new Date(guess), tz)
  if (corrected !== guess) guess = corrected
  return new Date(guess).toISOString()
}

/** Converts an instant ISO string to YYYY-MM-DD in the given IANA timezone without shifting date-only strings. */
export function instantDateInTimeZone(isoInstant: string, timeZone: string): string {
  if (isDateOnly(isoInstant)) return isoInstant
  return todayInTimeZone(timeZone, new Date(isoInstant))
}

interface ParsedRule {
  freq: 'DAILY' | 'WEEKLY' | 'MONTHLY'
  interval: number
  byDay: WeekdayCode[]
  until: string | null
  count: number | null
}

function parseRule(rrule: string | null | undefined): ParsedRule | null {
  if (!rrule) return null
  const parts = new Map<string, string>()
  for (const part of rrule.split(';')) {
    const eq = part.indexOf('=')
    if (eq > 0) {
      parts.set(part.slice(0, eq).trim().toUpperCase(), part.slice(eq + 1).trim())
    }
  }
  const freq = parts.get('FREQ')?.toUpperCase()
  if (freq !== 'DAILY' && freq !== 'WEEKLY' && freq !== 'MONTHLY') return null
  const intervalRaw = parts.get('INTERVAL')
  const interval = intervalRaw ? Math.max(1, Number(intervalRaw) || 1) : 1
  const untilRaw = parts.get('UNTIL')
  const until =
    untilRaw && /^\d{8}/.test(untilRaw)
      ? `${untilRaw.slice(0, 4)}-${untilRaw.slice(4, 6)}-${untilRaw.slice(6, 8)}`
      : null
  const countRaw = parts.get('COUNT')
  const count = countRaw ? Number(countRaw) || null : null
  const byDayRaw = parts.get('BYDAY')
  const byDay = byDayRaw
    ? (byDayRaw
        .split(',')
        .map((c) => c.trim().toUpperCase())
        .filter((c) => (WEEKDAY_CODES as readonly string[]).includes(c)) as WeekdayCode[])
    : []
  return { freq, interval, byDay, until, count }
}

const isoDowMs = (t: number) => ((new Date(t).getUTCDay() + 6) % 7) + 1
const mondayOfMs = (t: number) => t - (isoDowMs(t) - 1) * DAY_MS

/**
 * Expands a recurring event strictly matching `src/features/calendar/recurrence.ts`
 * `occurrenceDates()` and SQL `private.occurrence_dates()`.
 *
 * - Supports DAILY / WEEKLY (with Monday-based ISO week INTERVAL and BYDAY) / MONTHLY (exact day-of-month; skips shorter months).
 * - Non-recurring events (or unsupported FREQ) ignore `exdates` and return `[anchor]` iff in `[from, to]`.
 * - `COUNT` counts matched occurrences before `exdates` filtering.
 * - Horizon capped at 3660 days (~10 years) after `anchor`.
 */
export function expandEventOccurrences(
  anchor: string,
  rrule: string | null | undefined,
  exdates: readonly string[] | null | undefined,
  from: string,
  to: string,
  maxOccurrences = Infinity,
): string[] {
  if (!isDateOnly(anchor)) return []
  const rule = parseRule(rrule)
  if (!rule) return anchor >= from && anchor <= to ? [anchor] : []

  const anchorMs = toUtcMs(anchor)
  const days = rule.byDay.length ? rule.byDay : [WEEKDAY_CODES[isoDowMs(anchorMs) - 1]!]
  const limit = Math.min(
    toUtcMs(to),
    rule.until ? toUtcMs(rule.until) : Infinity,
    anchorMs + 3660 * DAY_MS,
  )
  const skip = new Set(exdates ?? [])
  const anchorDate = new Date(anchorMs)
  const anchorMonday = mondayOfMs(anchorMs)
  const out: string[] = []
  let n = 0

  for (let t = anchorMs; t <= limit; t += DAY_MS) {
    const date = new Date(t)
    const hit =
      rule.freq === 'DAILY'
        ? Math.round((t - anchorMs) / DAY_MS) % rule.interval === 0
        : rule.freq === 'WEEKLY'
          ? Math.round((mondayOfMs(t) - anchorMonday) / (7 * DAY_MS)) % rule.interval === 0 &&
            days.includes(WEEKDAY_CODES[isoDowMs(t) - 1]!)
          : date.getUTCDate() === anchorDate.getUTCDate() &&
            ((date.getUTCFullYear() - anchorDate.getUTCFullYear()) * 12 +
              date.getUTCMonth() -
              anchorDate.getUTCMonth()) %
              rule.interval ===
              0
    if (!hit) continue
    n++
    if (rule.count && n > rule.count) break
    const d = fromUtcMs(t)
    if (d >= from && !skip.has(d)) {
      out.push(d)
      if (out.length >= maxOccurrences) break
    }
  }
  return out
}

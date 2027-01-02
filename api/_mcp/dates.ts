/**
 * Pure date-only (YYYY-MM-DD) helpers for MCP Phase 1.
 * Date-only values are NEVER passed through `new Date('YYYY-MM-DD')` or local-TZ Date methods,
 * so dates never shift by ±1 day regardless of server or viewer timezone (ADR 0003).
 */
export const DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/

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
  return fromUtcMs(toUtcMs(dateOnly) + days * 86_400_000)
}

export function todayInTimeZone(timeZone: string, now = new Date()): string {
  let tz = timeZone || 'UTC'
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(now)
  } catch {
    tz = 'UTC'
  }
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now)
  const y = parts.find((p) => p.type === 'year')?.value ?? '1970'
  const m = parts.find((p) => p.type === 'month')?.value ?? '01'
  const d = parts.find((p) => p.type === 'day')?.value ?? '01'
  return `${y}-${m}-${d}`
}

/** Converts an instant ISO string to YYYY-MM-DD in the given IANA timezone without shifting date-only strings. */
export function instantDateInTimeZone(isoInstant: string, timeZone: string): string {
  if (isDateOnly(isoInstant)) return isoInstant
  return todayInTimeZone(timeZone, new Date(isoInstant))
}

const WEEKDAY_CODES = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'] as const

function parseRrule(rrule: string): Map<string, string> {
  const map = new Map<string, string>()
  for (const part of rrule.split(';')) {
    const eq = part.indexOf('=')
    if (eq > 0) {
      map.set(part.slice(0, eq).trim().toUpperCase(), part.slice(eq + 1).trim())
    }
  }
  return map
}

function addMonthsClamped(dateOnly: string, months: number, targetDay: number): string {
  const y = Number(dateOnly.slice(0, 4))
  const m = Number(dateOnly.slice(5, 7)) - 1 + months
  const first = new Date(Date.UTC(y, m, 1))
  const ny = first.getUTCFullYear()
  const nm = first.getUTCMonth()
  const lastDay = new Date(Date.UTC(ny, nm + 1, 0)).getUTCDate()
  const d = Math.min(targetDay, lastDay)
  return fromUtcMs(Date.UTC(ny, nm, d))
}

/**
 * Expands a simple recurring event (DAILY/WEEKLY/MONTHLY/YEARLY with INTERVAL, COUNT, UNTIL, BYDAY)
 * strictly using UTC date-only math and excluding `exdates`.
 */
export function expandEventOccurrences(
  anchor: string,
  rrule: string | null | undefined,
  exdates: readonly string[] | null | undefined,
  from: string,
  to: string,
  maxOccurrences = 100,
): string[] {
  if (!isDateOnly(anchor)) return []
  const excluded = new Set(exdates ?? [])
  if (!rrule) {
    if (anchor >= from && anchor <= to && !excluded.has(anchor)) return [anchor]
    return []
  }

  const parts = parseRrule(rrule)
  const freq = parts.get('FREQ')?.toUpperCase()
  const interval = Math.max(1, Number.parseInt(parts.get('INTERVAL') ?? '1', 10) || 1)
  const countRaw = parts.get('COUNT')
  const count = countRaw ? Math.max(1, Number.parseInt(countRaw, 10) || 0) : null
  const untilRaw = parts.get('UNTIL')
  const until =
    untilRaw && /^\d{8}/.test(untilRaw)
      ? `${untilRaw.slice(0, 4)}-${untilRaw.slice(4, 6)}-${untilRaw.slice(6, 8)}`
      : null
  const byDayRaw = parts.get('BYDAY')
  const byDays = byDayRaw
    ? byDayRaw
        .split(',')
        .map((s) => s.trim().toUpperCase())
        .filter((s) => WEEKDAY_CODES.includes(s as (typeof WEEKDAY_CODES)[number]))
    : []

  const results: string[] = []
  let generated = 0
  const anchorDay = Number(anchor.slice(8, 10))
  const hardStop = until && until < to ? until : to

  for (let step = 0; step < 2000; step++) {
    if (results.length >= maxOccurrences) break
    let candidates: string[] = []
    if (freq === 'DAILY') {
      candidates = [addDays(anchor, step * interval)]
    } else if (freq === 'WEEKLY') {
      const weekStart = addDays(anchor, step * interval * 7)
      if (byDays.length) {
        const anchorMs = toUtcMs(weekStart)
        const dow = new Date(anchorMs).getUTCDay()
        const monday = addDays(weekStart, dow === 0 ? -6 : 1 - dow)
        for (let offset = 0; offset < 7; offset++) {
          const d = addDays(monday, offset)
          const code = WEEKDAY_CODES[new Date(toUtcMs(d)).getUTCDay()]!
          if (d >= anchor && byDays.includes(code)) candidates.push(d)
        }
      } else {
        candidates = [weekStart]
      }
    } else if (freq === 'MONTHLY') {
      candidates = [addMonthsClamped(anchor, step * interval, anchorDay)]
    } else if (freq === 'YEARLY') {
      candidates = [addMonthsClamped(anchor, step * interval * 12, anchorDay)]
    } else {
      if (anchor >= from && anchor <= to && !excluded.has(anchor)) return [anchor]
      return []
    }

    if (candidates.length === 0) continue
    if (candidates[0]! > hardStop) break

    for (const d of candidates) {
      if (d < anchor) continue
      if (d > hardStop) return results
      generated++
      if (!excluded.has(d) && d >= from && d <= to) {
        results.push(d)
        if (results.length >= maxOccurrences) return results
      }
      if (count !== null && generated >= count) return results
    }
  }
  return results
}

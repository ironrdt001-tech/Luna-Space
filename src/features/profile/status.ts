import type { Database } from '@/types/database'

export type AvailabilityValue = Database['public']['Tables']['profiles']['Row']['availability']
export type PresenceOption = 'available' | 'busy' | 'away'
export type ClearAfterOption = 'never' | '1h' | '4h' | 'today'

export const PRESENCE_META: Record<
  PresenceOption,
  {
    label: string
    dotClass: string
    ringClass: string
  }
> = {
  available: {
    label: 'Available',
    dotClass: 'bg-emerald-500',
    ringClass: 'ring-emerald-500/25',
  },
  busy: {
    label: 'Busy',
    dotClass: 'bg-rose-500',
    ringClass: 'ring-rose-500/25',
  },
  away: {
    label: 'Away',
    dotClass: 'bg-amber-500',
    ringClass: 'ring-amber-500/25',
  },
}

export const QUICK_STATUS_PICKS = [
  'Looking for a team',
  'Heads down',
  'Open to collaborate',
] as const

export const CLEAR_AFTER_OPTIONS: { value: ClearAfterOption; label: string }[] = [
  { value: 'never', label: "Don't clear" },
  { value: '1h', label: '1 hour' },
  { value: '4h', label: '4 hours' },
  { value: 'today', label: 'Today' },
]

/** Map legacy availability values (including 'focus') into the 3 presence options. */
export function normalizePresence(value: string | null | undefined): PresenceOption {
  if (value === 'busy' || value === 'focus') return 'busy'
  if (value === 'away') return 'away'
  return 'available'
}

/** Compute an ISO expiration timestamp from a "Clear after" choice. */
export function computeStatusExpiry(choice: ClearAfterOption, now = new Date()): string | null {
  if (choice === 'never') return null
  if (choice === '1h') return new Date(now.getTime() + 60 * 60 * 1000).toISOString()
  if (choice === '4h') return new Date(now.getTime() + 4 * 60 * 60 * 1000).toISOString()
  const endOfDay = new Date(now)
  endOfDay.setHours(23, 59, 59, 999)
  return endOfDay.toISOString()
}

export function isStatusExpired(expiresAt: string | null | undefined, nowMs = Date.now()): boolean {
  if (!expiresAt) return false
  const ts = Date.parse(expiresAt)
  return Number.isFinite(ts) && ts <= nowMs
}

/** Resolve active presence + custom text while respecting status expiration. */
export function resolveActiveStatus(input: {
  availability?: string | null
  status_text?: string | null
  status_expires_at?: string | null
}): {
  presence: PresenceOption
  statusText: string | null
  hasCustomStatus: boolean
  isExpired: boolean
} {
  const expired = isStatusExpired(input.status_expires_at)
  const rawText = expired ? null : (input.status_text?.trim() || null)
  const rawPresence = normalizePresence(input.availability)
  const presence: PresenceOption = expired ? 'available' : rawPresence
  const hasCustomStatus = Boolean(rawText) || (!expired && rawPresence !== 'available')
  return {
    presence,
    statusText: rawText,
    hasCustomStatus,
    isExpired: expired,
  }
}

/** Truncate status text cleanly at ~20 characters for the thought bubble. */
export function truncateStatus(text: string, maxChars = 20): string {
  const trimmed = text.trim()
  if (trimmed.length <= maxChars) return trimmed
  return `${trimmed.slice(0, maxChars).trimEnd()}…`
}

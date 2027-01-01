import { Plus } from 'lucide-react'
import { PRESENCE_META, truncateStatus, type PresenceOption } from './status'

interface StatusBubbleProps {
  presence: PresenceOption
  statusText: string | null
  hasCustomStatus: boolean
  expanded: boolean
  onClick: () => void
}

/**
 * Discord-style thought bubble floating at the avatar's top-right.
 * Neutral surface, hairline border, soft shadow, and two trailing circles.
 */
export function StatusBubble({
  presence,
  statusText,
  hasCustomStatus,
  expanded,
  onClick,
}: StatusBubbleProps) {
  const meta = PRESENCE_META[presence]
  const displayLabel = statusText ? truncateStatus(statusText, 20) : meta.label
  const ariaLabel = hasCustomStatus
    ? `Status: ${meta.label}${statusText ? `, ${statusText}` : ''}. Edit status`
    : 'Add status'

  return (
    <div className="relative inline-flex items-center">
      {/* Two trailing thought-bubble circles (large then small) pointing back to the avatar */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -left-2.5 bottom-0.5 size-3 rounded-full border border-border bg-surface shadow-1 transition-all duration-150 motion-reduce:transition-none"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -left-4 -bottom-1 size-1.5 rounded-full border border-border bg-surface shadow-1 transition-all duration-150 motion-reduce:transition-none"
      />

      <button
        type="button"
        onClick={onClick}
        aria-expanded={expanded}
        aria-haspopup="dialog"
        aria-label={ariaLabel}
        className="group relative inline-flex min-h-[44px] max-w-[220px] sm:max-w-[260px] items-center gap-2 rounded-full border border-border bg-surface px-3.5 py-2 text-body-sm text-text shadow-1 transition-all duration-150 ease-[var(--ease-standard)] hover:border-border-hover hover:bg-surface-raised active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary motion-reduce:transition-none cursor-pointer"
      >
        {hasCustomStatus ? (
          <>
            <span
              className={`size-2.5 shrink-0 rounded-full ${meta.dotClass} transition-colors duration-150 motion-reduce:transition-none`}
              aria-hidden="true"
            />
            <span className="truncate font-medium text-text">{displayLabel}</span>
          </>
        ) : (
          <>
            <Plus
              className="size-4 shrink-0 text-muted transition-colors duration-150 group-hover:text-text motion-reduce:transition-none"
              strokeWidth={2}
              aria-hidden="true"
            />
            <span className="truncate font-medium text-muted transition-colors duration-150 group-hover:text-text motion-reduce:transition-none">
              Add status
            </span>
          </>
        )}
      </button>
    </div>
  )
}

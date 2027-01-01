import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react'

export interface SegmentedOption<T extends string = string> {
  value: T
  label: string
  title?: string
}

export interface SegmentedControlProps<T extends string = string> {
  ariaLabel: string
  options: readonly SegmentedOption<T>[]
  value: T
  onChange: (value: T) => void
  /** Optional trailing trigger (e.g. a "More" menu button) rendered inside the same pill track. */
  trailing?: ReactNode
  className?: string
  testId?: string
}

/**
 * Shared sliding segmented control (used by Home's Shared/Me toggle and My tasks project filter).
 * Uses role="radiogroup" / role="radio", arrow-key navigation, 44px touch targets, horizontal scroll
 * on narrow widths, and a transform-only 200ms ease-out sliding thumb with zero layout jump.
 */
export function SegmentedControl<T extends string = string>({
  ariaLabel,
  options,
  value,
  onChange,
  trailing,
  className = '',
  testId,
}: SegmentedControlProps<T>) {
  const trackRef = useRef<HTMLDivElement>(null)
  const itemRefs = useRef<Record<string, HTMLButtonElement | null>>({})
  const [thumb, setThumb] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false,
  })

  const measure = useCallback(() => {
    const activeEl = itemRefs.current[value]
    if (!activeEl) {
      setThumb((prev) => (prev.ready ? { ...prev, ready: false } : prev))
      return
    }
    const left = activeEl.offsetLeft
    const width = activeEl.offsetWidth
    setThumb((prev) =>
      prev.left === left && prev.width === width && prev.ready
        ? prev
        : { left, width, ready: true },
    )
  }, [value])

  useLayoutEffect(() => {
    measure()
    const track = trackRef.current
    if (!track || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => measure())
    ro.observe(track)
    return () => ro.disconnect()
  }, [measure, options])

  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (options.length === 0) return
    let nextIndex = -1
    if (e.key === 'ArrowRight') nextIndex = (index + 1) % options.length
    else if (e.key === 'ArrowLeft') nextIndex = (index - 1 + options.length) % options.length
    else if (e.key === 'Home') nextIndex = 0
    else if (e.key === 'End') nextIndex = options.length - 1

    if (nextIndex >= 0) {
      e.preventDefault()
      const nextOpt = options[nextIndex]
      if (nextOpt) {
        onChange(nextOpt.value)
        itemRefs.current[nextOpt.value]?.focus()
      }
    }
  }

  return (
    <div
      ref={trackRef}
      role="radiogroup"
      aria-label={ariaLabel}
      data-testid={testId}
      className={`relative inline-flex max-w-full flex-nowrap items-center overflow-x-auto rounded-xl border border-border bg-surface p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${className}`}
    >
      {thumb.ready ? (
        <span
          aria-hidden="true"
          className="nav-active pointer-events-none absolute top-1 bottom-1 left-0 rounded-lg transition-transform duration-200 ease-out motion-reduce:transition-none"
          style={{
            width: `${thumb.width}px`,
            transform: `translateX(${thumb.left}px)`,
          }}
        />
      ) : null}

      {options.map((opt, idx) => {
        const selected = opt.value === value
        return (
          <button
            key={opt.value}
            ref={(el) => {
              itemRefs.current[opt.value] = el
            }}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={selected ? 0 : -1}
            title={opt.title ?? opt.label}
            onClick={() => onChange(opt.value)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
            className={`relative z-10 inline-flex min-h-[44px] shrink-0 items-center justify-center whitespace-nowrap rounded-lg px-3.5 text-body-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer ${
              selected ? 'text-text' : 'text-muted hover:text-text'
            }`}
          >
            <span className="max-w-[140px] truncate">{opt.label}</span>
          </button>
        )
      })}

      {trailing ? <div className="relative z-10 shrink-0">{trailing}</div> : null}
    </div>
  )
}

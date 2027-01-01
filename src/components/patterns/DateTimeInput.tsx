import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react'
import { motion } from 'motion/react'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { CustomSelect } from '@/components/ui/CustomSelect'
import { useMenuMotion } from '@/components/ui/staggered-variants'
import { Switch } from '@/components/ui/Switch'
import { controlClass } from '@/components/ui/styles'
import { formatDateOnly, todayIn } from '@/lib/dates'
import { timeZoneOptions } from '@/lib/timezones'

export interface DateTimeValue {
  date: string
  hasTime: boolean
  time: string
  timezone: string
}

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'] as const
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const

function parseIsoParts(iso: string): { year: number; month: number; day: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!m) return null
  return { year: Number(m[1]), month: Number(m[2]) - 1, day: Number(m[3]) }
}

function toIsoDate(year: number, month: number, day: number): string {
  const d = new Date(Date.UTC(year, month, day))
  return d.toISOString().slice(0, 10)
}

function relativeHint(iso: string, tz: string): string {
  const today = todayIn(tz)
  const a = Date.parse(`${today}T00:00:00Z`)
  const b = Date.parse(`${iso}T00:00:00Z`)
  if (!Number.isFinite(a) || !Number.isFinite(b)) return ''
  const diff = Math.round((b - a) / 86_400_000)
  if (diff === 0) return 'today'
  if (diff === 1) return 'tomorrow'
  if (diff === -1) return 'yesterday'
  if (diff > 1) return `in ${diff} days`
  return `${Math.abs(diff)} days ago`
}

/**
 * Apple-style calendar date picker: opens a month grid popover, formats selected dates as
 * "21 Dec 2026" with a relative hint ("in 5 days"), and supports optional time + timezone.
 */
export function DateTimeInput({
  label,
  value,
  onChange,
  error,
  allowTime = true,
}: {
  label: string
  value: DateTimeValue
  onChange: (v: DateTimeValue) => void
  error?: string | undefined
  allowTime?: boolean
}) {
  const id = useId()
  const zones = timeZoneOptions(value.timezone)
  const today = todayIn(value.timezone)
  const [open, setOpen] = useState(false)
  const calendarMotion = useMenuMotion(open, { originY: 0 })
  const containerRef = useRef<HTMLDivElement>(null)

  const initialAnchor = useMemo(() => {
    const parsed = parseIsoParts(value.date) ?? parseIsoParts(today)
    return parsed ? { year: parsed.year, month: parsed.month } : { year: 2026, month: 11 }
  }, [value.date, today])

  const [viewMonth, setViewMonth] = useState(initialAnchor)

  useEffect(() => {
    if (!open) return
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        e.stopImmediatePropagation()
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    window.addEventListener('keydown', handleEsc, true)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      window.removeEventListener('keydown', handleEsc, true)
    }
  }, [open])

  const calendarCells = useMemo(() => {
    const firstWeekday = new Date(Date.UTC(viewMonth.year, viewMonth.month, 1)).getUTCDay()
    const daysInMonth = new Date(Date.UTC(viewMonth.year, viewMonth.month + 1, 0)).getUTCDate()
    const cells: (number | null)[] = []
    for (let i = 0; i < firstWeekday; i++) cells.push(null)
    for (let d = 1; d <= daysInMonth; d++) cells.push(d)
    return cells
  }, [viewMonth.year, viewMonth.month])

  const shiftMonth = (delta: number) => {
    setViewMonth((prev) => {
      const next = new Date(Date.UTC(prev.year, prev.month + delta, 1))
      return { year: next.getUTCFullYear(), month: next.getUTCMonth() }
    })
  }

  const hint = value.date ? relativeHint(value.date, value.timezone) : ''

  return (
    <fieldset className="space-y-2">
      {label ? (
        <legend className="mb-1.5 block text-body-sm font-medium text-muted">{label}</legend>
      ) : null}

      <div ref={containerRef} className="relative">
        <div className="flex w-full items-center gap-2">
          <button
            id={`${id}-date`}
            type="button"
            onClick={() => {
              if (!open) setViewMonth(initialAnchor)
              setOpen((v) => !v)
            }}
            aria-expanded={open}
            aria-haspopup="dialog"
            aria-label={`${label || 'Date'} picker`}
            className="flex h-11 min-h-[44px] w-full items-center justify-between gap-2 rounded-xl border border-border bg-surface px-3 text-left text-body-sm transition-colors outline-none hover:border-border-hover focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 cursor-pointer"
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <Calendar className="size-4 shrink-0 text-muted" aria-hidden />
              {value.date ? (
                <span className="truncate font-medium text-text">
                  {formatDateOnly(value.date)}
                </span>
              ) : (
                <span className="truncate text-muted">Select date</span>
              )}
            </span>
            {hint ? <span className="shrink-0 text-caption text-muted">{hint}</span> : null}
          </button>

          {value.date ? (
            <button
              type="button"
              onClick={() => onChange({ ...value, date: '', hasTime: false, time: '' })}
              aria-label="Clear date"
              className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-border bg-surface text-muted transition-colors hover:border-border-hover hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
            >
              <X className="size-4" aria-hidden />
            </button>
          ) : null}
        </div>

        <motion.div
          role="dialog"
          aria-label="Choose date"
          aria-hidden={calendarMotion['aria-hidden']}
          inert={calendarMotion.inert}
          initial={calendarMotion.initial}
          animate={calendarMotion.animate}
          variants={calendarMotion.wrapperVariants}
          style={calendarMotion.style}
          className="absolute left-0 top-full z-50 mt-2 w-[296px] rounded-2xl border border-border bg-surface p-3 shadow-2"
        >
            <div className="mb-2 flex items-center justify-between">
              <button
                type="button"
                onClick={() => shiftMonth(-1)}
                aria-label="Previous month"
                className="flex size-8 items-center justify-center rounded-lg text-muted hover:bg-surface-raised hover:text-text cursor-pointer"
              >
                <ChevronLeft className="size-4" aria-hidden />
              </button>
              <span className="text-body-sm font-semibold text-text">
                {MONTHS[viewMonth.month]} {viewMonth.year}
              </span>
              <button
                type="button"
                onClick={() => shiftMonth(1)}
                aria-label="Next month"
                className="flex size-8 items-center justify-center rounded-lg text-muted hover:bg-surface-raised hover:text-text cursor-pointer"
              >
                <ChevronRight className="size-4" aria-hidden />
              </button>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-muted">
              {WEEKDAYS.map((wd) => (
                <span key={wd} className="py-1">
                  {wd}
                </span>
              ))}
            </div>

            <div className="mt-1 grid grid-cols-7 gap-1">
              {calendarCells.map((day, idx) => {
                if (day === null) return <span key={`blank-${idx}`} />
                const iso = toIsoDate(viewMonth.year, viewMonth.month, day)
                const isSelected = value.date === iso
                const isToday = iso === today
                return (
                  <button
                    key={iso}
                    type="button"
                    onClick={() => {
                      onChange({ ...value, date: iso })
                      setOpen(false)
                    }}
                    className={`flex h-9 items-center justify-center rounded-lg text-caption transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-primary font-semibold text-on-primary'
                        : isToday
                          ? 'border border-primary/50 font-semibold text-primary hover:bg-surface-raised'
                          : 'text-text hover:bg-surface-raised'
                    }`}
                  >
                    {day}
                  </button>
                )
              })}
            </div>
        </motion.div>
      </div>

      {allowTime && value.date ? (
        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          <Switch
            label="Add time"
            checked={value.hasTime}
            onCheckedChange={(checked) =>
              onChange({
                ...value,
                hasTime: checked,
                time: checked && !value.time ? '23:59' : value.time,
              })
            }
          />
          {value.hasTime ? (
            <>
              <input
                type="time"
                aria-label={`${label || 'Date'} time`}
                className={controlClass}
                value={value.time}
                onChange={(e) => onChange({ ...value, time: e.target.value })}
              />
              <CustomSelect
                ariaLabel={`${label || 'Date'} time zone`}
                className="max-w-48"
                value={value.timezone}
                onChange={(tz) => onChange({ ...value, timezone: tz })}
                options={zones}
              />
            </>
          ) : null}
        </div>
      ) : null}

      {error ? <p className="text-caption text-danger">{error}</p> : null}
    </fieldset>
  )
}

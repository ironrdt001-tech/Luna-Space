import { X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/Button'
import {
  CLEAR_AFTER_OPTIONS,
  PRESENCE_META,
  QUICK_STATUS_PICKS,
  type ClearAfterOption,
  type PresenceOption,
} from './status'

interface StatusEditorProps {
  open: boolean
  initialPresence: PresenceOption
  initialText: string
  hasActiveStatus: boolean
  isSaving: boolean
  onClose: () => void
  onSave: (value: {
    presence: PresenceOption
    statusText: string | null
    clearAfter: ClearAfterOption
  }) => void
  onClear: () => void
}

const PRESENCE_OPTIONS: PresenceOption[] = ['available', 'busy', 'away']

/**
 * Status editor: swipeable bottom sheet on mobile (<640px), anchored popover on desktop (640px+).
 */
export function StatusEditor({
  open,
  initialPresence,
  initialText,
  hasActiveStatus,
  isSaving,
  onClose,
  onSave,
  onClear,
}: StatusEditorProps) {
  const [presence, setPresence] = useState<PresenceOption>(initialPresence)
  const [text, setText] = useState(initialText)
  const [clearAfter, setClearAfter] = useState<ClearAfterOption>('never')
  const [dragY, setDragY] = useState(0)
  const dragStartY = useRef<number | null>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) return
    const timer = window.setTimeout(() => {
      inputRef.current?.focus()
    }, 40)
    return () => window.clearTimeout(timer)
  }, [open])

  useEffect(() => {
    if (!open) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose()
      }
    }
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node
      if (panelRef.current && !panelRef.current.contains(target)) {
        // Ignore clicks on the trigger container handled by parent if needed
        const triggerEl = (e.target as HTMLElement | null)?.closest?.('[data-status-trigger]')
        if (!triggerEl) onClose()
      }
    }
    document.addEventListener('keydown', handleKeyDown)
    document.addEventListener('mousedown', handlePointerDown)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.removeEventListener('mousedown', handlePointerDown)
    }
  }, [open, onClose])

  if (!open) return null

  const handleTouchStart = (e: React.TouchEvent) => {
    const touch = e.touches[0]
    if (!touch) return
    dragStartY.current = touch.clientY
  }

  const handleTouchMove = (e: React.TouchEvent) => {
    if (dragStartY.current === null) return
    const touch = e.touches[0]
    if (!touch) return
    const delta = Math.max(0, touch.clientY - dragStartY.current)
    setDragY(delta)
  }

  const handleTouchEnd = () => {
    if (dragY > 64) {
      setDragY(0)
      dragStartY.current = null
      onClose()
      return
    }
    setDragY(0)
    dragStartY.current = null
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    onSave({
      presence,
      statusText: text.trim() || null,
      clearAfter,
    })
  }

  return (
    <>
      {/* Mobile backdrop (<640px) */}
      <div
        className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm sm:hidden"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        ref={panelRef}
        role="dialog"
        aria-modal="false"
        aria-labelledby="set-status-title"
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        style={dragY > 0 ? { transform: `translateY(${dragY}px)` } : undefined}
        className="fixed inset-x-0 bottom-0 z-50 w-full rounded-t-[24px] border border-border bg-surface p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] shadow-3 transition-transform duration-150 ease-[var(--ease-standard)] motion-reduce:transition-none sm:absolute sm:inset-x-auto sm:bottom-auto sm:left-0 sm:top-full sm:mt-2 sm:w-[340px] sm:rounded-[20px] sm:p-4 sm:pb-4"
      >
        {/* Mobile swipe handle */}
        <div
          className="mx-auto -mt-1 mb-3 h-1 w-10 rounded-full bg-muted/30 sm:hidden"
          aria-hidden="true"
        />

        <div className="flex items-center justify-between gap-2">
          <h2 id="set-status-title" className="text-body font-semibold text-text">
            Set status
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close status editor"
            className="flex size-8 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface-raised hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {/* Presence segmented control */}
          <div
            role="radiogroup"
            aria-label="Presence"
            className="grid grid-cols-3 gap-1 rounded-xl border border-border bg-surface-raised/60 p-1"
          >
            {PRESENCE_OPTIONS.map((opt) => {
              const meta = PRESENCE_META[opt]
              const selected = presence === opt
              return (
                <button
                  key={opt}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setPresence(opt)}
                  className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-[10px] px-2 text-caption transition-all duration-150 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer ${
                    selected
                      ? 'bg-surface text-text font-semibold shadow-1 border border-border'
                      : 'text-muted hover:text-text border border-transparent'
                  }`}
                >
                  <span className={`size-2 shrink-0 rounded-full ${meta.dotClass}`} aria-hidden />
                  <span>{meta.label}</span>
                </button>
              )
            })}
          </div>

          {/* Optional status text */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label htmlFor="status-text-input" className="text-caption font-medium text-muted">
                Status message
              </label>
              <span className="text-[11px] tabular-nums text-muted">{text.length}/40</span>
            </div>
            <input
              ref={inputRef}
              id="status-text-input"
              type="text"
              maxLength={40}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="What are you up to?"
              className="h-11 min-h-[44px] w-full rounded-xl border border-border bg-surface px-3 text-body-sm text-text placeholder:text-muted transition-colors outline-none hover:border-border-hover focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20"
            />
          </div>

          {/* Quick-pick chips */}
          <div className="flex flex-wrap gap-1.5" aria-label="Quick status suggestions">
            {QUICK_STATUS_PICKS.map((chip) => {
              const active = text.trim() === chip
              return (
                <button
                  key={chip}
                  type="button"
                  onClick={() => setText(active ? '' : chip)}
                  className={`min-h-[32px] rounded-full border px-2.5 py-1 text-caption transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer ${
                    active
                      ? 'border-border-hover bg-surface-raised font-medium text-text'
                      : 'border-border bg-transparent text-muted hover:border-border-hover hover:text-text'
                  }`}
                >
                  {chip}
                </button>
              )
            })}
          </div>

          {/* Clear after picker */}
          <div>
            <span className="mb-1.5 block text-caption font-medium text-muted">Clear after</span>
            <div
              role="radiogroup"
              aria-label="Clear after"
              className="grid grid-cols-2 gap-1.5 sm:grid-cols-4"
            >
              {CLEAR_AFTER_OPTIONS.map((opt) => {
                const selected = clearAfter === opt.value
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setClearAfter(opt.value)}
                    className={`min-h-[34px] rounded-lg border px-2 py-1 text-caption transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer ${
                      selected
                        ? 'border-border-hover bg-surface-raised font-semibold text-text'
                        : 'border-border bg-transparent text-muted hover:border-border-hover hover:text-text'
                    }`}
                  >
                    {opt.label}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Footer actions */}
          <div className="flex items-center justify-between gap-3 pt-1">
            {hasActiveStatus || text.trim() || presence !== 'available' ? (
              <button
                type="button"
                onClick={onClear}
                disabled={isSaving}
                className="min-h-[44px] rounded-xl px-2 text-body-sm font-medium text-muted transition-colors hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50 cursor-pointer"
              >
                Clear status
              </button>
            ) : (
              <span />
            )}
            <Button type="submit" loading={isSaving}>
              Save
            </Button>
          </div>
        </form>
      </div>
    </>
  )
}

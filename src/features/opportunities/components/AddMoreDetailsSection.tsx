import { ChevronDown, Plus, X } from 'lucide-react'
import { useState } from 'react'
import { DateTimeInput, type DateTimeValue } from '@/components/patterns/DateTimeInput'
import { SelectField, TextField } from '@/components/ui/Field'
import { inputClass } from '@/components/ui/styles'
import { MODE_LABELS, TYPE_LABELS, type OpportunityType } from '../constants'

const PRIMARY_TYPES: { value: OpportunityType; label: string }[] = [
  { value: 'hackathon', label: TYPE_LABELS.hackathon },
  { value: 'scholarship', label: 'Grant' },
  { value: 'fellowship', label: TYPE_LABELS.fellowship },
  { value: 'other', label: TYPE_LABELS.other },
]

export function TypeSegmentedControl({
  value,
  onChange,
}: {
  value: OpportunityType
  onChange: (next: OpportunityType) => void
}) {
  return (
    <div>
      <span className="mb-2 block text-body-sm font-medium text-muted">Type</span>
      <div
        role="radiogroup"
        aria-label="Opportunity type"
        className="grid grid-cols-2 gap-1 rounded-xl border border-border bg-surface-raised/60 p-1 sm:grid-cols-4"
      >
        {PRIMARY_TYPES.map((opt) => {
          const selected = value === opt.value
          return (
            <button
              key={opt.value}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChange(opt.value)}
              className={`min-h-[38px] rounded-[10px] px-2.5 text-caption transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer ${
                selected
                  ? 'border border-border bg-surface font-semibold text-text shadow-1'
                  : 'border border-transparent text-muted hover:text-text'
              }`}
            >
              {opt.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export interface MoreDetailsState {
  eventStart: DateTimeValue
  eventEnd: DateTimeValue
  mode: 'online' | 'offline' | 'hybrid' | 'unknown'
  location: string
  teamMin: string
  teamMax: string
  fee: 'unknown' | 'free' | 'paid'
  feeAmount: string
  prizes: string
  eligibilityText: string
  tags: string
  description: string
  moreLinks: string[]
}

export function AddMoreDetailsSection({
  expanded,
  onToggle,
  state,
  onChange,
  teamError,
  feeError,
}: {
  expanded: boolean
  onToggle: () => void
  state: MoreDetailsState
  onChange: (patch: Partial<MoreDetailsState>) => void
  teamError?: string
  feeError?: string
}) {
  const [draftLink, setDraftLink] = useState('')

  const addExtraLink = () => {
    const clean = draftLink.trim()
    if (!clean) return
    onChange({ moreLinks: [...state.moreLinks, clean] })
    setDraftLink('')
  }

  return (
    <div className="border-t border-hairline pt-4">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        className="flex min-h-[36px] items-center gap-1.5 text-body-sm font-medium text-muted transition-colors hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-lg cursor-pointer"
      >
        <ChevronDown
          className={`size-4 transition-transform duration-150 ${expanded ? 'rotate-180' : ''}`}
          aria-hidden
        />
        <span>Add more details</span>
      </button>

      {expanded ? (
        <div className="mt-4 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <DateTimeInput
              label="Event start"
              value={state.eventStart}
              onChange={(v) => onChange({ eventStart: v })}
            />
            <DateTimeInput
              label="Event end"
              value={state.eventEnd}
              onChange={(v) => onChange({ eventEnd: v })}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField
              label="Mode"
              value={state.mode}
              onChange={(e) => onChange({ mode: e.target.value as MoreDetailsState['mode'] })}
              options={[
                { value: 'unknown', label: 'Not specified' },
                ...Object.entries(MODE_LABELS).map(([value, label]) => ({ value, label })),
              ]}
            />
            <TextField
              label="Location"
              placeholder="City or venue"
              value={state.location}
              onChange={(e) => onChange({ location: e.target.value })}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <span className="mb-2 block text-body-sm font-medium text-muted">Team size</span>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  max={50}
                  inputMode="numeric"
                  aria-label="Minimum team size"
                  placeholder="Min"
                  value={state.teamMin}
                  onChange={(e) => onChange({ teamMin: e.target.value })}
                  className="h-11 min-h-[44px] w-full rounded-xl border border-border bg-surface px-3 text-body text-text placeholder:text-muted outline-none hover:border-border-hover focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20"
                />
                <span className="text-muted" aria-hidden>
                  –
                </span>
                <input
                  type="number"
                  min={1}
                  max={50}
                  inputMode="numeric"
                  aria-label="Maximum team size"
                  placeholder="Max"
                  value={state.teamMax}
                  onChange={(e) => onChange({ teamMax: e.target.value })}
                  className="h-11 min-h-[44px] w-full rounded-xl border border-border bg-surface px-3 text-body text-text placeholder:text-muted outline-none hover:border-border-hover focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20"
                />
              </div>
              {teamError ? <p className="mt-1.5 text-caption text-danger">{teamError}</p> : null}
            </div>

            <div className="space-y-2">
              <span className="mb-2 block text-body-sm font-medium text-muted">
                Registration fee
              </span>
              <div className="flex items-center gap-2">
                <div
                  role="radiogroup"
                  aria-label="Registration fee"
                  className="grid flex-1 grid-cols-2 gap-1 rounded-xl border border-border bg-surface-raised/60 p-1"
                >
                  {(['free', 'paid'] as const).map((f) => {
                    const active = state.fee === f
                    return (
                      <button
                        key={f}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() =>
                          onChange({ fee: f, feeAmount: f === 'free' ? '' : state.feeAmount })
                        }
                        className={`min-h-[34px] rounded-[9px] text-caption capitalize transition-colors cursor-pointer ${
                          active
                            ? 'border border-border bg-surface font-semibold text-text shadow-1'
                            : 'border border-transparent text-muted hover:text-text'
                        }`}
                      >
                        {f}
                      </button>
                    )
                  })}
                </div>
                {state.fee === 'paid' ? (
                  <input
                    type="text"
                    inputMode="decimal"
                    aria-label="Fee amount"
                    placeholder="Amount"
                    value={state.feeAmount}
                    onChange={(e) => onChange({ feeAmount: e.target.value })}
                    className="h-11 min-h-[44px] w-28 rounded-xl border border-border bg-surface px-3 text-body-sm text-text placeholder:text-muted outline-none hover:border-border-hover focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20"
                  />
                ) : null}
              </div>
              {feeError ? <p className="text-caption text-danger">{feeError}</p> : null}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label="Prize"
              placeholder="e.g. ₹1,00,000 + credits"
              value={state.prizes}
              onChange={(e) => onChange({ prizes: e.target.value })}
            />
            <TextField
              label="Eligibility"
              placeholder="e.g. Students, open to all"
              value={state.eligibilityText}
              onChange={(e) => onChange({ eligibilityText: e.target.value })}
            />
          </div>

          <TextField
            label="Tags"
            placeholder="ai, web3, climate"
            value={state.tags}
            onChange={(e) => onChange({ tags: e.target.value })}
          />

          <div>
            <label htmlFor="opp-desc" className="mb-2 block text-body-sm font-medium text-muted">
              Description
            </label>
            <textarea
              id="opp-desc"
              rows={2}
              value={state.description}
              onChange={(e) => onChange({ description: e.target.value })}
              placeholder="Short summary (optional)"
              className={`${inputClass} min-h-[72px] py-2`}
            />
          </div>

          {/* More links */}
          <div className="space-y-2">
            <span className="block text-body-sm font-medium text-muted">More links</span>
            {state.moreLinks.map((lnk, idx) => (
              <div key={`${lnk}-${idx}`} className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate rounded-xl border border-border bg-surface-raised/50 px-3 py-2 text-caption text-text">
                  {lnk}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onChange({ moreLinks: state.moreLinks.filter((_, i) => i !== idx) })
                  }
                  aria-label="Remove link"
                  className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-border text-muted hover:text-text cursor-pointer"
                >
                  <X className="size-4" aria-hidden />
                </button>
              </div>
            ))}
            <div className="flex items-center gap-2">
              <input
                type="url"
                inputMode="url"
                value={draftLink}
                onChange={(e) => setDraftLink(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    addExtraLink()
                  }
                }}
                placeholder="https:// (registration, rules, Discord...)"
                className="h-11 min-h-[44px] flex-1 rounded-xl border border-border bg-surface px-3 text-body-sm text-text placeholder:text-muted outline-none hover:border-border-hover focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20"
              />
              <button
                type="button"
                onClick={addExtraLink}
                aria-label="Add link"
                className="flex h-11 min-h-[44px] shrink-0 items-center gap-1 rounded-xl border border-border bg-surface px-3 text-caption font-medium text-text hover:bg-surface-raised cursor-pointer"
              >
                <Plus className="size-4" aria-hidden /> Add
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}

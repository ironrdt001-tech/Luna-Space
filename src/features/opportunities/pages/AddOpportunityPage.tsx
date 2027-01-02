import { Loader2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { DateTimeInput, type DateTimeValue } from '@/components/patterns/DateTimeInput'
import { Button } from '@/components/ui/Button'
import { Alert, Card } from '@/components/ui/Card'
import { Dialog } from '@/components/ui/Dialog'
import { TextField } from '@/components/ui/Field'
import { Switch } from '@/components/ui/Switch'
import { inputClass } from '@/components/ui/styles'
import { useToast } from '@/components/ui/Toast'
import { useCurrentWorkspace } from '@/features/workspace'
import { formatDateOnly } from '@/lib/dates'
import { MODE_LABELS, type OpportunityType } from '../constants'
import {
  cleanOpportunityUrl,
  EXTRACT_MESSAGES,
  findDuplicateMatch,
  getRun,
  startExtraction,
  toEditorValue,
} from '../extraction'
import { emptyForm, toSavePayload } from '../form'
import { useSaveOpportunity, useViewerTimeZone } from '../hooks'
import {
  AddMoreDetailsSection,
  TypeSegmentedControl,
  type MoreDetailsState,
} from '../components/AddMoreDetailsSection'

const MAX_PASTE = 300_000
const validUrl = (v: string) => /^https?:\/\/\S+$/i.test(v)

type Step = 'link' | 'preview' | 'manual'
type ConfidenceMap = Record<string, 'confirmed' | 'inferred' | 'missing' | 'conflicting'>

interface DraftOpportunity {
  type: OpportunityType
  title: string
  organizer: string
  link: string
  deadline: DateTimeValue
  shareWithWorkspace: boolean
  details: MoreDetailsState
}

function emptyDraft(tz: string, initialUrl = ''): DraftOpportunity {
  const emptyDate: DateTimeValue = { date: '', hasTime: false, time: '', timezone: tz }
  return {
    type: 'hackathon',
    title: '',
    organizer: '',
    link: initialUrl,
    deadline: { ...emptyDate },
    shareWithWorkspace: true,
    details: {
      eventStart: { ...emptyDate },
      eventEnd: { ...emptyDate },
      mode: 'unknown',
      location: '',
      teamMin: '',
      teamMax: '',
      fee: 'unknown',
      feeAmount: '',
      prizes: '',
      eligibilityText: '',
      tags: '',
      description: '',
      moreLinks: [],
    },
  }
}

/**
 * /opportunities/new — Link-first opportunity entry (<10s), inline preview, and short manual fallback.
 */
export function AddOpportunityPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const tz = useViewerTimeZone()
  const ws = useCurrentWorkspace()
  const save = useSaveOpportunity()
  const toast = useToast()

  const initialUrlParam = cleanOpportunityUrl(params.get('url') ?? '')
  const [step, setStep] = useState<Step>('link')
  const [url, setUrl] = useState(initialUrlParam)
  const [fetching, setFetching] = useState(false)
  const [fetchFailed, setFetchFailed] = useState<string | null>(null)
  const [pasteOpen, setPasteOpen] = useState(false)
  const [pasteText, setPasteText] = useState('')
  const [pasteError, setPasteError] = useState<string | null>(null)
  const [urlError, setUrlError] = useState<string | null>(null)

  const [draft, setDraft] = useState<DraftOpportunity>(() => emptyDraft(tz, initialUrlParam))
  const [confidence, setConfidence] = useState<ConfidenceMap>({})
  const [editingField, setEditingField] = useState<string | null>(null)
  const [detailsOpen, setDetailsOpen] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const [duplicate, setDuplicate] = useState<{
    id: string
    title: string
    ownerName: string
  } | null>(null)
  const [bypassDuplicate, setBypassDuplicate] = useState(false)
  const [savedId, setSavedId] = useState<string | null>(null)

  const linkInputRef = useRef<HTMLInputElement>(null)
  const autoStartedRef = useRef(false)

  useEffect(() => {
    document.title = 'Add an opportunity · Luna Space'
    return () => {
      document.title = 'Luna Space'
    }
  }, [])

  const runFetch = async (rawInput: string, text?: string) => {
    const cleaned = cleanOpportunityUrl(rawInput)
    setUrl(cleaned)
    setUrlError(null)
    setFetchFailed(null)
    setDuplicate(null)
    setBypassDuplicate(false)

    if (!validUrl(cleaned)) {
      setUrlError('Paste a full link starting with https://')
      return
    }

    setFetching(true)
    try {
      const dup = await findDuplicateMatch({ url: cleaned }).catch(() => null)
      if (dup) {
        setDuplicate(dup)
        setFetching(false)
        return
      }

      const result = await startExtraction(cleaned, text)
      if (!result.ok || !result.runId || result.thin) {
        setFetchFailed(
          result.code && result.code !== 'LOCAL_ONLY'
            ? (EXTRACT_MESSAGES[result.code] ?? "Couldn't read that page")
            : "Couldn't read that page",
        )
        return
      }

      const run = await getRun(result.runId)
      if (!run) {
        setFetchFailed("Couldn't read that page")
        return
      }

      const nextDraft = emptyDraft(tz, cleaned)
      const nextConf: ConfidenceMap = {}
      const byKey = new Map<string, (typeof run.fields)[number]>()
      for (const f of run.fields) {
        if (!byKey.has(f.field_key)) byKey.set(f.field_key, f)
      }

      const strVal = (key: string) => {
        const f = byKey.get(key)
        if (!f) return ''
        nextConf[key] = f.status
        const v = toEditorValue(key, f.value, tz)
        return typeof v === 'string' ? v : ''
      }

      nextDraft.title = strVal('title')
      nextDraft.organizer = strVal('organizer')
      const modeVal = strVal('mode')
      if (['online', 'offline', 'hybrid'].includes(modeVal)) {
        nextDraft.details.mode = modeVal as MoreDetailsState['mode']
      }
      nextDraft.details.location = strVal('location')
      nextDraft.details.prizes = strVal('prizes')
      nextDraft.details.teamMin = strVal('team_min')
      nextDraft.details.teamMax = strVal('team_max')
      nextDraft.details.eligibilityText = strVal('eligibility_text')
      nextDraft.details.description = strVal('description')
      nextDraft.details.tags = strVal('tracks')

      const regDeadline = byKey.get('registration_deadline') ?? byKey.get('submission_deadline')
      if (regDeadline) {
        nextConf.deadline = regDeadline.status
        const v = toEditorValue(regDeadline.field_key, regDeadline.value, tz)
        if (typeof v === 'object' && 'date' in v) nextDraft.deadline = v
      }

      const startField = byKey.get('event_start')
      if (startField) {
        const v = toEditorValue('event_start', startField.value, tz)
        if (typeof v === 'object' && 'date' in v) nextDraft.details.eventStart = v
      }
      const endField = byKey.get('event_end')
      if (endField) {
        const v = toEditorValue('event_end', endField.value, tz)
        if (typeof v === 'object' && 'date' in v) nextDraft.details.eventEnd = v
      }

      const feeField = byKey.get('fee')
      if (feeField) {
        nextConf.fee = feeField.status
        const v = toEditorValue('fee', feeField.value, tz)
        if (typeof v === 'object' && 'fee' in v) {
          nextDraft.details.fee = v.fee
          nextDraft.details.feeAmount = v.amount
        }
      }

      const extraLinks: string[] = []
      const regUrl = strVal('registration_url')
      const rulesUrl = strVal('rules_url')
      if (regUrl && regUrl !== cleaned) extraLinks.push(regUrl)
      if (rulesUrl && rulesUrl !== cleaned && rulesUrl !== regUrl) extraLinks.push(rulesUrl)
      nextDraft.details.moreLinks = extraLinks

      setDraft(nextDraft)
      setConfidence(nextConf)
      setStep('preview')
    } catch {
      setFetchFailed("Couldn't read that page")
    } finally {
      setFetching(false)
    }
  }

  // Auto-start extraction when opened via share sheet (?url=...)
  useEffect(() => {
    if (initialUrlParam && validUrl(initialUrlParam) && !autoStartedRef.current) {
      autoStartedRef.current = true
      void runFetch(initialUrlParam)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handleSave = async () => {
    setFormError(null)
    if (!draft.title.trim()) {
      setFormError('Add a name for this opportunity.')
      return
    }
    if (
      draft.details.teamMin &&
      draft.details.teamMax &&
      Number(draft.details.teamMin) > Number(draft.details.teamMax)
    ) {
      setFormError('Minimum team size cannot be larger than maximum.')
      return
    }
    if (draft.details.fee === 'paid' && !draft.details.feeAmount.trim()) {
      setFormError('Enter the registration fee amount.')
      return
    }

    if (!bypassDuplicate) {
      const dup = await findDuplicateMatch({
        url: draft.link || undefined,
        title: draft.title,
      }).catch(() => null)
      if (dup) {
        setDuplicate(dup)
        return
      }
    }

    const base = emptyForm(tz)
    const cleanMainUrl = cleanOpportunityUrl(draft.link)
    const [extra1, extra2] = draft.details.moreLinks

    base.type = draft.type
    base.title = draft.title.trim()
    base.organizer = draft.organizer.trim()
    base.officialUrl = validUrl(cleanMainUrl) ? cleanMainUrl : ''
    base.registrationUrl = extra1 && validUrl(extra1) ? extra1 : ''
    base.rulesUrl = extra2 && validUrl(extra2) ? extra2 : ''
    base.visibility = draft.shareWithWorkspace ? 'shared' : 'private'
    base.mode = draft.details.mode
    base.location = draft.details.location.trim()
    base.teamMin = draft.details.teamMin.trim()
    base.teamMax = draft.details.teamMax.trim()
    base.fee = draft.details.fee
    base.feeAmount = draft.details.feeAmount.trim()
    base.prizes = draft.details.prizes.trim()
    base.eligibilityText = draft.details.eligibilityText.trim()
    base.tags = draft.details.tags.trim()
    base.description = draft.details.description.trim()
    if (draft.deadline.date) base.dates.registration_deadline = draft.deadline
    if (draft.details.eventStart.date) base.dates.event_start = draft.details.eventStart
    if (draft.details.eventEnd.date) base.dates.event_end = draft.details.eventEnd

    const payload = toSavePayload(base)
    save.mutate(
      { id: null, payload, sourceUrl: base.officialUrl || null },
      {
        onSuccess: (id) => {
          toast.show('Opportunity added', 'success')
          setSavedId(id)
        },
      },
    )
  }

  const switchToManual = () => {
    const cleaned = cleanOpportunityUrl(url)
    setDraft((prev) => ({
      ...prev,
      link: validUrl(cleaned) ? cleaned : prev.link,
    }))
    setFetchFailed(null)
    setPasteOpen(false)
    setStep('manual')
  }

  const teamLabel =
    draft.details.teamMin && draft.details.teamMax
      ? `${draft.details.teamMin}–${draft.details.teamMax}`
      : draft.details.teamMin
        ? `${draft.details.teamMin}+`
        : draft.details.teamMax
          ? `Up to ${draft.details.teamMax}`
          : ''

  const feeText =
    draft.details.fee === 'free'
      ? 'Free'
      : draft.details.fee === 'paid'
        ? draft.details.feeAmount
          ? `₹${draft.details.feeAmount}`
          : 'Paid'
        : ''

  const isGuess = (k: string) => confidence[k] === 'inferred' || confidence[k] === 'conflicting'

  return (
    <section aria-labelledby="add-opp-title" className="mx-auto w-full max-w-[640px] space-y-6">
      <div className="space-y-2">
        <Link to="/opportunities" className="inline-block text-body-sm text-muted hover:text-text">
          ← Opportunities
        </Link>
        <div className="flex items-center justify-between gap-4">
          <h1 id="add-opp-title" className="font-sans text-h1 text-text">
            Add an opportunity
          </h1>
          <Link to="/opportunities" className="text-body-sm text-muted hover:text-text">
            Cancel
          </Link>
        </div>
      </div>

      {duplicate ? (
        <Alert tone="warning" className="space-y-2">
          <p>
            <span className="font-semibold">{duplicate.ownerName}</span> already added this as{' '}
            <span className="font-medium">&ldquo;{duplicate.title}&rdquo;</span>.
          </p>
          <div className="flex items-center gap-3">
            <Link
              to={`/opportunities/${duplicate.id}`}
              className="text-body-sm font-semibold underline"
            >
              Open it
            </Link>
            <button
              type="button"
              onClick={() => {
                setBypassDuplicate(true)
                setDuplicate(null)
              }}
              className="text-body-sm text-muted hover:text-text cursor-pointer"
            >
              Add anyway
            </button>
          </div>
        </Alert>
      ) : null}

      {step === 'link' ? (
        <Card className="space-y-4">
          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault()
              void runFetch(url)
            }}
            className="space-y-3"
          >
            <div>
              <label
                htmlFor="paste-link-input"
                className="mb-2 block text-body-sm font-medium text-muted"
              >
                Paste a link
              </label>
              <div className="relative">
                <input
                  ref={linkInputRef}
                  id="paste-link-input"
                  type="url"
                  inputMode="url"
                  autoFocus
                  disabled={fetching}
                  value={url}
                  onChange={(e) => {
                    setUrl(e.target.value)
                    if (urlError) setUrlError(null)
                  }}
                  onPaste={(e) => {
                    const pasted = e.clipboardData.getData('text')
                    if (!pasted) return
                    const cleaned = cleanOpportunityUrl(pasted)
                    if (validUrl(cleaned)) {
                      e.preventDefault()
                      setUrl(cleaned)
                      void runFetch(cleaned)
                    }
                  }}
                  placeholder="https://devpost.com/..."
                  className="h-12 min-h-[48px] w-full rounded-xl border border-border bg-surface px-3.5 pr-11 text-body text-text placeholder:text-muted outline-none transition-colors hover:border-border-hover focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 disabled:opacity-60"
                />
                {fetching ? (
                  <span
                    className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-muted"
                    aria-label="Reading link"
                  >
                    <Loader2 className="size-5 animate-spin" />
                  </span>
                ) : null}
              </div>
              {urlError ? <p className="mt-1.5 text-caption text-danger">{urlError}</p> : null}
            </div>

            {url.trim() && !fetchFailed && !pasteOpen ? (
              <div>
                <Button type="submit" size="sm" loading={fetching}>
                  Fetch details
                </Button>
              </div>
            ) : null}

            {fetchFailed ? (
              <div className="rounded-xl border border-border bg-surface-raised/60 p-3.5 space-y-2.5">
                <p className="text-body-sm text-text" data-testid="fallback-reason">
                  {fetchFailed}
                </p>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setPasteOpen(true)}
                    className="text-body-sm font-medium text-primary hover:underline cursor-pointer"
                  >
                    Paste the page text
                  </button>
                  <button
                    type="button"
                    onClick={switchToManual}
                    className="text-body-sm text-muted hover:text-text cursor-pointer"
                  >
                    Enter manually
                  </button>
                </div>
              </div>
            ) : null}

            {pasteOpen ? (
              <div className="space-y-2.5 pt-1" data-testid="paste-panel">
                <label htmlFor="pasted-page" className="block text-body-sm font-medium text-muted">
                  Page text
                </label>
                <textarea
                  id="pasted-page"
                  rows={6}
                  value={pasteText}
                  onChange={(e) => {
                    setPasteText(e.target.value)
                    if (pasteError) setPasteError(null)
                  }}
                  placeholder="Paste the page content here…"
                  className={`${inputClass} min-h-[120px] py-2`}
                />
                {pasteError ? <p className="text-caption text-danger">{pasteError}</p> : null}
                <Button
                  type="button"
                  loading={fetching}
                  onClick={() => {
                    if (pasteText.trim().length < 40) {
                      setPasteError('Paste more of the page text so we can read the details.')
                      return
                    }
                    void runFetch(url, pasteText.slice(0, MAX_PASTE))
                  }}
                >
                  Read page text
                </Button>
              </div>
            ) : null}
          </form>

          {!fetchFailed ? (
            <div className="pt-1">
              <button
                type="button"
                onClick={switchToManual}
                className="text-body-sm text-muted transition-colors hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded cursor-pointer"
              >
                Enter manually
              </button>
            </div>
          ) : null}
        </Card>
      ) : null}

      {step === 'preview' ? (
        <Card className="space-y-5">
          {formError ? <Alert tone="danger">{formError}</Alert> : null}
          {save.error ? <Alert tone="danger">{save.error.message}</Alert> : null}

          <div className="space-y-4">
            {/* Name (inline tap-to-edit) */}
            <div>
              <div className="flex items-center gap-2">
                <span className="text-caption font-medium text-muted">Name</span>
                {isGuess('title') ? (
                  <span className="text-[11px] text-muted">Check this</span>
                ) : null}
              </div>
              {editingField === 'title' ? (
                <input
                  type="text"
                  autoFocus
                  value={draft.title}
                  onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                  onBlur={() => setEditingField(null)}
                  onKeyDown={(e) => e.key === 'Enter' && setEditingField(null)}
                  className="mt-1 h-11 w-full rounded-xl border border-primary bg-surface px-3 text-h3 font-semibold text-text outline-none"
                />
              ) : (
                <button
                  type="button"
                  onClick={() => setEditingField('title')}
                  className="mt-0.5 block w-full text-left text-h2 font-semibold text-text hover:text-primary cursor-pointer"
                >
                  {draft.title || <span className="text-muted font-normal">Add</span>}
                </button>
              )}
            </div>

            {/* Organizer */}
            <div>
              <div className="flex items-center gap-2">
                <span className="text-caption font-medium text-muted">Organizer</span>
                {isGuess('organizer') ? (
                  <span className="text-[11px] text-muted">Check this</span>
                ) : null}
              </div>
              {editingField === 'organizer' ? (
                <input
                  type="text"
                  autoFocus
                  value={draft.organizer}
                  onChange={(e) => setDraft({ ...draft, organizer: e.target.value })}
                  onBlur={() => setEditingField(null)}
                  onKeyDown={(e) => e.key === 'Enter' && setEditingField(null)}
                  className="mt-1 h-11 w-full rounded-xl border border-primary bg-surface px-3 text-body-sm text-text outline-none"
                />
              ) : (
                <button
                  type="button"
                  onClick={() => setEditingField('organizer')}
                  className="mt-0.5 block w-full text-left text-body-sm text-text hover:text-primary cursor-pointer"
                >
                  {draft.organizer || <span className="text-muted">Add</span>}
                </button>
              )}
            </div>

            {/* Preview summary grid: Deadline, Mode/Location, Prize, Team size, Fee */}
            <div className="grid grid-cols-1 gap-3 border-t border-hairline pt-4 sm:grid-cols-2">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-caption font-medium text-muted">Deadline</span>
                  {isGuess('deadline') ? (
                    <span className="text-[11px] text-muted">Check this</span>
                  ) : null}
                </div>
                {editingField === 'deadline' ? (
                  <div className="mt-1">
                    <DateTimeInput
                      label=""
                      value={draft.deadline}
                      onChange={(v) => setDraft({ ...draft, deadline: v })}
                    />
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setEditingField('deadline')}
                    className="mt-0.5 block text-left text-body-sm text-text hover:text-primary cursor-pointer"
                  >
                    {draft.deadline.date ? (
                      formatDateOnly(draft.deadline.date)
                    ) : (
                      <span className="text-muted">Add</span>
                    )}
                  </button>
                )}
              </div>

              <div>
                <div className="flex items-center gap-2">
                  <span className="text-caption font-medium text-muted">Mode</span>
                  {isGuess('mode') ? (
                    <span className="text-[11px] text-muted">Check this</span>
                  ) : null}
                </div>
                <button
                  type="button"
                  onClick={() => setDetailsOpen(true)}
                  className="mt-0.5 block text-left text-body-sm text-text hover:text-primary cursor-pointer"
                >
                  {draft.details.mode !== 'unknown' ? (
                    <>
                      {MODE_LABELS[draft.details.mode]}
                      {draft.details.mode !== 'online' && draft.details.location
                        ? ` · ${draft.details.location}`
                        : ''}
                    </>
                  ) : (
                    <span className="text-muted">Add</span>
                  )}
                </button>
              </div>

              <div>
                <div className="flex items-center gap-2">
                  <span className="text-caption font-medium text-muted">Prize</span>
                  {isGuess('prizes') ? (
                    <span className="text-[11px] text-muted">Check this</span>
                  ) : null}
                </div>
                {editingField === 'prizes' ? (
                  <input
                    type="text"
                    autoFocus
                    value={draft.details.prizes}
                    onChange={(e) =>
                      setDraft({ ...draft, details: { ...draft.details, prizes: e.target.value } })
                    }
                    onBlur={() => setEditingField(null)}
                    onKeyDown={(e) => e.key === 'Enter' && setEditingField(null)}
                    className="mt-1 h-11 w-full rounded-xl border border-primary bg-surface px-3 text-body-sm text-text outline-none"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => setEditingField('prizes')}
                    className="mt-0.5 block w-full truncate text-left text-body-sm text-text hover:text-primary cursor-pointer"
                  >
                    {draft.details.prizes || <span className="text-muted">Add</span>}
                  </button>
                )}
              </div>

              <div>
                <span className="text-caption font-medium text-muted">Team size</span>
                <button
                  type="button"
                  onClick={() => setDetailsOpen(true)}
                  className="mt-0.5 block text-left text-body-sm text-text hover:text-primary cursor-pointer"
                >
                  {teamLabel || <span className="text-muted">Add</span>}
                </button>
              </div>

              <div>
                <div className="flex items-center gap-2">
                  <span className="text-caption font-medium text-muted">Fee</span>
                  {isGuess('fee') ? (
                    <span className="text-[11px] text-muted">Check this</span>
                  ) : null}
                </div>
                <button
                  type="button"
                  onClick={() => setDetailsOpen(true)}
                  className="mt-0.5 block text-left text-body-sm text-text hover:text-primary cursor-pointer"
                >
                  {feeText || <span className="text-muted">Add</span>}
                </button>
              </div>
            </div>
          </div>

          <AddMoreDetailsSection
            expanded={detailsOpen}
            onToggle={() => setDetailsOpen((v) => !v)}
            state={draft.details}
            onChange={(patch) => setDraft({ ...draft, details: { ...draft.details, ...patch } })}
          />

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-hairline pt-4">
            <Button type="button" loading={save.isPending} onClick={() => void handleSave()}>
              Add to Luna
            </Button>
            <Switch
              label={`Share with ${ws.workspaceName}`}
              checked={draft.shareWithWorkspace}
              onCheckedChange={(checked) => setDraft({ ...draft, shareWithWorkspace: checked })}
            />
          </div>
        </Card>
      ) : null}

      {step === 'manual' ? (
        <Card className="space-y-5">
          {formError ? <Alert tone="danger">{formError}</Alert> : null}
          {save.error ? <Alert tone="danger">{save.error.message}</Alert> : null}

          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault()
              void handleSave()
            }}
            className="space-y-4"
          >
            <TypeSegmentedControl
              value={draft.type}
              onChange={(type) => setDraft({ ...draft, type })}
            />

            <TextField
              label="Name"
              placeholder="Smart India Hackathon"
              value={draft.title}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              autoFocus
            />

            <TextField
              label="Link"
              type="url"
              inputMode="url"
              placeholder="https://"
              value={draft.link}
              onChange={(e) => setDraft({ ...draft, link: e.target.value })}
            />

            <DateTimeInput
              label="Deadline"
              value={draft.deadline}
              onChange={(v) => setDraft({ ...draft, deadline: v })}
            />

            <AddMoreDetailsSection
              expanded={detailsOpen}
              onToggle={() => setDetailsOpen((v) => !v)}
              state={draft.details}
              onChange={(patch) => setDraft({ ...draft, details: { ...draft.details, ...patch } })}
            />

            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-hairline pt-4">
              <Button type="submit" loading={save.isPending}>
                Add to Luna
              </Button>
              <Switch
                label={`Share with ${ws.workspaceName}`}
                checked={draft.shareWithWorkspace}
                onCheckedChange={(checked) => setDraft({ ...draft, shareWithWorkspace: checked })}
              />
            </div>
          </form>
        </Card>
      ) : null}

      <Dialog
        open={Boolean(savedId)}
        onOpenChange={(open) => {
          if (!open && savedId) navigate(`/opportunities/${savedId}`, { replace: true })
        }}
        title="Added. Invite your team?"
        description="Share this opportunity with teammates or start forming a team."
        footer={
          <>
            <Button
              variant="ghost"
              onClick={() => {
                if (savedId) navigate(`/opportunities/${savedId}`, { replace: true })
              }}
            >
              Done
            </Button>
            <Button
              onClick={() => {
                if (savedId) navigate(`/opportunities/${savedId}?tab=team`, { replace: true })
              }}
            >
              Invite teammates
            </Button>
          </>
        }
      />
    </section>
  )
}

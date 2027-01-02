import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { DateTimeInput } from '@/components/patterns/DateTimeInput'
import { Button } from '@/components/ui/Button'
import { Alert, Card } from '@/components/ui/Card'
import { Dialog } from '@/components/ui/Dialog'
import { TextField } from '@/components/ui/Field'
import { PageSpinner } from '@/components/ui/Spinner'
import { Switch } from '@/components/ui/Switch'
import { useToast } from '@/components/ui/Toast'
import { useCurrentWorkspace } from '@/features/workspace'
import {
  AddMoreDetailsSection,
  TypeSegmentedControl,
  type MoreDetailsState,
} from '../components/AddMoreDetailsSection'
import { cleanOpportunityUrl } from '../extraction'
import {
  emptyForm,
  formFromOpportunity,
  opportunityFormSchema,
  toSavePayload,
  type OpportunityFormValues,
} from '../form'
import { useOpportunity, useSaveOpportunity, useViewerTimeZone } from '../hooks'

/** /opportunities/new/manual and /opportunities/:id/edit */
export function OpportunityFormPage() {
  const { id } = useParams()
  const existing = useOpportunity(id ?? '')
  if (id && existing.isPending) return <PageSpinner />
  if (id && (existing.error || !existing.data)) {
    return (
      <Alert tone="danger">
        This opportunity doesn&apos;t exist or you don&apos;t have access.
      </Alert>
    )
  }
  return <OpportunityForm id={id ?? null} initial={existing.data ?? null} />
}

function OpportunityForm({
  id,
  initial,
}: {
  id: string | null
  initial: Parameters<typeof formFromOpportunity>[0] | null
}) {
  const tz = useViewerTimeZone()
  const ws = useCurrentWorkspace()
  const navigate = useNavigate()
  const toast = useToast()
  const save = useSaveOpportunity()
  const [params] = useSearchParams()
  const fallbackReason = params.get('reason')?.slice(0, 200) ?? null
  const prefillUrl = cleanOpportunityUrl(params.get('url') ?? '')

  const form = useForm<OpportunityFormValues>({
    resolver: zodResolver(opportunityFormSchema),
    defaultValues: initial
      ? formFromOpportunity(initial, tz)
      : {
          ...emptyForm(tz),
          officialUrl: /^https?:\/\/\S+$/i.test(prefillUrl) ? prefillUrl.slice(0, 2048) : '',
        },
  })

  const [detailsOpen, setDetailsOpen] = useState(Boolean(id))
  const [savedId, setSavedId] = useState<string | null>(null)
  const errors = form.formState.errors
  const values = useWatch({ control: form.control })

  const initialMoreLinks = [initial?.registration_url, initial?.rules_url].filter(
    (v): v is string => Boolean(v),
  )
  const [moreLinks, setMoreLinks] = useState<string[]>(initialMoreLinks)

  useEffect(() => {
    document.title = `${id ? 'Edit' : 'Add an'} opportunity · Luna Space`
    return () => {
      document.title = 'Luna Space'
    }
  }, [id])

  const onSubmit = form.handleSubmit((v) => {
    const payload = toSavePayload({
      ...v,
      registrationUrl: moreLinks[0] ?? v.registrationUrl,
      rulesUrl: moreLinks[1] ?? v.rulesUrl,
    })
    save.mutate(
      { id, payload, sourceUrl: v.officialUrl || moreLinks[0] || null },
      {
        onSuccess: (nextId) => {
          toast.show(id ? 'Opportunity updated' : 'Opportunity added', 'success')
          if (id) {
            navigate(`/opportunities/${nextId}`, { replace: true })
          } else {
            setSavedId(nextId)
          }
        },
      },
    )
  })

  const emptyDate = { date: '', hasTime: false, time: '', timezone: tz }
  const detailsState: MoreDetailsState = {
    eventStart: (values.dates?.event_start as MoreDetailsState['eventStart']) ?? emptyDate,
    eventEnd: (values.dates?.event_end as MoreDetailsState['eventEnd']) ?? emptyDate,
    mode: (values.mode as MoreDetailsState['mode']) ?? 'unknown',
    location: values.location ?? '',
    teamMin: values.teamMin ?? '',
    teamMax: values.teamMax ?? '',
    fee: (values.fee as MoreDetailsState['fee']) ?? 'unknown',
    feeAmount: values.feeAmount ?? '',
    prizes: values.prizes ?? '',
    eligibilityText: values.eligibilityText ?? '',
    tags: values.tags ?? '',
    description: values.description ?? '',
    moreLinks,
  }

  return (
    <section className="mx-auto w-full max-w-[640px] space-y-6" aria-labelledby="opp-form-title">
      <div className="space-y-2">
        <Link
          to={id ? `/opportunities/${id}` : '/opportunities'}
          className="inline-block text-body-sm text-muted hover:text-text"
        >
          ← {id ? 'Back' : 'Opportunities'}
        </Link>
        <div className="flex items-center justify-between gap-4">
          <h1 id="opp-form-title" className="font-sans text-h1 text-text">
            {id ? 'Edit opportunity' : 'Add an opportunity'}
          </h1>
          <Link
            to={id ? `/opportunities/${id}` : '/opportunities'}
            className="text-body-sm text-muted hover:text-text"
          >
            Cancel
          </Link>
        </div>
      </div>

      {!id && fallbackReason ? (
        <Alert tone="warning" data-testid="fallback-reason">
          Couldn&apos;t read that page: {fallbackReason}
        </Alert>
      ) : null}
      {save.error ? <Alert tone="danger">{save.error.message}</Alert> : null}

      <Card>
        <form noValidate onSubmit={onSubmit} className="space-y-4">
          <Controller
            control={form.control}
            name="type"
            render={({ field }) => (
              <TypeSegmentedControl value={field.value} onChange={field.onChange} />
            )}
          />

          <TextField label="Name" error={errors.title?.message} {...form.register('title')} />

          <TextField
            label="Link"
            type="url"
            inputMode="url"
            placeholder="https://"
            error={errors.officialUrl?.message}
            {...form.register('officialUrl')}
          />

          <Controller
            control={form.control}
            name="dates.registration_deadline"
            render={({ field, fieldState }) => (
              <DateTimeInput
                label="Deadline"
                value={field.value ?? emptyDate}
                onChange={field.onChange}
                error={fieldState.error?.message}
              />
            )}
          />

          <AddMoreDetailsSection
            expanded={detailsOpen}
            onToggle={() => setDetailsOpen((v) => !v)}
            state={detailsState}
            teamError={errors.teamMax?.message ?? errors.teamMin?.message}
            feeError={errors.feeAmount?.message}
            onChange={(patch) => {
              if (patch.eventStart !== undefined)
                form.setValue('dates.event_start', patch.eventStart)
              if (patch.eventEnd !== undefined) form.setValue('dates.event_end', patch.eventEnd)
              if (patch.mode !== undefined) form.setValue('mode', patch.mode)
              if (patch.location !== undefined) form.setValue('location', patch.location)
              if (patch.teamMin !== undefined) form.setValue('teamMin', patch.teamMin)
              if (patch.teamMax !== undefined) form.setValue('teamMax', patch.teamMax)
              if (patch.fee !== undefined) form.setValue('fee', patch.fee)
              if (patch.feeAmount !== undefined) form.setValue('feeAmount', patch.feeAmount)
              if (patch.prizes !== undefined) form.setValue('prizes', patch.prizes)
              if (patch.eligibilityText !== undefined)
                form.setValue('eligibilityText', patch.eligibilityText)
              if (patch.tags !== undefined) form.setValue('tags', patch.tags)
              if (patch.description !== undefined) form.setValue('description', patch.description)
              if (patch.moreLinks !== undefined) setMoreLinks(patch.moreLinks)
            }}
          />

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-hairline pt-4">
            <Button type="submit" loading={save.isPending}>
              {id ? 'Save changes' : 'Add to Luna'}
            </Button>
            <Controller
              control={form.control}
              name="visibility"
              render={({ field }) => (
                <Switch
                  label={`Share with ${ws.workspaceName}`}
                  checked={field.value === 'shared'}
                  onCheckedChange={(checked) => field.onChange(checked ? 'shared' : 'private')}
                />
              )}
            />
          </div>
        </form>
      </Card>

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

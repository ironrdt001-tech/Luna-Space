import { Gift, Lock, MapPin, Users, Wifi } from 'lucide-react'
import { Link } from 'react-router'
import { AtmosphericCover } from '@/components/patterns/AtmosphericCover'
import { CountdownRing } from '@/components/patterns/CountdownRing'
import { formatDateOnly } from '@/lib/dates'
import { MODE_LABELS } from '../constants'
import { feeLabel, nextDeadline, teamSizeLabel, type Opportunity } from '../model'

const RING_WINDOW_DAYS = 30

function countdownText(daysLeft: number | null, passed: boolean): string {
  if (daysLeft === null) return ''
  if (passed) return 'Closed'
  if (daysLeft <= 0) return 'Due today'
  if (daysLeft === 1) return '1 day left'
  return `${daysLeft} days left`
}

/** At-a-glance opportunity card for lists: name, organizer, countdown, mode/location, prize, team size, fee. */
export function OpportunityCard({
  opp,
  viewerTz,
}: {
  opp: Opportunity
  viewerTz: string
  showStatusMenu?: boolean
}) {
  const deadline = nextDeadline(opp, viewerTz)
  const team = teamSizeLabel(opp.team_min, opp.team_max)
  const fee = feeLabel(opp)
  const prize = opp.prizes?.split(/\n|;|•/)[0]?.trim()
  const days = deadline?.info.daysLeft ?? null
  const passed = deadline?.info.urgency === 'passed'
  const isUnderThreeDays = !passed && days !== null && days < 3
  const deadlineText = countdownText(days, passed)

  return (
    <article
      className="panel block overflow-hidden rounded-[20px] border border-border bg-surface p-0 shadow-card transition-all hover:border-border-hover"
      data-testid="opportunity-card"
    >
      <div className="relative overflow-hidden rounded-t-[inherit]">
        <AtmosphericCover name={opp.title} urgent={isUnderThreeDays} className="h-20" />
      </div>

      <div className="relative px-5 pb-5">
        <div className="-mt-7 mb-2 flex items-end justify-between gap-2">
          <div className="relative z-10 inline-flex items-center justify-center rounded-full border-[3px] border-[var(--color-surface)] bg-[#18181b] p-1 shadow-[0_4px_12px_rgba(0,0,0,0.18)]">
            {deadline && days !== null ? (
              <CountdownRing
                fraction={passed ? 0 : Math.min(1, days / RING_WINDOW_DAYS)}
                label={passed ? '—' : days <= 0 ? '!' : String(days)}
                sub={passed ? 'closed' : days === 1 ? 'day' : days <= 0 ? 'today' : 'days'}
                size={52}
                tone={
                  passed
                    ? 'passed'
                    : isUnderThreeDays
                      ? 'urgent'
                      : deadline.info.urgency === 'week'
                        ? 'soon'
                        : 'calm'
                }
              />
            ) : (
              <CountdownRing fraction={0} label="—" sub="no date" size={52} tone="calm" />
            )}
          </div>
        </div>

        <div className="flex items-start gap-2">
          <h2 className="flex-1 text-h3 font-semibold text-text">
            <Link to={`/opportunities/${opp.id}`} className="hover:text-primary">
              {opp.title}
            </Link>
          </h2>
          {opp.visibility === 'private' ? (
            <Lock className="mt-1 size-3.5 shrink-0 text-muted" aria-label="Private" />
          ) : null}
        </div>

        {opp.organizer ? <p className="mt-0.5 text-caption text-muted">{opp.organizer}</p> : null}

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {opp.mode !== 'unknown' || opp.location ? (
            <span className="inline-flex items-center gap-1 rounded-md border border-black/[0.06] bg-[#f0f0f3] px-2 py-0.5 text-caption text-[#52525b] dark:border-transparent dark:bg-hairline dark:text-muted">
              {opp.mode === 'online' ? (
                <Wifi className="size-3" aria-hidden />
              ) : (
                <MapPin className="size-3" aria-hidden />
              )}
              {opp.mode !== 'unknown' ? MODE_LABELS[opp.mode] : 'Location'}
              {opp.location ? ` · ${opp.location}` : ''}
            </span>
          ) : null}
          {prize ? (
            <span className="inline-flex max-w-48 items-center gap-1 rounded-md border border-black/[0.06] bg-[#f0f0f3] px-2 py-0.5 text-caption text-text dark:border-transparent dark:bg-hairline">
              <Gift className="size-3 shrink-0 text-primary" aria-hidden />
              <span className="truncate">{prize}</span>
            </span>
          ) : null}
          {team ? (
            <span className="inline-flex items-center gap-1 rounded-md border border-black/[0.06] bg-[#f0f0f3] px-2 py-0.5 text-caption text-[#52525b] dark:border-transparent dark:bg-hairline dark:text-muted">
              <Users className="size-3" aria-hidden /> {team}
            </span>
          ) : null}
          {fee ? (
            <span className="rounded-md border border-black/[0.06] bg-[#f0f0f3] px-2 py-0.5 text-caption text-[#52525b] dark:border-transparent dark:bg-hairline dark:text-muted">
              {fee}
            </span>
          ) : null}
        </div>

        {deadline ? (
          <div className="mt-3 flex items-center justify-between gap-2 border-t border-hairline/60 pt-2.5 text-caption">
            <span className={isUnderThreeDays ? 'font-medium text-warning' : 'text-muted'}>
              {deadlineText}
            </span>
            <span className="text-muted">
              {deadline.value.all_day && deadline.value.on_date
                ? formatDateOnly(deadline.value.on_date)
                : ''}
            </span>
          </div>
        ) : null}
      </div>
    </article>
  )
}

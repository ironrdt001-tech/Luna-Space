import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Bookmark,
  BookmarkCheck,
  Calendar,
  ExternalLink,
  Plus,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react'
import { useState } from 'react'
import { Card } from '@/components/ui/Card'
import { useToast } from '@/components/ui/Toast'
import { useAuth } from '@/features/auth'
import { formatDateOnly, isDateOnly } from '@/lib/dates'
import { LOCAL_MODE } from '@/lib/local-backend'
import { isExtraTablesReady, rawFrom } from '@/lib/supabase'
import { AddCampusHackathonDialog } from './AddCampusHackathonDialog'
import {
  LS_DISMISSED_KEY,
  type RadarFilterTab,
  type RadarHackathonRow,
  useRadarHackathons,
  useSaveForTeam,
  useTeamHackathons,
} from './radarTeamData'
import { TeamWorkspaceDrawer } from './TeamWorkspaceDrawer'

const FILTER_TABS: ReadonlyArray<{ id: RadarFilterTab; label: string }> = [
  { id: 'for_you', label: 'For You' },
  { id: 'online', label: 'Online' },
  { id: 'my_city', label: 'My City' },
  { id: 'my_campus', label: 'My Campus' },
]

function formatHackDateRange(start: string | null, end: string): string {
  const startOnly = start ? start.slice(0, 10) : null
  const endOnly = end.slice(0, 10)
  const fmt = (d: string) => (isDateOnly(d) ? formatDateOnly(d) : d)
  if (!startOnly || startOnly === endOnly) return fmt(endOnly)
  return `${fmt(startOnly)} – ${fmt(endOnly)}`
}

export function HackathonRadar() {
  const { user } = useAuth()
  const qc = useQueryClient()
  const toast = useToast()

  const [tab, setTab] = useState<RadarFilterTab>('for_you')
  const [addOpen, setAddOpen] = useState(false)
  const [activeHackathonId, setActiveHackathonId] = useState<string | null>(null)

  const radarQuery = useRadarHackathons(tab)
  const teamHacksQuery = useTeamHackathons()
  const saveForTeam = useSaveForTeam()

  const actionMutation = useMutation({
    mutationFn: async ({
      hackathonId,
      action,
    }: {
      hackathonId: string
      action: 'clicked' | 'dismissed'
    }) => {
      if (!user) return
      if (!LOCAL_MODE && !isExtraTablesReady()) {
        if (action === 'dismissed') {
          try {
            const raw = localStorage.getItem(LS_DISMISSED_KEY)
            const cur = raw ? (JSON.parse(raw) as string[]) : []
            if (!cur.includes(hackathonId)) {
              localStorage.setItem(LS_DISMISSED_KEY, JSON.stringify([...cur, hackathonId]))
            }
          } catch {
            // Ignore storage errors.
          }
        }
        return
      }
      const { error } = await rawFrom('user_hackathon_actions').upsert(
        {
          user_id: user.id,
          hackathon_id: hackathonId,
          action,
        },
        { onConflict: 'user_id,hackathon_id' },
      )
      if (error) throw new Error(error.message)
    },
    onSuccess: (_data, vars) => {
      if (vars.action === 'dismissed') {
        void qc.invalidateQueries({ queryKey: ['radar', 'hackathons'] })
      }
    },
  })

  const hackathons = radarQuery.data ?? []
  const teamHackathons = teamHacksQuery.data ?? []
  const teamHackByHackId = new Map(teamHackathons.map((th) => [th.hackathon_id, th]))

  const activeHackathon: RadarHackathonRow | null =
    hackathons.find((h) => h.id === activeHackathonId) ?? null
  const activeTeamHackathon = activeHackathonId
    ? (teamHackByHackId.get(activeHackathonId) ?? null)
    : null

  const handleSaveOrOpen = (hackathon: RadarHackathonRow) => {
    const existing = teamHackByHackId.get(hackathon.id)
    if (existing) {
      setActiveHackathonId(hackathon.id)
      return
    }
    saveForTeam.mutate(hackathon.id, {
      onSuccess: () => {
        setActiveHackathonId(hackathon.id)
        toast.show('Saved for team · Submission checklist ready', 'success')
      },
      onError: (err) => toast.show(err.message, 'error'),
    })
  }

  return (
    <section aria-labelledby="hackathon-radar-heading" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="hackathon-radar-heading" className="text-h2 font-semibold text-text">
            Hackathon Radar
          </h2>
          <p className="text-caption text-muted">Matched to your team’s skills, city & campus</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="tablist"
            aria-label="Hackathon Radar filter"
            className="inline-flex items-center rounded-full border border-border bg-surface-muted/70 p-0.5"
          >
            {FILTER_TABS.map((item) => {
              const active = tab === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(item.id)}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition cursor-pointer ${
                    active ? 'bg-primary text-on-primary shadow-sm' : 'text-muted hover:text-text'
                  }`}
                >
                  {item.label}
                </button>
              )
            })}
          </div>

          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-text transition hover:border-primary/40 hover:text-primary cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden />
            Add Campus Hackathon
          </button>
        </div>
      </div>

      {radarQuery.isPending ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {[0, 1].map((i) => (
            <Card key={i} className="h-44 animate-pulse bg-surface-muted/50">
              <div className="sr-only">Loading hackathon match</div>
            </Card>
          ))}
        </div>
      ) : radarQuery.error ? (
        <Card className="p-4 text-sm text-muted">Could not load Hackathon Radar right now.</Card>
      ) : hackathons.length === 0 ? (
        <Card className="p-5 text-sm text-muted">
          No upcoming hackathons in this view yet. Try another tab or add a campus hackathon.
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {hackathons.map((h) => {
            const saved = teamHackByHackId.get(h.id)
            return (
              <Card
                key={h.id}
                className="group relative flex flex-col justify-between gap-3.5 border border-cyan-600/30 dark:border-cyan-500/30 bg-surface p-4 transition hover:border-cyan-600/50 dark:hover:border-cyan-400/50"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 rounded-full border border-cyan-600/30 dark:border-cyan-500/30 bg-cyan-500/12 dark:bg-cyan-500/10 px-2 py-0.5 text-[11px] font-semibold text-cyan-800 dark:text-cyan-300">
                        <Sparkles className="h-3 w-3" aria-hidden />
                        {h.match_score}% · {h.match_reason}
                      </span>
                      <span className="rounded-full border border-border bg-surface-muted px-2 py-0.5 text-[11px] font-medium capitalize text-muted">
                        {h.mode}
                        {h.city ? ` · ${h.city}` : ''}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        actionMutation.mutate({ hackathonId: h.id, action: 'dismissed' })
                      }
                      aria-label={`Dismiss ${h.title}`}
                      className="rounded-lg p-1 text-muted opacity-70 transition hover:bg-surface-muted hover:text-text hover:opacity-100 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div>
                    <h3 className="text-body font-semibold text-text line-clamp-1">{h.title}</h3>
                    <p className="mt-0.5 text-caption text-muted line-clamp-1">
                      {h.organizer}
                      {h.college ? ` · ${h.college}` : ''} · {h.source}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-caption text-muted">
                    <span className="inline-flex items-center gap-1 text-amber-800 dark:text-amber-300 font-medium">
                      <Trophy className="h-3.5 w-3.5" aria-hidden />
                      {h.prize_label}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5" aria-hidden />
                      {formatHackDateRange(h.start_date, h.end_date)}
                    </span>
                  </div>

                  {h.tags.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {h.tags.slice(0, 4).map((tag) => (
                        <span
                          key={tag}
                          className="rounded-md border border-border bg-surface-muted/70 px-2 py-0.5 text-[11px] text-muted"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  ) : null}
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-border/70 pt-3">
                  <button
                    type="button"
                    onClick={() => handleSaveOrOpen(h)}
                    disabled={saveForTeam.isPending}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                      saved
                        ? 'border-primary/40 bg-primary/15 text-primary hover:bg-primary/20'
                        : 'border-border bg-surface-muted/60 text-text hover:border-primary/40 hover:text-primary'
                    }`}
                  >
                    {saved ? (
                      <>
                        <BookmarkCheck className="h-3.5 w-3.5" aria-hidden />
                        Saved · Checklist
                      </>
                    ) : (
                      <>
                        <Bookmark className="h-3.5 w-3.5" aria-hidden />
                        Save for Team
                      </>
                    )}
                  </button>

                  <a
                    href={h.url || '#'}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => actionMutation.mutate({ hackathonId: h.id, action: 'clicked' })}
                    className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary transition hover:opacity-90"
                  >
                    Explore
                    <ExternalLink className="h-3 w-3" aria-hidden />
                  </a>
                </div>
              </Card>
            )
          })}
        </div>
      )}

      <AddCampusHackathonDialog open={addOpen} onOpenChange={setAddOpen} />

      <TeamWorkspaceDrawer
        hackathon={activeHackathon}
        teamHackathon={activeTeamHackathon}
        onClose={() => setActiveHackathonId(null)}
      />
    </section>
  )
}

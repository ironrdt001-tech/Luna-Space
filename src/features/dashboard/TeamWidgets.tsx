import { useQuery } from '@tanstack/react-query'
import { CalendarCheck, CheckCheck, Flame, Plus, Send } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { Avatar } from '@/components/ui/Avatar'
import { Button } from '@/components/ui/Button'
import { Skeleton } from '@/components/ui/Skeleton'
import { useAuth } from '@/features/auth'
import { useMyProfile, useViewerTimeZone, ProfileCard } from '@/features/profile'
import { useCurrentWorkspace, useMembers, type Member } from '@/features/workspace'
import { toAppError } from '@/lib/errors'
import { requireSupabase } from '@/lib/supabase'
import { weekStartInstant, weekStreak } from './recap'

const MAX_VISIBLE_AVATARS = 6

/** Who's in the workspace (ADR 0019): compact avatar row + single invite flow. */
export function TeamCard() {
  const { user } = useAuth()
  const ws = useCurrentWorkspace()
  const myProfile = useMyProfile()
  const membersQuery = useMembers(ws.workspaceId)
  const navigate = useNavigate()
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const orderedMembers = useMemo<Member[]>(() => {
    const raw = membersQuery.data ?? []
    const hasMe = user ? raw.some((m) => m.userId === user.id) : true

    const fallbackMe: Member | null =
      user && !hasMe
        ? {
            userId: user.id,
            seat: 1,
            role: ws.role,
            joinedAt: user.created_at ?? new Date().toISOString(),
            displayName:
              myProfile.data?.display_name ??
              (user.user_metadata?.full_name as string | undefined) ??
              user.email?.split('@')[0] ??
              'You',
            avatarPath: myProfile.data?.avatar_path ?? null,
          }
        : null

    const combined = fallbackMe ? [fallbackMe, ...raw] : [...raw]
    if (!user) return combined

    // Put the current user first, then remaining members in seat/join order.
    const me = combined.find((m) => m.userId === user.id)
    const others = combined.filter((m) => m.userId !== user.id)
    return me ? [me, ...others] : combined
  }, [membersQuery.data, user, ws.role, myProfile.data])

  const totalCount = orderedMembers.length
  const isSolo = totalCount <= 1
  const visibleMembers = orderedMembers.slice(0, MAX_VISIBLE_AVATARS)
  const overflowCount = Math.max(0, totalCount - MAX_VISIBLE_AVATARS)
  const selectedMember = orderedMembers.find((m) => m.userId === selectedId) ?? null

  const openInvite = () => {
    void navigate('/settings/workspace')
  }

  return (
    <section aria-labelledby="team-title" className="panel space-y-3.5 p-5" data-testid="team-card">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h2 id="team-title" className="text-body font-semibold text-text">
            Your team
          </h2>
          <span
            className="inline-flex h-[22px] min-w-[22px] items-center justify-center rounded-full border border-btn-primary/30 bg-btn-primary/15 px-1.5 text-[11px] font-semibold text-warning"
            aria-label={`${totalCount} ${totalCount === 1 ? 'member' : 'members'}`}
          >
            {totalCount}
          </span>
        </div>

        {!isSolo ? (
          <button
            type="button"
            onClick={openInvite}
            className="inline-flex min-h-[44px] items-center rounded-lg px-2.5 text-body-sm font-medium text-warning transition-colors hover:bg-hairline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            Invite
          </button>
        ) : null}
      </div>

      {membersQuery.isPending && orderedMembers.length === 0 ? (
        <div className="flex items-center gap-3">
          <Skeleton className="size-11 rounded-full" />
          <Skeleton className="size-11 rounded-full" />
        </div>
      ) : (
        <>
          <ul aria-label="Team members" className="flex flex-wrap items-start gap-3">
            {visibleMembers.map((m) => {
              const isMe = m.userId === user?.id
              const roleLabel = m.role === 'owner' ? 'Owner' : 'Member'
              const isSelected = selectedId === m.userId
              return (
                <li key={m.userId} className="group relative flex flex-col items-center gap-1">
                  {isMe ? (
                    <button
                      type="button"
                      onClick={() => setSelectedId((prev) => (prev === m.userId ? null : m.userId))}
                      onBlur={() => setSelectedId((prev) => (prev === m.userId ? null : prev))}
                      title={`${m.displayName} · ${roleLabel}`}
                      aria-label={`${m.displayName} (You), ${roleLabel}`}
                      aria-expanded={isSelected}
                      className="inline-flex size-11 items-center justify-center rounded-full transition-transform duration-150 hover:scale-[1.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
                    >
                      <Avatar src={m.avatarPath} name={m.displayName} size="md" />
                    </button>
                  ) : (
                    <ProfileCard userId={m.userId} label={m.displayName}>
                      <span
                        title={`${m.displayName} · ${roleLabel}`}
                        className="inline-flex size-11 items-center justify-center rounded-full transition-transform duration-150 hover:scale-[1.04]"
                      >
                        <Avatar src={m.avatarPath} name={m.displayName} size="md" />
                      </span>
                    </ProfileCard>
                  )}
                  {isMe ? (
                    <span className="text-[11px] font-medium leading-none text-muted">You</span>
                  ) : null}
                  <span
                    role="tooltip"
                    className={`pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 -translate-x-1/2 whitespace-nowrap rounded-lg border border-border bg-surface-raised px-2.5 py-1.5 text-caption shadow-md transition-opacity duration-150 ${
                      isSelected
                        ? 'opacity-100'
                        : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100'
                    }`}
                  >
                    <span className="font-medium text-text">{m.displayName}</span>
                    <span className="text-muted"> · {roleLabel}</span>
                  </span>
                </li>
              )
            })}

            {overflowCount > 0 ? (
              <li className="flex flex-col items-center gap-1">
                <span
                  aria-label={`${overflowCount} more teammates`}
                  title={orderedMembers
                    .slice(MAX_VISIBLE_AVATARS)
                    .map((m) => m.displayName)
                    .join(', ')}
                  className="inline-flex size-11 items-center justify-center rounded-full border border-border bg-surface-raised text-caption font-semibold text-text-secondary"
                >
                  +{overflowCount}
                </span>
              </li>
            ) : null}

            <li className="flex flex-col items-center gap-1">
              <button
                type="button"
                onClick={openInvite}
                aria-label="Invite a teammate"
                title="Invite a teammate"
                className="inline-flex size-11 items-center justify-center rounded-full border border-dashed border-border-strong text-muted transition-colors duration-150 hover:border-btn-primary hover:text-warning focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
              >
                <Plus className="size-4" aria-hidden />
              </button>
            </li>
          </ul>

          {selectedMember ? (
            <p className="sr-only" aria-live="polite">
              {selectedMember.displayName}, {selectedMember.role === 'owner' ? 'Owner' : 'Member'}
            </p>
          ) : null}

          {isSolo ? (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <p className="text-body-sm text-muted">It&apos;s just you so far.</p>
              <Button variant="secondary" size="md" onClick={openInvite}>
                Invite a teammate
              </Button>
            </div>
          ) : null}
        </>
      )}
    </section>
  )
}

/** "This week together": tasks done, applications, submissions, and a weekly streak. */
export function WeeklyRecap() {
  const { workspaceId } = useCurrentWorkspace()
  const tz = useViewerTimeZone()
  const recap = useQuery({
    queryKey: ['dashboard', 'recap', workspaceId, tz],
    queryFn: async () => {
      const db = requireSupabase()
      const start = weekStartInstant(tz).toISOString()
      const since = new Date(Date.now() - 16 * 7 * 86_400_000).toISOString()
      const [done, changes] = await Promise.all([
        db
          .from('tasks')
          .select('completed_at')
          .gte('completed_at', since)
          .is('deleted_at', null)
          .limit(5000),
        db
          .from('activity_log')
          .select('metadata')
          .eq('action', 'opportunity.status_changed')
          .gte('created_at', start)
          .limit(500),
      ])
      const error = done.error ?? changes.error
      if (error) throw toAppError(error)
      const completed = (done.data ?? []).map((t) => t.completed_at!).filter(Boolean)
      const to = (changes.data ?? []).map((c) => (c.metadata as { to?: string } | null)?.to)
      return {
        tasksThisWeek: completed.filter((iso) => iso >= start).length,
        applied: to.filter((s) => s === 'registered').length,
        submitted: to.filter((s) => s === 'submitted').length,
        streak: weekStreak(completed, tz),
      }
    },
  })
  const r = recap.data
  const stats = [
    { icon: CheckCheck, label: 'tasks done', value: r?.tasksThisWeek },
    { icon: CalendarCheck, label: 'applications', value: r?.applied },
    { icon: Send, label: 'submissions', value: r?.submitted },
  ]

  return (
    <section
      aria-labelledby="recap-title"
      className="panel panel-corner space-y-4 p-5"
      data-testid="weekly-recap"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 id="recap-title" className="text-body font-medium">
          This week together
        </h2>
        {r && r.streak > 0 ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-warning/15 px-2.5 py-1 text-caption font-medium text-warning">
            <Flame className="size-3.5" aria-hidden /> {r.streak}-week streak
          </span>
        ) : null}
      </div>
      {recap.error ? (
        <p className="text-body-sm text-danger">Couldn&apos;t load this week.</p>
      ) : (
        <ul className="grid grid-cols-3 gap-2">
          {stats.map((s) => (
            <li
              key={s.label}
              className="flex flex-col items-center rounded-[16px] border border-hairline bg-[var(--control-fill)] px-2 py-3 text-center"
            >
              <s.icon className="size-4 text-highlight" aria-hidden />
              {s.value === undefined ? (
                <Skeleton className="my-1 h-7 w-8" />
              ) : (
                <span className="stat-number text-[26px] leading-8">{s.value}</span>
              )}
              <span className="text-caption text-muted">{s.label}</span>
            </li>
          ))}
        </ul>
      )}
      {r && r.tasksThisWeek + r.applied + r.submitted === 0 ? (
        <p className="text-caption text-muted">
          A fresh week. Finish a task or send an application to start the count.
        </p>
      ) : null}
    </section>
  )
}

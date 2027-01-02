import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/features/auth'
import { useMembers, useMembership } from '@/features/workspace'
import { daysBetween, todayIn } from '@/lib/dates'
import { toAppError } from '@/lib/errors'
import { LOCAL_MODE } from '@/lib/local-backend'
import { enableRadarWebPush, showRadarOSNotification } from '@/lib/push'
import { isExtraTablesReady, rawFrom, requireSupabase } from '@/lib/supabase'
import { notificationKeys, type Notification } from './hooks'

const RADAR_ENABLED_KEY = 'luna.notifications.radar.enabled'

export function readRadarEnabled(): boolean {
  try {
    const raw = localStorage.getItem(RADAR_ENABLED_KEY)
    if (raw === 'true') return true
    if (raw === 'false') return false
  } catch {
    // Ignore storage access errors.
  }
  return false
}

export function writeRadarEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(RADAR_ENABLED_KEY, enabled ? 'true' : 'false')
  } catch {
    // Ignore storage access errors.
  }
}

export function useEnableRadarAlerts() {
  const { user } = useAuth()
  return useMutation({
    mutationFn: async () => {
      const subscription = await enableRadarWebPush()
      if (!LOCAL_MODE && !isExtraTablesReady() && user?.id) {
        const { error } = await rawFrom('push_subscriptions').insert({
          user_id: user.id,
          platform: 'web',
          subscription,
        })
        if (error) throw toAppError(error)
      } else {
        const { error } = await requireSupabase().rpc('save_radar_push_subscription', {
          p_subscription: subscription as never,
          p_platform: 'web',
        })
        if (error) throw toAppError(error)
      }
      writeRadarEnabled(true)
      return subscription
    },
  })
}

function synthesizeFreshLocalCopy(
  hackathon: {
    title: string
    organizer: string
    prize_label: string
    end_date: string
    mode: string
    city: string | null
    tags: string[]
    match_reason: string
  },
  userName: string,
  teammateNames: string[],
  recentTitles: string[],
): { title: string; body: string } {
  const days = Math.max(0, daysBetween(todayIn('Asia/Kolkata'), hackathon.end_date))
  const timeLeft = days === 0 ? 'closes tonight' : days === 1 ? '1 day left' : `${days} days left`
  const skillHook = hackathon.tags[0] ?? 'your stack'
  const teamHook = teammateNames[0] ? `${userName} + ${teammateNames[0]}` : userName
  const placeHook = hackathon.city ? `${hackathon.city} (${hackathon.mode})` : hackathon.mode

  const candidates: Array<{ title: string; body: string }> = [
    {
      title: `${hackathon.prize_label || 'Prizes'} on the line at ${hackathon.organizer}`,
      body: `${hackathon.title} (${timeLeft}) lines up with ${skillHook}. Ship a build with ${teamHook}.`,
    },
    {
      title: `${skillHook} build window: ${hackathon.title}`,
      body: `${hackathon.organizer} is ${placeHook} — ${hackathon.match_reason}, ${timeLeft}.`,
    },
    {
      title: `${teamHook}: ${timeLeft} for ${hackathon.organizer}`,
      body: `${hackathon.title} matches ${hackathon.tags.slice(0, 2).join(' + ')} (${hackathon.prize_label || 'Grants'}).`,
    },
    {
      title: `${hackathon.title} fits your ${skillHook} lane`,
      body: `Hosted ${placeHook} by ${hackathon.organizer} · ${hackathon.prize_label || 'Open prizes'} · ${timeLeft}.`,
    },
    {
      title: `${hackathon.organizer} (${hackathon.prize_label || 'Grants'}) — ${timeLeft}`,
      body: `Strong overlap on ${skillHook}. Jump into ${hackathon.title} before submissions lock.`,
    },
  ]

  const recentSet = new Set(recentTitles.map((t) => t.toLowerCase().trim()))
  const fresh =
    candidates.find((c) => !recentSet.has(c.title.toLowerCase().trim())) ??
    candidates[Math.floor(Math.random() * candidates.length)]!
  return fresh
}

export function usePullAndGenerateRadarAlert() {
  const { user } = useAuth()
  const membership = useMembership()
  const workspaceId = membership.data?.workspaceId ?? ''
  const members = useMembers(workspaceId)
  const qc = useQueryClient()

  return useMutation({
    mutationFn: async (existingNotifications: Notification[]) => {
      if (!user?.id) throw new Error('Sign in to generate alerts.')

      const db = requireSupabase()
      let picked: {
        id: string
        title: string
        organizer: string
        prize_label: string
        end_date: string
        mode: string
        city: string | null
        tags: string[]
        match_reason: string
        url: string
      }

      if (LOCAL_MODE || isExtraTablesReady()) {
        const { data: matched, error: rpcErr } = await db.rpc('get_personalized_hackathons', {
          p_user_id: user.id,
        })
        if (rpcErr) throw toAppError(rpcErr)
        if (!matched || matched.length === 0) {
          throw new Error('No upcoming hackathons matched right now.')
        }
        const lastHackathonId = existingNotifications[0]?.hackathon_id
        picked = matched.find((m) => m.id !== lastHackathonId) ?? matched[0]!
      } else {
        const { data: hackRows, error: hackErr } = await rawFrom('hackathons')
          .select('*')
          .gte('end_date', todayIn('Asia/Kolkata'))
          .order('end_date', { ascending: true })
          .limit(10)
        if (hackErr) throw toAppError(hackErr)
        if (!hackRows || hackRows.length === 0) {
          throw new Error('No upcoming hackathons available right now.')
        }
        const lastHackathonId = existingNotifications[0]?.hackathon_id
        const rawPicked = hackRows.find((r) => String(r.id) !== lastHackathonId) ?? hackRows[0]!
        const tags = Array.isArray(rawPicked.tags) ? (rawPicked.tags as string[]) : []
        picked = {
          id: String(rawPicked.id),
          title: String(rawPicked.title ?? ''),
          organizer: String(rawPicked.organizer ?? ''),
          prize_label: String(rawPicked.prize_label ?? ''),
          end_date: String(rawPicked.end_date ?? todayIn('Asia/Kolkata')).slice(0, 10),
          mode: String(rawPicked.mode ?? 'online'),
          city: rawPicked.city ? String(rawPicked.city) : null,
          tags,
          match_reason: tags[0] ? `Matches ${tags[0]}` : 'Upcoming',
          url: String(rawPicked.url ?? 'https://devfolio.co/hackathons'),
        }
      }

      const recentTitles = existingNotifications.slice(0, 5).map((n) => n.title)
      const me = (members.data ?? []).find((m) => m.userId === user.id)
      const teammates = (members.data ?? []).filter((m) => m.userId !== user.id)

      const generated = synthesizeFreshLocalCopy(
        picked,
        me?.displayName ?? 'Builder',
        teammates.map((t) => t.displayName),
        recentTitles,
      )

      const insertPayload =
        LOCAL_MODE || isExtraTablesReady()
          ? {
              workspace_id: workspaceId,
              recipient_id: user.id,
              hackathon_id: picked.id,
              type: 'hackathon.radar',
              title: generated.title,
              body: generated.body,
              deep_link: picked.url,
              link_path: '/opportunities?view=hackathons',
              dedupe_key: `radar:${picked.id}:${Date.now()}`,
            }
          : {
              user_id: user.id,
              hackathon_id: picked.id,
              title: generated.title,
              body: generated.body,
              is_read: false,
            }

      const { data: inserted, error: insertErr } = await rawFrom('notifications')
        .insert(insertPayload)
        .select('*')
        .single()

      if (insertErr) throw toAppError(insertErr)

      await showRadarOSNotification({
        title: generated.title,
        body: generated.body,
        url: picked.url,
        tag: `radar-${picked.id}`,
      })

      return inserted as unknown as Notification
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: notificationKeys.all(user?.id) })
    },
  })
}

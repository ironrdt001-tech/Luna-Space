import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { useAuth } from '@/features/auth'
import { toAppError } from '@/lib/errors'
import { LOCAL_MODE } from '@/lib/local-backend'
import { isExtraTablesReady, rawFrom, requireSupabase } from '@/lib/supabase'
import type { Database } from '@/types/database'

type Tables = Database['public']['Tables']
export type Notification = Tables['notifications']['Row']
export type Preferences = Tables['notification_preferences']['Row']

export const notificationKeys = {
  all: (userId: string | undefined) => ['notifications', userId] as const,
  list: (userId: string | undefined) => ['notifications', userId, 'list'] as const,
  unread: (userId: string | undefined) => ['notifications', userId, 'unread'] as const,
  prefs: (userId: string | undefined) => ['notifications', userId, 'prefs'] as const,
}

function normalizeNotification(row: Record<string, unknown>): Notification {
  const createdAt = String(row.created_at ?? new Date().toISOString())
  const isRead = Boolean(row.is_read) || Boolean(row.read_at)
  const readAt =
    row.read_at !== undefined
      ? ((row.read_at as string | null) ?? (isRead ? createdAt : null))
      : isRead
        ? createdAt
        : null
  const uid = String(row.recipient_id ?? row.user_id ?? '')
  return {
    id: String(row.id ?? ''),
    workspace_id: String(row.workspace_id ?? ''),
    recipient_id: uid,
    actor_id: (row.actor_id ?? null) as string | null,
    hackathon_id: (row.hackathon_id ?? null) as string | null,
    type: String(row.type ?? (row.hackathon_id ? 'hackathon.deadline_24h' : 'system')),
    title: String(row.title ?? ''),
    body: (row.body ?? null) as string | null,
    deep_link: (row.deep_link ?? null) as string | null,
    link_path: (row.link_path ?? '/') as string | null,
    entity_id: (row.entity_id ?? null) as string | null,
    entity_type: (row.entity_type ?? null) as string | null,
    dedupe_key: String(row.dedupe_key ?? row.id ?? ''),
    is_read: isRead,
    read_at: readAt,
    pushed_at: (row.pushed_at ?? null) as string | null,
    created_at: createdAt,
  }
}

export function useUnreadCount() {
  const { user } = useAuth()
  return useQuery({
    queryKey: notificationKeys.unread(user?.id),
    enabled: Boolean(user),
    queryFn: async () => {
      if (LOCAL_MODE || isExtraTablesReady()) {
        const { count, error } = await requireSupabase()
          .from('notifications')
          .select('id', { count: 'exact', head: true })
          .is('read_at', null)
        if (error) throw toAppError(error)
        return count ?? 0
      }

      const { count, error } = await rawFrom('notifications')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', user!.id)
        .eq('is_read', false)
      if (error) throw toAppError(error)
      return count ?? 0
    },
  })
}

export function useNotifications() {
  const { user } = useAuth()
  return useQuery({
    queryKey: notificationKeys.list(user?.id),
    enabled: Boolean(user),
    queryFn: async (): Promise<Notification[]> => {
      if (LOCAL_MODE || isExtraTablesReady()) {
        const { data, error } = await requireSupabase()
          .from('notifications')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(100)
        if (error) throw toAppError(error)
        return data
      }

      const { data, error } = await rawFrom('notifications')
        .select('*')
        .eq('user_id', user!.id)
        .order('created_at', { ascending: false })
        .limit(100)
      if (error) throw toAppError(error)
      return (data ?? []).map(normalizeNotification)
    },
  })
}

export function useMarkRead() {
  const qc = useQueryClient()
  const { user } = useAuth()
  return useMutation({
    mutationFn: async (id: string) => {
      if (LOCAL_MODE || isExtraTablesReady()) {
        const { error } = await requireSupabase()
          .from('notifications')
          .update({ read_at: new Date().toISOString() })
          .eq('id', id)
          .is('read_at', null)
        if (error) throw toAppError(error)
        return
      }
      const { error } = await rawFrom('notifications').update({ is_read: true }).eq('id', id)
      if (error) throw toAppError(error)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: notificationKeys.all(user?.id) }),
  })
}

export function useMarkUnread() {
  const qc = useQueryClient()
  const { user } = useAuth()
  return useMutation({
    mutationFn: async (id: string) => {
      if (LOCAL_MODE || isExtraTablesReady()) {
        const { error } = await requireSupabase()
          .from('notifications')
          .update({ read_at: null })
          .eq('id', id)
        if (error) throw toAppError(error)
        return
      }
      const { error } = await rawFrom('notifications').update({ is_read: false }).eq('id', id)
      if (error) throw toAppError(error)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: notificationKeys.all(user?.id) }),
  })
}

export function useMarkAllRead() {
  const qc = useQueryClient()
  const { user } = useAuth()
  return useMutation({
    mutationFn: async () => {
      if (LOCAL_MODE || isExtraTablesReady()) {
        const { error } = await requireSupabase().rpc('mark_all_notifications_read')
        if (error) throw toAppError(error)
        return
      }
      const { error } = await rawFrom('notifications')
        .update({ is_read: true })
        .eq('user_id', user!.id)
        .eq('is_read', false)
      if (error) throw toAppError(error)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: notificationKeys.all(user?.id) }),
  })
}

export const DEFAULT_PREFS = {
  deadline_reminder_days: [7, 1, 0],
  timed_reminder_minutes: [1440, 60],
}

export function usePreferences() {
  const { user } = useAuth()
  return useQuery({
    queryKey: notificationKeys.prefs(user?.id),
    enabled: Boolean(user),
    queryFn: async (): Promise<Preferences | null> => {
      const { data, error } = await requireSupabase()
        .from('notification_preferences')
        .select('*')
        .eq('user_id', user!.id)
        .maybeSingle()
      if (error) throw toAppError(error)
      return data
    },
  })
}

export function useSavePreferences() {
  const qc = useQueryClient()
  const { user } = useAuth()
  return useMutation({
    mutationFn: async (patch: {
      deadline_reminder_days?: number[]
      timed_reminder_minutes?: number[]
      quiet_start?: string
      quiet_end?: string
      lockscreen_details?: boolean
    }) => {
      const { error } = await requireSupabase()
        .from('notification_preferences')
        .upsert({ user_id: user!.id, ...patch }, { onConflict: 'user_id' })
      if (error) throw toAppError(error)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: notificationKeys.prefs(user?.id) }),
  })
}

/** New notifications appear without reloading (TRD §9); RLS limits events to the recipient. */
export function useNotificationsRealtime() {
  const qc = useQueryClient()
  const { user } = useAuth()
  useEffect(() => {
    if (!user || LOCAL_MODE) return
    const client = requireSupabase()
    const channel = client
      .channel(`notifications:${user.id}:${crypto.randomUUID()}`) // unique per subscriber
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'notifications',
          filter: `${isExtraTablesReady() ? 'recipient_id' : 'user_id'}=eq.${user.id}`,
        },
        () => void qc.invalidateQueries({ queryKey: notificationKeys.all(user.id) }),
      )
      .subscribe()
    return () => {
      void client.removeChannel(channel)
    }
  }, [user, qc])
}

/** Registers or removes this browser for Web Push (FR-PLAT-08). */
export function useDevicePush() {
  const qc = useQueryClient()
  const { user } = useAuth()
  const enable = useMutation({
    mutationFn: async () => {
      const { subscribeThisDevice } = await import('@/lib/push')
      const sub = await subscribeThisDevice()
      if (!LOCAL_MODE && !isExtraTablesReady()) {
        const { error } = await rawFrom('push_subscriptions').insert({
          user_id: user!.id,
          platform: 'web',
          subscription: {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth },
          },
        })
        if (error) throw toAppError(error)
        return
      }
      const { error } = await requireSupabase().rpc('save_push_subscription', {
        p_endpoint: sub.endpoint,
        p_p256dh: sub.p256dh,
        p_auth: sub.auth,
        p_user_agent: navigator.userAgent,
      })
      if (error) throw toAppError(error)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: notificationKeys.prefs(user?.id) }),
  })
  const disable = useMutation({
    mutationFn: async () => {
      const { currentSubscription } = await import('@/lib/push')
      const sub = await currentSubscription()
      if (!sub) return
      if (!LOCAL_MODE && !isExtraTablesReady()) {
        if (user?.id) {
          await rawFrom('push_subscriptions').delete().eq('user_id', user.id).eq('platform', 'web')
        }
        await sub.unsubscribe()
        return
      }
      const { error } = await requireSupabase()
        .from('push_subscriptions')
        .delete()
        .eq('endpoint', sub.endpoint)
      if (error) throw toAppError(error)
      await sub.unsubscribe()
    },
  })
  const test = useMutation({
    mutationFn: async () => {
      if (!LOCAL_MODE && !isExtraTablesReady()) {
        const { error } = await rawFrom('notifications').insert({
          user_id: user!.id,
          title: 'Test notification',
          body: 'Notifications are working cleanly on this device.',
          is_read: false,
        })
        if (error) throw toAppError(error)
        return
      }
      const { data, error } = await requireSupabase().rpc('send_test_notification')
      if (error) throw toAppError(error)
      const result = data as { ok?: boolean; code?: string } | null
      if (!result?.ok) throw toAppError({ code: result?.code })
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: notificationKeys.all(user?.id) }),
  })
  return { enable, disable, test }
}

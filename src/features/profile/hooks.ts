import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/features/auth'
import { toAppError } from '@/lib/errors'
import { LOCAL_MODE } from '@/lib/local-backend'
import { isExtraTablesReady, rawFrom, requireSupabase, setExtraTablesReady } from '@/lib/supabase'
import { deviceTimeZone } from '@/lib/timezones'
import type { Database } from '@/types/database'

export type Profile = Database['public']['Tables']['profiles']['Row']
export type ProfilePatch = Pick<
  Database['public']['Tables']['profiles']['Update'],
  | 'display_name'
  | 'timezone'
  | 'availability'
  | 'status_text'
  | 'status_expires_at'
  | 'avatar_path'
  | 'bio'
  | 'github_username'
  | 'linkedin_url'
  | 'website_url'
  | 'devpost_username'
  | 'skills'
>

const STATUS_FALLBACK_PREFIX = 'luna.profile.status.'
const PROFILE_FALLBACK_PREFIX = 'luna.profile.local.'

function isPermissionOrSchemaError(
  err: { code?: string; message?: string } | null | undefined,
): boolean {
  if (!err) return false
  const code = err.code ?? ''
  if (code === '42501' || code === '42P01' || code === '42703' || code === 'PGRST205') return true
  const msg = (err.message ?? '').toLowerCase()
  return (
    msg.includes('row-level security') ||
    msg.includes('permission denied') ||
    msg.includes('does not exist')
  )
}

function readLocalProfileFallback(userId: string): Partial<ProfilePatch> | null {
  try {
    const raw = localStorage.getItem(`${PROFILE_FALLBACK_PREFIX}${userId}`)
    if (!raw) return null
    return JSON.parse(raw) as Partial<ProfilePatch>
  } catch {
    return null
  }
}

function writeLocalProfileFallback(userId: string, patch: Partial<ProfilePatch>) {
  try {
    const existing = readLocalProfileFallback(userId) ?? {}
    localStorage.setItem(
      `${PROFILE_FALLBACK_PREFIX}${userId}`,
      JSON.stringify({ ...existing, ...patch }),
    )
  } catch {
    // Ignore storage errors
  }
}

function readLocalStatusFallback(userId: string): {
  availability?: Profile['availability']
  status_text?: string | null
  status_expires_at?: string | null
} | null {
  try {
    const raw = localStorage.getItem(`${STATUS_FALLBACK_PREFIX}${userId}`)
    if (!raw) return null
    return JSON.parse(raw) as {
      availability?: Profile['availability']
      status_text?: string | null
      status_expires_at?: string | null
    }
  } catch {
    return null
  }
}

function writeLocalStatusFallback(
  userId: string,
  patch: {
    availability?: Profile['availability']
    status_text?: string | null
    status_expires_at?: string | null
  },
) {
  try {
    const existing = readLocalStatusFallback(userId) ?? {}
    localStorage.setItem(
      `${STATUS_FALLBACK_PREFIX}${userId}`,
      JSON.stringify({ ...existing, ...patch }),
    )
  } catch {
    // Ignore storage errors
  }
}

export const profileKeys = {
  me: (userId: string | undefined) => ['profile', 'me', userId] as const,
  one: (userId: string) => ['profile', 'one', userId] as const,
}

function normalizeProfile(
  row: Record<string, unknown>,
  fallbackEmail?: string,
  fromLiveDb = false,
): Profile {
  const id = String(row.id ?? '')
  const fallbackName = fallbackEmail?.split('@')[0] || 'Member'
  const displayName = String(row.display_name || row.full_name || fallbackName)
  const avatarPath = (row.avatar_path ?? row.avatar_url ?? null) as string | null
  const tz = typeof row.timezone === 'string' && row.timezone ? row.timezone : deviceTimeZone()

  if (fromLiveDb && 'timezone' in row) {
    setExtraTablesReady(true)
  }

  const localFallback = !isExtraTablesReady() && id ? readLocalStatusFallback(id) : null
  const availRaw =
    typeof row.availability === 'string'
      ? row.availability
      : (localFallback?.availability ?? 'available')
  const availability = (
    ['available', 'busy', 'focus', 'away'].includes(availRaw) ? availRaw : 'available'
  ) as Profile['availability']

  const statusText = (
    'status_text' in row ? (row.status_text ?? null) : (localFallback?.status_text ?? null)
  ) as string | null
  const statusExpiresAt = (
    'status_expires_at' in row
      ? (row.status_expires_at ?? null)
      : (localFallback?.status_expires_at ?? null)
  ) as string | null

  return {
    id,
    display_name: displayName,
    avatar_path: avatarPath,
    timezone: tz,
    availability,
    status_text: statusText,
    status_expires_at: statusExpiresAt,
    active_workspace_id: (row.active_workspace_id ?? null) as string | null,
    bio: (row.bio ?? null) as string | null,
    github_username: (row.github_username ?? null) as string | null,
    linkedin_url: (row.linkedin_url ?? null) as string | null,
    website_url: (row.website_url ?? null) as string | null,
    devpost_username: (row.devpost_username ?? null) as string | null,
    city: (row.city ?? null) as string | null,
    country: (row.country ?? null) as string | null,
    experience_level: (row.experience_level ?? null) as string | null,
    skills: Array.isArray(row.skills) ? (row.skills as string[]) : [],
    created_at: String(row.created_at ?? new Date().toISOString()),
    updated_at: String(row.updated_at ?? row.created_at ?? new Date().toISOString()),
  }
}

/** Someone's public profile: name, bio and links (visible to people who share a workspace). */
export function useProfile(userId: string | null) {
  return useQuery({
    queryKey: profileKeys.one(userId ?? ''),
    enabled: Boolean(userId),
    queryFn: async () => {
      if (LOCAL_MODE) {
        const { data, error } = await requireSupabase()
          .from('profiles')
          .select(
            'id, display_name, avatar_path, bio, skills, github_username, linkedin_url, website_url, devpost_username, availability, status_text, status_expires_at, timezone',
          )
          .eq('id', userId!)
          .maybeSingle()
        if (error) throw toAppError(error)
        return data
      }

      const { data, error } = await rawFrom('profiles').select('*').eq('id', userId!).maybeSingle()
      if (error) throw toAppError(error)
      return data ? normalizeProfile(data, undefined, true) : null
    },
  })
}

export function useMyProfile() {
  const { user } = useAuth()
  return useQuery({
    queryKey: profileKeys.me(user?.id),
    enabled: Boolean(user),
    queryFn: async () => {
      if (LOCAL_MODE) {
        const { data, error } = await requireSupabase()
          .from('profiles')
          .select('*')
          .eq('id', user!.id)
          .single()
        if (error) throw toAppError(error)
        return data
      }

      const { data, error } = await rawFrom('profiles').select('*').eq('id', user!.id).maybeSingle()
      const localProfile = readLocalProfileFallback(user!.id)
      const fallbackName =
        localProfile?.display_name ||
        (user?.user_metadata?.full_name as string | undefined) ||
        (user?.user_metadata?.display_name as string | undefined) ||
        user?.email?.split('@')[0] ||
        'Builder'
      const fallbackTz =
        localProfile?.timezone ||
        (user?.user_metadata?.timezone as string | undefined) ||
        deviceTimeZone()

      if (error) {
        if (isPermissionOrSchemaError(error)) {
          return normalizeProfile(
            { id: user!.id, full_name: fallbackName, timezone: fallbackTz, ...localProfile },
            user?.email ?? undefined,
          )
        }
        throw toAppError(error)
      }
      if (data) {
        return normalizeProfile(
          localProfile ? { ...data, ...localProfile } : data,
          user?.email ?? undefined,
          true,
        )
      }

      // Auto-create row if user signed up before `handle_new_user` trigger existed.
      const { data: created, error: insertErr } = await rawFrom('profiles')
        .insert(
          isExtraTablesReady()
            ? { id: user!.id, display_name: fallbackName }
            : { id: user!.id, full_name: fallbackName },
        )
        .select('*')
        .single()
      if (insertErr) {
        if (isPermissionOrSchemaError(insertErr)) {
          return normalizeProfile(
            { id: user!.id, full_name: fallbackName, timezone: fallbackTz, ...localProfile },
            user?.email ?? undefined,
          )
        }
        throw toAppError(insertErr)
      }
      return normalizeProfile(created ?? { id: user!.id, full_name: fallbackName }, user?.email)
    },
  })
}

export function useUpdateProfile() {
  const { user } = useAuth()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (patch: ProfilePatch) => {
      if (LOCAL_MODE) {
        const { error } = await requireSupabase().from('profiles').update(patch).eq('id', user!.id)
        if (error) throw toAppError(error)
        return
      }

      const livePatch: Record<string, unknown> = {}
      if (patch.display_name !== undefined) {
        if (isExtraTablesReady()) livePatch.display_name = patch.display_name
        else livePatch.full_name = patch.display_name
      }
      if (patch.avatar_path !== undefined) {
        if (isExtraTablesReady()) livePatch.avatar_path = patch.avatar_path
        else livePatch.avatar_url = patch.avatar_path
      }
      if (patch.skills !== undefined) livePatch.skills = patch.skills
      if (isExtraTablesReady()) {
        if (patch.timezone !== undefined) livePatch.timezone = patch.timezone
        if (patch.availability !== undefined) livePatch.availability = patch.availability
        if (patch.status_text !== undefined) livePatch.status_text = patch.status_text
        if (patch.status_expires_at !== undefined)
          livePatch.status_expires_at = patch.status_expires_at
        if (patch.bio !== undefined) livePatch.bio = patch.bio
        if (patch.github_username !== undefined) livePatch.github_username = patch.github_username
        if (patch.linkedin_url !== undefined) livePatch.linkedin_url = patch.linkedin_url
        if (patch.website_url !== undefined) livePatch.website_url = patch.website_url
        if (patch.devpost_username !== undefined)
          livePatch.devpost_username = patch.devpost_username
      } else if (
        user?.id &&
        (patch.availability !== undefined ||
          patch.status_text !== undefined ||
          patch.status_expires_at !== undefined)
      ) {
        writeLocalStatusFallback(user.id, {
          availability: patch.availability,
          status_text: patch.status_text,
          status_expires_at: patch.status_expires_at,
        })
      }

      if (Object.keys(livePatch).length === 0) return
      const { error } = await rawFrom('profiles').update(livePatch).eq('id', user!.id)
      if (error) {
        if (isPermissionOrSchemaError(error)) {
          // Persist into Supabase Auth user_metadata + localStorage until extra_tables.sql RLS policies are applied.
          if (user?.id) writeLocalProfileFallback(user.id, patch)
          const metaPatch: Record<string, unknown> = {}
          if (patch.display_name !== undefined) {
            metaPatch.full_name = patch.display_name
            metaPatch.display_name = patch.display_name
          }
          if (patch.timezone !== undefined) metaPatch.timezone = patch.timezone
          if (Object.keys(metaPatch).length > 0) {
            await requireSupabase()
              .auth.updateUser({ data: metaPatch })
              .catch(() => undefined)
          }
          return
        }
        throw toAppError(error)
      }
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['profile'] })
      void qc.invalidateQueries({ queryKey: ['workspace', 'members'] })
    },
  })
}

/** The viewer's time zone from their profile (falls back to the device). */
export function useViewerTimeZone(): string {
  const profile = useMyProfile()
  return profile.data?.timezone ?? deviceTimeZone()
}

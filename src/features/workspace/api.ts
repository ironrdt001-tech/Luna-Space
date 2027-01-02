import { z } from 'zod'
import { AppError, toAppError } from '@/lib/errors'
import { LOCAL_MODE } from '@/lib/local-backend'
import { isExtraTablesReady, rawFrom, requireSupabase, setExtraTablesReady } from '@/lib/supabase'

export interface Membership {
  workspaceId: string
  workspaceName: string
  emoji: string | null
  role: 'owner' | 'member'
  memberCount: number
  maxMembers: number
  isActive: boolean
}

export interface Member {
  userId: string
  seat: number
  role: 'owner' | 'member'
  joinedAt: string
  displayName: string
  avatarPath: string | null
}

export interface OpenInvitation {
  id: string
  createdAt: string
  expiresAt: string
}

const ACTIVE_TEAM_STORAGE_KEY = 'luna.active_team_id'
const LOCAL_TEAMS_FALLBACK_PREFIX = 'luna.fallback.teams.'

function readLocalTeamsFallback(userId: string): Membership[] {
  try {
    const raw = localStorage.getItem(`${LOCAL_TEAMS_FALLBACK_PREFIX}${userId}`)
    if (!raw) return []
    const parsed = JSON.parse(raw) as Membership[]
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function writeLocalTeamsFallback(userId: string, list: Membership[]): void {
  try {
    localStorage.setItem(`${LOCAL_TEAMS_FALLBACK_PREFIX}${userId}`, JSON.stringify(list))
  } catch {
    // Ignore storage errors.
  }
}

const rpcResult = z.object({
  ok: z.boolean(),
  code: z.string().optional(),
  token: z.string().optional(),
  expires_at: z.string().optional(),
  workspace_id: z.string().optional(),
})

function parseRpc(data: unknown) {
  const parsed = rpcResult.safeParse(data)
  if (!parsed.success) throw new AppError('Unexpected response from the server.')
  if (!parsed.data.ok) throw toAppError({ code: parsed.data.code })
  return parsed.data
}

function readStoredTeamId(): string | null {
  try {
    return localStorage.getItem(ACTIVE_TEAM_STORAGE_KEY)
  } catch {
    return null
  }
}

function writeStoredTeamId(id: string | null): void {
  try {
    if (id) localStorage.setItem(ACTIVE_TEAM_STORAGE_KEY, id)
    else localStorage.removeItem(ACTIVE_TEAM_STORAGE_KEY)
  } catch {
    // Ignore storage errors.
  }
}

function isSchemaOrPolicyError(
  err: { code?: string; message?: string } | null | undefined,
): boolean {
  if (!err) return false
  const code = err.code ?? ''
  if (
    code === 'PGRST200' ||
    code === 'PGRST202' ||
    code === 'PGRST204' ||
    code === 'PGRST205' ||
    code === '42883' ||
    code === '42P01' ||
    code === '42703' ||
    code === '42501' ||
    code === '42P17'
  ) {
    return true
  }
  const msg = (err.message ?? '').toLowerCase()
  return (
    msg.includes('could not find a relationship') ||
    msg.includes('could not find the function') ||
    msg.includes('could not find the table') ||
    msg.includes('does not exist') ||
    msg.includes('permission denied') ||
    msg.includes('infinite recursion')
  )
}

async function detectExtraTables(): Promise<boolean> {
  if (LOCAL_MODE) return false
  if (isExtraTablesReady()) return true
  const {
    data: { user },
  } = await requireSupabase().auth.getUser()
  if (!user) return false
  const { data, error } = await rawFrom('profiles').select('*').eq('id', user.id).maybeSingle()
  if (error) {
    setExtraTablesReady(false)
    return false
  }
  const ready = Boolean(data && 'timezone' in data)
  setExtraTablesReady(ready)
  return ready
}

async function fetchWorkspacesFromTeams(): Promise<Membership[]> {
  const {
    data: { user },
  } = await requireSupabase().auth.getUser()
  if (!user) return []

  const readFallback = () => {
    const fallbackTeams = readLocalTeamsFallback(user.id)
    if (fallbackTeams.length === 0) return []
    const activeId = readStoredTeamId() ?? fallbackTeams[0]!.workspaceId
    return fallbackTeams.map((t) => ({ ...t, isActive: t.workspaceId === activeId }))
  }

  let myRows: Record<string, unknown>[] | null
  const primary = await rawFrom('team_members')
    .select('team_id, role, joined_at')
    .eq('user_id', user.id)
    .order('joined_at', { ascending: true })

  if (primary.error) {
    if (primary.error.code === '42703') {
      const retry = await rawFrom('team_members').select('team_id, role').eq('user_id', user.id)
      if (retry.error) {
        if (isSchemaOrPolicyError(retry.error)) {
          console.warn('[Luna] team_members query unavailable; using fallback:', retry.error)
          return readFallback()
        }
        throw toAppError(retry.error)
      }
      myRows = retry.data
    } else if (isSchemaOrPolicyError(primary.error)) {
      console.warn('[Luna] team_members query unavailable; using fallback:', primary.error)
      return readFallback()
    } else {
      throw toAppError(primary.error)
    }
  } else {
    myRows = primary.data
  }

  if (!myRows || myRows.length === 0) {
    return readFallback()
  }

  const activeId = readStoredTeamId() ?? String(myRows[0]!.team_id)
  const memberships: Membership[] = []
  for (const row of myRows) {
    const tid = String(row.team_id)
    const [{ data: team }, { count }] = await Promise.all([
      rawFrom('teams').select('id, name').eq('id', tid).is('deleted_at', null).maybeSingle(),
      rawFrom('team_members').select('user_id', { count: 'exact', head: true }).eq('team_id', tid),
    ])
    if (!team) continue
    memberships.push({
      workspaceId: tid,
      workspaceName: String(team.name ?? 'Team'),
      emoji: null,
      role: row.role === 'owner' ? 'owner' : 'member',
      memberCount: count ?? 1,
      maxMembers: 12,
      isActive: tid === activeId,
    })
  }
  return memberships
}

/** Every workspace the signed-in person belongs to, oldest first (ADR 0018). */
export async function fetchMyWorkspaces(): Promise<Membership[]> {
  if (!LOCAL_MODE && !(await detectExtraTables())) {
    return fetchWorkspacesFromTeams()
  }

  const { data, error } = await requireSupabase().rpc('my_workspaces')
  if (error) {
    if (!LOCAL_MODE && isSchemaOrPolicyError(error)) {
      console.warn('[Luna] my_workspaces RPC unavailable; falling back to team_members:', error)
      setExtraTablesReady(false)
      return fetchWorkspacesFromTeams()
    }
    throw toAppError(error)
  }
  return (data ?? []).map((w) => ({
    workspaceId: w.id,
    workspaceName: w.name,
    emoji: w.emoji,
    role: w.role === 'owner' ? 'owner' : 'member',
    memberCount: w.member_count,
    maxMembers: w.max_members,
    isActive: w.is_active,
  }))
}

export async function setActiveWorkspace(id: string): Promise<void> {
  if (!LOCAL_MODE && !isExtraTablesReady()) {
    writeStoredTeamId(id)
    return
  }
  const { error } = await requireSupabase().rpc('set_active_workspace', { p_workspace: id })
  if (error) throw toAppError(error)
}

export async function leaveWorkspace(id: string): Promise<void> {
  if (!LOCAL_MODE && !isExtraTablesReady()) {
    const {
      data: { user },
    } = await requireSupabase().auth.getUser()
    if (!user) return
    const { error } = await rawFrom('team_members')
      .delete()
      .eq('team_id', id)
      .eq('user_id', user.id)
    if (error && !isSchemaOrPolicyError(error)) throw toAppError(error)
    const fallback = readLocalTeamsFallback(user.id).filter((w) => w.workspaceId !== id)
    writeLocalTeamsFallback(user.id, fallback)
    if (readStoredTeamId() === id) {
      writeStoredTeamId(fallback[0]?.workspaceId ?? null)
    }
    return
  }
  const { error } = await requireSupabase().rpc('leave_workspace', { p_workspace: id })
  if (error) throw toAppError(error)
}

export async function removeMember(userId: string): Promise<void> {
  if (!LOCAL_MODE && !isExtraTablesReady()) {
    const teamId = readStoredTeamId()
    if (!teamId) return
    const { error } = await rawFrom('team_members')
      .delete()
      .eq('team_id', teamId)
      .eq('user_id', userId)
    if (error) throw toAppError(error)
    return
  }
  const { error } = await requireSupabase().rpc('remove_workspace_member', { p_user: userId })
  if (error) throw toAppError(error)
}

export async function updateWorkspace(patch: {
  name?: string
  emoji?: string
  maxMembers?: number
}): Promise<void> {
  if (!LOCAL_MODE && !isExtraTablesReady()) {
    const teamId = readStoredTeamId()
    if (!teamId || !patch.name) return
    const { error } = await rawFrom('teams')
      .update({ name: patch.name })
      .eq('id', teamId)
      .is('deleted_at', null)
    if (error) throw toAppError(error)
    return
  }
  const { error } = await requireSupabase().rpc('update_workspace', {
    p_name: patch.name ?? null,
    p_emoji: patch.emoji ?? null,
    p_max_members: patch.maxMembers ?? null,
  } as never)
  if (error) throw toAppError(error)
}

/** Whether the person is an active guest of any project room (routes guest-only accounts). */
export async function fetchHasGuestRooms(userId: string): Promise<boolean> {
  if (!LOCAL_MODE && !isExtraTablesReady()) return false
  const { count, error } = await requireSupabase()
    .from('project_guest_memberships')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .is('removed_at', null)
  if (error) {
    if (!LOCAL_MODE && isSchemaOrPolicyError(error)) return false
    throw toAppError(error)
  }
  return (count ?? 0) > 0
}

export async function fetchMembers(workspaceId: string): Promise<Member[]> {
  if (!LOCAL_MODE && !isExtraTablesReady()) {
    const buildSelfFallback = async (): Promise<Member[]> => {
      const {
        data: { user },
      } = await requireSupabase().auth.getUser()
      if (!user) return []
      const meta = (user.user_metadata ?? {}) as Record<string, unknown>
      const fallbackName = String(
        meta.full_name ?? meta.display_name ?? user.email?.split('@')[0] ?? 'You',
      )
      return [
        {
          userId: user.id,
          seat: 1,
          role: 'owner',
          joinedAt: user.created_at ?? new Date().toISOString(),
          displayName: fallbackName,
          avatarPath: (meta.avatar_url as string | null | undefined) ?? null,
        },
      ]
    }

    const { data, error } = await rawFrom('team_members')
      .select('team_id, user_id, role, joined_at, profile:profiles(full_name, avatar_url)')
      .eq('team_id', workspaceId)
      .order('joined_at', { ascending: true })

    if (!error) {
      return (data ?? []).map((m, idx) => {
        const p = (m.profile ?? {}) as Record<string, unknown>
        return {
          userId: String(m.user_id),
          seat: idx + 1,
          role: m.role === 'owner' ? 'owner' : 'member',
          joinedAt: String(m.joined_at ?? new Date().toISOString()),
          displayName: String(p.full_name ?? p.display_name ?? 'Member'),
          avatarPath: (p.avatar_url ?? p.avatar_path ?? null) as string | null,
        }
      })
    }

    // If the FK between team_members and profiles isn't in PostgREST's cache yet (PGRST200),
    // fetch team_members and profiles in two separate queries and merge them.
    const isMissingRelationship =
      error.code === 'PGRST200' ||
      (error.message ?? '').toLowerCase().includes('could not find a relationship')

    if (isMissingRelationship) {
      const membersRes = await rawFrom('team_members')
        .select('team_id, user_id, role, joined_at')
        .eq('team_id', workspaceId)
        .order('joined_at', { ascending: true })

      if (membersRes.error) {
        if (isSchemaOrPolicyError(membersRes.error)) return buildSelfFallback()
        throw toAppError(membersRes.error)
      }

      const rows = membersRes.data ?? []
      if (rows.length === 0) return buildSelfFallback()

      const userIds = rows.map((r) => String(r.user_id))
      const profilesRes = await rawFrom('profiles')
        .select('id, full_name, avatar_url')
        .in('id', userIds)

      const profileById = new Map<string, Record<string, unknown>>()
      if (!profilesRes.error) {
        for (const p of profilesRes.data ?? []) {
          profileById.set(String(p.id), p)
        }
      }

      const {
        data: { user: currentUser },
      } = await requireSupabase().auth.getUser()

      return rows.map((m, idx) => {
        const uid = String(m.user_id)
        const p = profileById.get(uid)
        const selfMeta =
          currentUser && currentUser.id === uid
            ? ((currentUser.user_metadata ?? {}) as Record<string, unknown>)
            : null
        const displayName = String(
          p?.full_name ??
            p?.display_name ??
            selfMeta?.full_name ??
            selfMeta?.display_name ??
            (currentUser?.id === uid ? currentUser.email?.split('@')[0] : null) ??
            'Member',
        )
        return {
          userId: uid,
          seat: idx + 1,
          role: m.role === 'owner' ? 'owner' : 'member',
          joinedAt: String(m.joined_at ?? new Date().toISOString()),
          displayName,
          avatarPath: (p?.avatar_url ?? p?.avatar_path ?? selfMeta?.avatar_url ?? null) as
            string | null,
        }
      })
    }

    if (isSchemaOrPolicyError(error)) {
      return buildSelfFallback()
    }
    throw toAppError(error)
  }

  const { data, error } = await requireSupabase()
    .from('workspace_members')
    .select('seat, role, user_id, joined_at, profile:profiles!inner(display_name, avatar_path)')
    .eq('workspace_id', workspaceId)
    .order('seat')
  if (error) throw toAppError(error)
  return data.map((m) => ({
    userId: m.user_id,
    seat: m.seat,
    role: m.role === 'owner' ? 'owner' : 'member',
    joinedAt: m.joined_at,
    displayName: m.profile.display_name,
    avatarPath: m.profile.avatar_path,
  }))
}

export async function fetchOpenInvitation(workspaceId: string): Promise<OpenInvitation | null> {
  if (!LOCAL_MODE && !isExtraTablesReady()) return null
  const { data, error } = await requireSupabase()
    .from('workspace_invitations')
    .select('id, created_at, expires_at')
    .eq('workspace_id', workspaceId)
    .is('accepted_at', null)
    .is('revoked_at', null)
    .gt('expires_at', new Date().toISOString())
    .maybeSingle()
  if (error) throw toAppError(error)
  return data ? { id: data.id, createdAt: data.created_at, expiresAt: data.expires_at } : null
}

export async function createWorkspace(name: string): Promise<string> {
  const createViaTeams = async () => {
    const {
      data: { user },
    } = await requireSupabase().auth.getUser()
    if (!user) throw new AppError('Not signed in')

    const teamId = crypto.randomUUID()
    const { error: teamErr } = await rawFrom('teams').insert({
      id: teamId,
      name: name.trim(),
      created_by: user.id,
    })
    if (teamErr) {
      if (isSchemaOrPolicyError(teamErr)) {
        const existing = readLocalTeamsFallback(user.id)
        const next: Membership[] = [
          ...existing.map((w) => ({ ...w, isActive: false })),
          {
            workspaceId: teamId,
            workspaceName: name.trim(),
            emoji: null,
            role: 'owner',
            memberCount: 1,
            maxMembers: 12,
            isActive: true,
          },
        ]
        writeLocalTeamsFallback(user.id, next)
        writeStoredTeamId(teamId)
        return teamId
      }
      throw toAppError(teamErr)
    }

    const { error: memErr } = await rawFrom('team_members').insert({
      team_id: teamId,
      user_id: user.id,
      role: 'owner',
    })
    if (memErr) {
      if (isSchemaOrPolicyError(memErr)) {
        const existing = readLocalTeamsFallback(user.id)
        const next: Membership[] = [
          ...existing.map((w) => ({ ...w, isActive: false })),
          {
            workspaceId: teamId,
            workspaceName: name.trim(),
            emoji: null,
            role: 'owner',
            memberCount: 1,
            maxMembers: 12,
            isActive: true,
          },
        ]
        writeLocalTeamsFallback(user.id, next)
        writeStoredTeamId(teamId)
        return teamId
      }
      throw toAppError(memErr)
    }

    writeStoredTeamId(teamId)
    return teamId
  }

  if (!LOCAL_MODE && !(await detectExtraTables())) {
    return createViaTeams()
  }

  const { data, error } = await requireSupabase().rpc('create_workspace', { p_name: name })
  if (error) {
    if (!LOCAL_MODE && isSchemaOrPolicyError(error)) {
      setExtraTablesReady(false)
      return createViaTeams()
    }
    throw toAppError(error)
  }
  return data
}

export async function renameWorkspace(_workspaceId: string, name: string): Promise<void> {
  await updateWorkspace({ name })
}

/** Returns the full invitation link. The token is shown once and never stored in plain text. */
export async function createInvitation(): Promise<{ url: string; expiresAt: string }> {
  const { data, error } = await requireSupabase().rpc('create_workspace_invitation')
  if (error) throw toAppError(error)
  const result = parseRpc(data)
  if (!result.token || !result.expires_at)
    throw new AppError('Unexpected response from the server.')
  return { url: invitationUrl(result.token), expiresAt: result.expires_at }
}

export async function revokeInvitation(): Promise<void> {
  const { data, error } = await requireSupabase().rpc('revoke_workspace_invitation')
  if (error) throw toAppError(error)
  parseRpc(data)
}

export async function acceptInvitation(token: string): Promise<string> {
  const { data, error } = await requireSupabase().rpc('accept_workspace_invitation', {
    p_token: token,
  })
  if (error) throw toAppError(error)
  const result = parseRpc(data)
  if (!result.workspace_id) throw new AppError('Unexpected response from the server.')
  return result.workspace_id
}

export function invitationUrl(token: string) {
  return `${window.location.origin}/invite/${token}`
}

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo } from 'react'
import { useAuth } from '@/features/auth'
import { useCurrentWorkspace, useMembers } from '@/features/workspace'
import { LOCAL_MODE, LOCAL_USER_ID, LOCAL_WORKSPACE_ID } from '@/lib/local-backend'
import { showRadarOSNotification } from '@/lib/push'
import { rawFrom, requireSupabase, supabase } from '@/lib/supabase'

export type RadarFilterTab = 'for_you' | 'online' | 'my_city' | 'my_campus'
export type RadarMode = 'online' | 'in-person' | 'hybrid'

export interface RadarHackathonRow {
  id: string
  source: string
  organizer: string
  title: string
  url: string
  start_date: string | null
  end_date: string
  prize_label: string
  tags: string[]
  mode: RadarMode
  city: string | null
  college: string | null
  submitted_by: string | null
  match_score: number
  match_reason: string
}

export interface TeamHackathonRow {
  id: string
  team_id: string
  hackathon_id: string
  notified_24h: boolean
  created_at: string
}

export interface ChecklistItemRow {
  id: string
  team_hackathon_id: string
  title: string
  category: 'submission' | 'task'
  is_done: boolean
  assigned_to: string | null
  completed_by: string | null
  created_at: string
}

const DEFAULT_SUBMISSION_ITEMS = [
  'Demo video recorded & uploaded',
  'GitHub README & setup steps updated',
  'Pitch deck / slides finalized',
  'Final submission form submitted',
] as const

const LS_CAMPUS_KEY = 'luna.radar.campus_hackathons.v1'
const LS_TEAM_HACKS_KEY = 'luna.radar.team_hackathons.v1'
const LS_CHECKLIST_KEY = 'luna.radar.checklist_items.v1'
export const LS_DISMISSED_KEY = 'luna.radar.dismissed.v1'

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    if (raw) return JSON.parse(raw) as T
  } catch {
    // Ignore parse/storage errors.
  }
  return fallback
}

function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Ignore quota errors.
  }
}

function makeEndDateIso(daysAhead: number): string {
  return new Date(Date.now() + daysAhead * 86_400_000).toISOString().slice(0, 10)
}

function makeFutureTimestamp(daysAhead: number, hoursAhead = 0): string {
  return new Date(Date.now() + daysAhead * 86_400_000 + hoursAhead * 3_600_000).toISOString()
}

const LIVE_SEED_HACKATHONS = [
  {
    source: 'devfolio',
    organizer: 'ETHIndia & Devfolio',
    title: 'ETHIndia Onchain & AI Agents Sprint',
    url: 'https://ethindia.co',
    start_date: makeFutureTimestamp(0),
    end_date: makeFutureTimestamp(12),
    prize_label: '$50,000',
    tags: ['React', 'AI Agents', 'Web3'],
    mode: 'hybrid',
    city: 'Bengaluru',
    college: null,
  },
  {
    source: 'community',
    organizer: 'SRM AP Innovation Lab',
    title: 'SRM AP Amaravati Campus Buildathon',
    url: 'https://unstop.com/hackathons',
    start_date: makeFutureTimestamp(0),
    end_date: makeFutureTimestamp(0, 18),
    prize_label: '₹75,000',
    tags: ['React', 'AI Agents', 'Product design'],
    mode: 'in-person',
    city: 'Amaravati',
    college: 'SRM AP',
  },
  {
    source: 'unstop',
    organizer: 'IIT Bombay Techfest',
    title: 'IIT Bombay Techfest AI & Robotics Challenge',
    url: 'https://techfest.org',
    start_date: makeFutureTimestamp(1),
    end_date: makeFutureTimestamp(9),
    prize_label: '₹3,00,000',
    tags: ['AI & ML', 'Robotics', 'Prototyping'],
    mode: 'hybrid',
    city: 'Mumbai',
    college: 'IIT Bombay',
  },
  {
    source: 'devpost',
    organizer: 'Devpost & Vercel',
    title: 'Global Agentic Web Hackathon 2027',
    url: 'https://devpost.com/hackathons',
    start_date: makeFutureTimestamp(0),
    end_date: makeFutureTimestamp(16),
    prize_label: '$25,000',
    tags: ['AI Agents', 'TypeScript', 'Full Stack'],
    mode: 'online',
    city: null,
    college: null,
  },
  {
    source: 'dorahacks',
    organizer: 'DoraHacks Global',
    title: 'DoraHacks Open Source & ZK BUIDL',
    url: 'https://dorahacks.io/hackathon',
    start_date: makeFutureTimestamp(2),
    end_date: makeFutureTimestamp(21),
    prize_label: '$40,000',
    tags: ['Open Source', 'TypeScript', 'Web3'],
    mode: 'online',
    city: null,
    college: null,
  },
  {
    source: 'hackerearth',
    organizer: 'HackerEarth India',
    title: 'FinTech India UPI & Quant Innovation Hack',
    url: 'https://www.hackerearth.com/challenges/hackathon/',
    start_date: makeFutureTimestamp(1),
    end_date: makeFutureTimestamp(25),
    prize_label: '₹5,00,000',
    tags: ['FinTech', 'Full Stack', 'AI & ML'],
    mode: 'online',
    city: null,
    college: null,
  },
]

let seedPromise: Promise<void> | null = null

async function ensureLiveHackathonsSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = (async () => {
      const { count } = await rawFrom('hackathons').select('id', { count: 'exact', head: true })
      if ((count ?? 0) === 0) {
        await rawFrom('hackathons').insert(LIVE_SEED_HACKATHONS)
      }
    })().finally(() => {
      seedPromise = null
    })
  }
  return seedPromise
}

function getLocalSeedHackathons(): RadarHackathonRow[] {
  const base: RadarHackathonRow[] = [
    {
      id: '99999999-9999-4999-8999-999999999901',
      source: 'devpost',
      organizer: 'Google DeepMind & Devpost',
      title: 'Global Autonomous Agents Hackathon',
      url: 'https://devpost.com/hackathons',
      start_date: makeEndDateIso(3),
      end_date: makeEndDateIso(21),
      prize_label: '$75,000',
      tags: ['AI Agents', 'Tool Calling', 'Open Source'],
      mode: 'online',
      city: null,
      college: null,
      submitted_by: null,
      match_score: 96,
      match_reason: 'Matches AI Agents',
    },
    {
      id: '99999999-9999-4999-8999-999999999902',
      source: 'dorahacks',
      organizer: 'ETHIndia & Devfolio',
      title: 'ETHIndia Onchain & Frontend Sprint',
      url: 'https://dorahacks.io/hackathon',
      start_date: makeEndDateIso(5),
      end_date: makeEndDateIso(18),
      prize_label: '$50,000',
      tags: ['React', 'Web3', 'Smart Contracts'],
      mode: 'hybrid',
      city: 'Bengaluru',
      college: null,
      submitted_by: null,
      match_score: 92,
      match_reason: 'Matches React · Bengaluru',
    },
    {
      id: '99999999-9999-4999-8999-999999999903',
      source: 'devpost',
      organizer: 'Vercel & Supabase',
      title: 'Fullstack TypeScript & Product Design Jam',
      url: 'https://devpost.com/hackathons?search=typescript',
      start_date: makeEndDateIso(7),
      end_date: makeEndDateIso(24),
      prize_label: '$30,000',
      tags: ['TypeScript', 'Product design', 'Prototyping'],
      mode: 'online',
      city: null,
      college: null,
      submitted_by: null,
      match_score: 99,
      match_reason: 'Matches Product design',
    },
    {
      id: '99999999-9999-4999-8999-999999999906',
      source: 'community',
      organizer: 'SRM AP Tech Club',
      title: 'SRM AP Amaravati Campus Buildathon',
      url: 'https://devfolio.co/hackathons',
      start_date: makeEndDateIso(1),
      end_date: makeEndDateIso(4),
      prize_label: '₹1,50,000',
      tags: ['React', 'AI Agents', 'Campus'],
      mode: 'in-person',
      city: 'Bengaluru',
      college: 'SRM AP',
      submitted_by: LOCAL_USER_ID,
      match_score: 94,
      match_reason: 'Your Campus · SRM AP',
    },
    {
      id: '99999999-9999-4999-8999-999999999904',
      source: 'dorahacks',
      organizer: 'Major League Hacking',
      title: 'MLH Global Hack Week: Builders Sprint',
      url: 'https://mlh.io',
      start_date: makeEndDateIso(10),
      end_date: makeEndDateIso(17),
      prize_label: 'Swag & Grants',
      tags: ['Beginner Friendly', 'Fullstack', 'Hardware'],
      mode: 'online',
      city: null,
      college: null,
      submitted_by: null,
      match_score: 74,
      match_reason: 'Online · Upcoming',
    },
  ]
  const custom = readJson<RadarHackathonRow[]>(LS_CAMPUS_KEY, [])
  return [...custom, ...base]
}

export function useRadarProfileContext() {
  const { user } = useAuth()
  const { workspaceId } = useCurrentWorkspace()
  const members = useMembers(workspaceId)

  return useQuery({
    queryKey: ['radar', 'profile-context', user?.id],
    enabled: Boolean(user?.id),
    queryFn: async () => {
      if (LOCAL_MODE) {
        const me = (members.data ?? []).find((m) => m.userId === user?.id)
        return {
          fullName: me?.displayName ?? 'Alex',
          city: 'Bengaluru',
          college: 'SRM AP',
          skills: ['React', 'Product design', 'Prototyping', 'AI Agents'],
        }
      }
      const { data } = await rawFrom('profiles').select('*').eq('id', user!.id).maybeSingle()
      const row = data as Record<string, unknown> | null
      return {
        fullName: String(row?.full_name ?? row?.display_name ?? 'Builder'),
        city: row?.city ? String(row.city) : 'Bengaluru',
        college: row?.college ? String(row.college) : 'SRM AP',
        skills: Array.isArray(row?.skills) ? (row.skills as string[]) : [],
      }
    },
  })
}

function mapRawHackathon(
  r: Record<string, unknown>,
  userSkills: string[],
  userCity: string,
  userCollege: string,
): RadarHackathonRow {
  const tags = Array.isArray(r.tags) ? (r.tags as string[]) : []
  const matchedSkill = tags.find((t) =>
    userSkills.some((s) => t.toLowerCase().includes(s) || s.includes(t.toLowerCase())),
  )
  const cityMatch = Boolean(userCity && String(r.city ?? '').toLowerCase() === userCity)
  const collegeMatch = Boolean(userCollege && String(r.college ?? '').toLowerCase() === userCollege)
  const score = Math.min(
    99,
    52 + (matchedSkill ? 28 : 0) + (cityMatch ? 14 : 0) + (collegeMatch ? 20 : 0),
  )
  const reason = collegeMatch
    ? `Your Campus · ${String(r.college)}`
    : matchedSkill
      ? `Matches ${matchedSkill}`
      : cityMatch
        ? `In ${String(r.city)}`
        : r.mode === 'online'
          ? 'Online · Upcoming'
          : 'Upcoming'
  return {
    id: String(r.id),
    source: String(r.source ?? 'community'),
    organizer: String(r.organizer ?? ''),
    title: String(r.title ?? ''),
    url: String(r.url ?? 'https://devpost.com/hackathons'),
    start_date: r.start_date ? String(r.start_date).slice(0, 10) : null,
    end_date: String(r.end_date).slice(0, 10),
    prize_label: String(r.prize_label ?? ''),
    tags,
    mode: (r.mode as RadarMode) ?? 'online',
    city: r.city ? String(r.city) : null,
    college: r.college ? String(r.college) : null,
    submitted_by: r.submitted_by ? String(r.submitted_by) : null,
    match_score: score,
    match_reason: reason,
  }
}

export function useRadarHackathons(tab: RadarFilterTab) {
  const { user } = useAuth()
  const profileCtx = useRadarProfileContext()

  return useQuery({
    queryKey: [
      'radar',
      'hackathons',
      user?.id,
      tab,
      profileCtx.data?.city,
      profileCtx.data?.college,
    ],
    enabled: Boolean(user?.id),
    staleTime: 30_000,
    queryFn: async (): Promise<RadarHackathonRow[]> => {
      const userCity = (profileCtx.data?.city ?? '').toLowerCase()
      const userCollege = (profileCtx.data?.college ?? '').toLowerCase()
      const userSkills = (profileCtx.data?.skills ?? []).map((s) => s.toLowerCase())

      const rows: RadarHackathonRow[] = !LOCAL_MODE
        ? await (async () => {
            let { data, error } = await rawFrom('hackathons')
              .select('*')
              .gte('end_date', makeEndDateIso(0))
              .order('end_date', { ascending: true })

            if (!error && (!data || data.length === 0)) {
              await ensureLiveHackathonsSeeded()
              const retry = await rawFrom('hackathons')
                .select('*')
                .gte('end_date', makeEndDateIso(0))
                .order('end_date', { ascending: true })
              data = retry.data
              error = retry.error
            }

            if (error) {
              throw new Error(error.message)
            }
            return (data ?? []).map((r) => mapRawHackathon(r, userSkills, userCity, userCollege))
          })()
        : getLocalSeedHackathons()

      const dismissed = new Set(readJson<string[]>(LS_DISMISSED_KEY, []))
      const filtered = rows
        .filter((h) => !dismissed.has(h.id))
        .filter((h) => {
          if (tab === 'online') return h.mode === 'online' || h.mode === 'hybrid'
          if (tab === 'my_city') {
            return Boolean(userCity && (h.city ?? '').toLowerCase() === userCity)
          }
          if (tab === 'my_campus') {
            return Boolean(
              (userCollege && (h.college ?? '').toLowerCase() === userCollege) ||
              h.source === 'community',
            )
          }
          return true
        })

      return filtered
        .sort((a, b) => b.match_score - a.match_score || a.end_date.localeCompare(b.end_date))
        .slice(0, 6)
    },
  })
}

export function useSubmitCampusHackathon() {
  const { user } = useAuth()
  const qc = useQueryClient()

  return useMutation({
    mutationFn: async (input: {
      title: string
      organizer: string
      college: string
      city: string
      mode: RadarMode
      end_date: string
      prize_label: string
      url: string
      tags: string[]
    }) => {
      const endTimestamp =
        input.end_date.length === 10 ? `${input.end_date}T23:59:59+05:30` : input.end_date

      const newRow: RadarHackathonRow = {
        id: crypto.randomUUID(),
        source: 'community',
        organizer: input.organizer.trim(),
        title: input.title.trim(),
        url: input.url.trim() || 'https://devfolio.co/hackathons',
        start_date: makeEndDateIso(0),
        end_date: input.end_date.slice(0, 10),
        prize_label: input.prize_label.trim() || 'Campus Prizes',
        tags: input.tags.length > 0 ? input.tags : ['Campus', 'Open Track'],
        mode: input.mode,
        city: input.city.trim() || null,
        college: input.college.trim() || null,
        submitted_by: user?.id ?? LOCAL_USER_ID,
        match_score: 95,
        match_reason: input.college.trim()
          ? `Your Campus · ${input.college.trim()}`
          : 'Campus Hackathon',
      }

      if (!LOCAL_MODE) {
        const { error } = await rawFrom('hackathons').insert({
          id: newRow.id,
          source: 'community',
          organizer: newRow.organizer,
          title: newRow.title,
          url: newRow.url,
          start_date: new Date().toISOString(),
          end_date: endTimestamp,
          prize_label: newRow.prize_label,
          tags: newRow.tags,
          mode: newRow.mode,
          city: newRow.city,
          college: newRow.college,
          submitted_by: newRow.submitted_by,
        })
        if (error) throw new Error(error.message)
        return newRow
      }

      const existing = readJson<RadarHackathonRow[]>(LS_CAMPUS_KEY, [])
      writeJson(LS_CAMPUS_KEY, [newRow, ...existing])
      return newRow
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['radar', 'hackathons'] })
    },
  })
}

export function useTeamHackathons() {
  const { workspaceId } = useCurrentWorkspace()
  const teamId = workspaceId || LOCAL_WORKSPACE_ID

  return useQuery({
    queryKey: ['radar', 'team-hackathons', teamId],
    enabled: Boolean(teamId),
    queryFn: async (): Promise<TeamHackathonRow[]> => {
      if (!LOCAL_MODE) {
        const { data, error } = await rawFrom('team_hackathons')
          .select('*')
          .eq('team_id', teamId)
          .is('deleted_at', null)
        if (error) throw new Error(error.message)
        return (data ?? []) as unknown as TeamHackathonRow[]
      }
      const all = readJson<TeamHackathonRow[]>(LS_TEAM_HACKS_KEY, [])
      return all.filter((r) => r.team_id === teamId)
    },
  })
}

export function useSaveForTeam() {
  const { workspaceId } = useCurrentWorkspace()
  const teamId = workspaceId || LOCAL_WORKSPACE_ID
  const qc = useQueryClient()

  return useMutation({
    mutationFn: async (hackathonId: string): Promise<TeamHackathonRow> => {
      if (!LOCAL_MODE) {
        const { data, error } = await rawFrom('team_hackathons')
          .upsert(
            { team_id: teamId, hackathon_id: hackathonId, deleted_at: null },
            { onConflict: 'team_id,hackathon_id' },
          )
          .select('*')
          .single()
        if (error) throw new Error(error.message)
        return data as unknown as TeamHackathonRow
      }

      const existing = readJson<TeamHackathonRow[]>(LS_TEAM_HACKS_KEY, [])
      const found = existing.find((r) => r.team_id === teamId && r.hackathon_id === hackathonId)
      if (found) return found

      const created: TeamHackathonRow = {
        id: crypto.randomUUID(),
        team_id: teamId,
        hackathon_id: hackathonId,
        notified_24h: false,
        created_at: new Date().toISOString(),
      }
      writeJson(LS_TEAM_HACKS_KEY, [created, ...existing])

      // Mirror the `seed_submission_checklist` Postgres trigger locally
      const existingItems = readJson<ChecklistItemRow[]>(LS_CHECKLIST_KEY, [])
      const seeded: ChecklistItemRow[] = DEFAULT_SUBMISSION_ITEMS.map((title) => ({
        id: crypto.randomUUID(),
        team_hackathon_id: created.id,
        title,
        category: 'submission',
        is_done: false,
        assigned_to: null,
        completed_by: null,
        created_at: new Date().toISOString(),
      }))
      writeJson(LS_CHECKLIST_KEY, [...existingItems, ...seeded])

      return created
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['radar', 'team-hackathons', teamId] })
    },
  })
}

export function useChecklistItems(teamHackathonId: string | undefined) {
  const qc = useQueryClient()
  const queryKey = useMemo(
    () => ['radar', 'checklist-items', teamHackathonId] as const,
    [teamHackathonId],
  )

  useEffect(() => {
    if (!teamHackathonId) return

    const onLocalSync = () => {
      void qc.invalidateQueries({ queryKey })
    }
    window.addEventListener('luna:checklist-sync', onLocalSync)

    if (LOCAL_MODE) {
      return () => window.removeEventListener('luna:checklist-sync', onLocalSync)
    }

    const channel = supabase
      .channel(`checklist:${teamHackathonId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'checklist_items',
          filter: `team_hackathon_id=eq.${teamHackathonId}`,
        },
        () => {
          void qc.invalidateQueries({ queryKey })
        },
      )
      .subscribe()

    return () => {
      window.removeEventListener('luna:checklist-sync', onLocalSync)
      void supabase.removeChannel(channel)
    }
  }, [teamHackathonId, qc, queryKey])

  return useQuery({
    queryKey,
    enabled: Boolean(teamHackathonId),
    queryFn: async (): Promise<ChecklistItemRow[]> => {
      if (!teamHackathonId) return []
      if (!LOCAL_MODE) {
        const { data, error } = await rawFrom('checklist_items')
          .select('*')
          .eq('team_hackathon_id', teamHackathonId)
          .order('created_at', { ascending: true })
        if (error) throw new Error(error.message)
        return (data ?? []) as unknown as ChecklistItemRow[]
      }
      const all = readJson<ChecklistItemRow[]>(LS_CHECKLIST_KEY, [])
      return all.filter((i) => i.team_hackathon_id === teamHackathonId)
    },
  })
}

export function useToggleChecklistItem(teamHackathonId: string | undefined) {
  const { user } = useAuth()
  const qc = useQueryClient()

  return useMutation({
    mutationFn: async ({ id, isDone }: { id: string; isDone: boolean }) => {
      const completedBy = isDone ? (user?.id ?? LOCAL_USER_ID) : null
      if (!LOCAL_MODE) {
        const { error } = await rawFrom('checklist_items')
          .update({ is_done: isDone, completed_by: completedBy })
          .eq('id', id)
        if (error) throw new Error(error.message)
        return
      }
      const all = readJson<ChecklistItemRow[]>(LS_CHECKLIST_KEY, [])
      writeJson(
        LS_CHECKLIST_KEY,
        all.map((i) => (i.id === id ? { ...i, is_done: isDone, completed_by: completedBy } : i)),
      )
      window.dispatchEvent(new CustomEvent('luna:checklist-sync'))
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['radar', 'checklist-items', teamHackathonId] })
    },
  })
}

export function useAddTeamTask(teamHackathonId: string | undefined) {
  const qc = useQueryClient()

  return useMutation({
    mutationFn: async ({ title, assignedTo }: { title: string; assignedTo: string | null }) => {
      if (!teamHackathonId) return
      const row: ChecklistItemRow = {
        id: crypto.randomUUID(),
        team_hackathon_id: teamHackathonId,
        title: title.trim(),
        category: 'task',
        is_done: false,
        assigned_to: assignedTo,
        completed_by: null,
        created_at: new Date().toISOString(),
      }
      if (!LOCAL_MODE) {
        const { error } = await rawFrom('checklist_items').insert({
          id: row.id,
          team_hackathon_id: row.team_hackathon_id,
          title: row.title,
          category: 'task',
          is_done: false,
          assigned_to: row.assigned_to,
        })
        if (error) throw new Error(error.message)
        return
      }
      const all = readJson<ChecklistItemRow[]>(LS_CHECKLIST_KEY, [])
      writeJson(LS_CHECKLIST_KEY, [...all, row])
      window.dispatchEvent(new CustomEvent('luna:checklist-sync'))
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['radar', 'checklist-items', teamHackathonId] })
    },
  })
}

export function useAssignTeamTask(teamHackathonId: string | undefined) {
  const qc = useQueryClient()

  return useMutation({
    mutationFn: async ({ id, assignedTo }: { id: string; assignedTo: string | null }) => {
      if (!LOCAL_MODE) {
        const { error } = await rawFrom('checklist_items')
          .update({ assigned_to: assignedTo })
          .eq('id', id)
        if (error) throw new Error(error.message)
        return
      }
      const all = readJson<ChecklistItemRow[]>(LS_CHECKLIST_KEY, [])
      writeJson(
        LS_CHECKLIST_KEY,
        all.map((i) => (i.id === id ? { ...i, assigned_to: assignedTo } : i)),
      )
      window.dispatchEvent(new CustomEvent('luna:checklist-sync'))
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['radar', 'checklist-items', teamHackathonId] })
    },
  })
}

export function useDeleteTeamTask(teamHackathonId: string | undefined) {
  const qc = useQueryClient()

  return useMutation({
    mutationFn: async (id: string) => {
      if (!LOCAL_MODE) {
        const { error } = await rawFrom('checklist_items').delete().eq('id', id)
        if (error) throw new Error(error.message)
        return
      }
      const all = readJson<ChecklistItemRow[]>(LS_CHECKLIST_KEY, [])
      writeJson(
        LS_CHECKLIST_KEY,
        all.filter((i) => i.id !== id),
      )
      window.dispatchEvent(new CustomEvent('luna:checklist-sync'))
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['radar', 'checklist-items', teamHackathonId] })
    },
  })
}

export function useTrigger24hDeadlineNudge() {
  const { user } = useAuth()
  const { workspaceId } = useCurrentWorkspace()
  const qc = useQueryClient()

  return useMutation({
    mutationFn: async ({
      hackathon,
      items,
    }: {
      hackathon: RadarHackathonRow
      items: ChecklistItemRow[]
    }) => {
      const uid = user?.id ?? LOCAL_USER_ID
      const missing = items
        .filter((i) => i.category === 'submission' && !i.is_done)
        .map((i) => i.title)

      const title = `⏳ 24h left: ${hackathon.title}`
      const body =
        missing.length > 0
          ? `Closing in 24h — still unchecked: ${missing.join(', ')}`
          : 'Closing in 24h — all submission items checked! Double-check your links.'

      if (LOCAL_MODE) {
        await requireSupabase()
          .from('notifications')
          .insert({
            workspace_id: workspaceId || LOCAL_WORKSPACE_ID,
            recipient_id: uid,
            hackathon_id: hackathon.id,
            type: 'hackathon.deadline_24h',
            title,
            body,
            deep_link: hackathon.url,
            link_path: '/',
            dedupe_key: `nudge-24h:${hackathon.id}:${Date.now()}`,
          })
      } else {
        const { error } = await rawFrom('notifications').insert({
          user_id: uid,
          hackathon_id: hackathon.id,
          title,
          body,
          is_read: false,
        })
        if (error) throw new Error(error.message)
      }

      await showRadarOSNotification({
        title,
        body,
        url: '/notifications',
        tag: `nudge-24h-${hackathon.id}`,
      })

      return { title, body }
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['notifications'] })
    },
  })
}

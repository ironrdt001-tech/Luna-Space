import { McpServer } from '@modelcontextprotocol/server'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'
import type { VerifiedMcpAuth } from './auth.js'
import {
  addDays,
  DATE_ONLY_RE,
  daysBetween,
  expandEventOccurrences,
  instantDateInTimeZone,
  isDateOnly,
  todayInTimeZone,
  utcIsoToZonedLocal,
  zonedLocalToUtcIso,
} from './dates.js'
import { sanitizeUserText, toolErrorResult, wrapUntrustedResult } from './sanitize.js'

const READ_ONLY_ANNOTATIONS = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
} as const

interface WorkspaceSummary {
  id: string
  name: string
  emoji: string | null
  role: string
  member_count: number
  joined_at: string
}

interface DeadlineEntry {
  source_type: 'task' | 'opportunity_date' | 'project_end' | 'calendar_event'
  id: string
  parent_id: string | null
  title: string | null
  kind: string
  date: string
  end_date: string | null
  all_day: boolean
  starts_at: string | null
  timezone: string | null
  visibility: string
}

export interface CreateLunaMcpOptions {
  supabaseUrl: string
  supabaseAnonKey: string
  auth: VerifiedMcpAuth
  fetchImpl?: typeof fetch
  now?: () => Date
}

function makeScopedClient(opts: CreateLunaMcpOptions, workspaceId?: string): SupabaseClient {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${opts.auth.token}`,
  }
  if (workspaceId) {
    headers['x-workspace-id'] = workspaceId
  }
  return createClient(opts.supabaseUrl, opts.supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      headers,
      ...(opts.fetchImpl ? { fetch: opts.fetchImpl } : {}),
    },
  })
}

function isRateLimitError(err: { hint?: string | null; message?: string | null } | null): boolean {
  if (!err) return false
  return err.hint === 'RATE_LIMITED' || /rate limit/i.test(err.message ?? '')
}

async function enforceRateLimit(
  client: SupabaseClient,
): Promise<{ ok: true } | { ok: false; message: string }> {
  const { error } = await client.rpc('mcp_consume_rate_limit')
  if (!error) return { ok: true }
  if (isRateLimitError(error)) {
    return {
      ok: false,
      message: 'Rate limit reached (30 reads/minute). Please wait and try again.',
    }
  }
  return { ok: false, message: 'Access denied.' }
}

async function requireMemberWorkspace(
  client: SupabaseClient,
  workspaceId: string,
): Promise<{ ok: true; workspace: WorkspaceSummary } | { ok: false; message: string }> {
  const { data, error } = await client.rpc('my_workspaces')
  if (error || !Array.isArray(data)) {
    return { ok: false, message: 'Could not verify workspace membership.' }
  }
  const match = (data as WorkspaceSummary[]).find((w) => w.id === workspaceId)
  if (!match) {
    return { ok: false, message: 'Workspace not found or you are not a member.' }
  }
  return { ok: true, workspace: match }
}

/**
 * Builds a fresh, stateless, strictly read-only MCP Phase 1 server.
 * Only exposes: list_workspaces, get_deadlines, list_tasks.
 * Always queries Supabase with the anon key + caller's OAuth JWT (never service_role).
 */
export function createLunaMcpServer(opts: CreateLunaMcpOptions): McpServer {
  const server = new McpServer({
    name: 'luna-space-mcp',
    version: '1.0.0',
  })

  const getNow = opts.now ?? (() => new Date())

  // 1. list_workspaces
  server.registerTool(
    'list_workspaces',
    {
      title: 'List Workspaces',
      description: 'List the Luna Space workspaces the signed-in user belongs to (read-only).',
      inputSchema: z.object({}),
      annotations: READ_ONLY_ANNOTATIONS,
    },
    async () => {
      const baseClient = makeScopedClient(opts)
      const rl = await enforceRateLimit(baseClient)
      if (!rl.ok) return toolErrorResult(rl.message)

      const { data, error } = await baseClient.rpc('my_workspaces')
      if (error) return toolErrorResult('Could not load workspaces.')

      const workspaces = ((data ?? []) as WorkspaceSummary[]).map((w) => ({
        id: w.id,
        name: sanitizeUserText(w.name, 100),
        emoji: sanitizeUserText(w.emoji, 16),
        role: w.role,
        member_count: w.member_count,
        joined_at: w.joined_at,
      }))
      return wrapUntrustedResult({ workspaces })
    },
  )

  // 2. get_deadlines
  server.registerTool(
    'get_deadlines',
    {
      title: 'Get Deadlines',
      description:
        'List upcoming deadlines (opportunity dates, open task due dates, project end dates, and optional calendar events) in a specific workspace using date-only YYYY-MM-DD values.',
      inputSchema: z.object({
        workspace_id: z.string().uuid(),
        from: z.string().regex(DATE_ONLY_RE, 'Use YYYY-MM-DD').optional(),
        to: z.string().regex(DATE_ONLY_RE, 'Use YYYY-MM-DD').optional(),
        include_events: z.boolean().optional().default(true),
        limit: z.number().int().min(1).max(200).optional().default(50),
      }),
      annotations: READ_ONLY_ANNOTATIONS,
    },
    async ({ workspace_id, from, to, include_events, limit }) => {
      if (from && !isDateOnly(from)) return toolErrorResult('Invalid "from" date — use YYYY-MM-DD.')
      if (to && !isDateOnly(to)) return toolErrorResult('Invalid "to" date — use YYYY-MM-DD.')

      const wsClient = makeScopedClient(opts, workspace_id)
      const rl = await enforceRateLimit(wsClient)
      if (!rl.ok) return toolErrorResult(rl.message)

      const member = await requireMemberWorkspace(wsClient, workspace_id)
      if (!member.ok) return toolErrorResult(member.message)

      const { data: profile } = await wsClient
        .from('profiles')
        .select('timezone')
        .eq('id', opts.auth.userId)
        .maybeSingle()

      const timezone =
        typeof (profile as { timezone?: unknown } | null)?.timezone === 'string' &&
        (profile as { timezone: string }).timezone
          ? (profile as { timezone: string }).timezone
          : 'UTC'

      const start = from ?? todayInTimeZone(timezone, getNow())
      const end = to ?? addDays(start, 30)
      if (start > end) {
        return toolErrorResult('"from" date must be on or before "to" date.')
      }

      const startIso = zonedLocalToUtcIso(`${start}T00:00`, timezone)
      const endIso = zonedLocalToUtcIso(`${addDays(end, 1)}T00:00`, timezone)

      const [oppRes, taskRes, projRes, eventRes] = await Promise.all([
        wsClient
          .from('opportunities')
          .select(
            'id, title, visibility, dates:opportunity_dates(id, kind, all_day, on_date, at_time, source_timezone)',
          )
          .is('deleted_at', null)
          .limit(500),
        wsClient
          .from('tasks')
          .select('id, project_id, title, due_date, due_at, due_timezone, visibility, status')
          .is('deleted_at', null)
          .neq('status', 'done')
          .or(
            `and(due_date.gte.${start},due_date.lte.${end}),and(due_at.gte.${startIso},due_at.lt.${endIso})`,
          )
          .limit(500),
        wsClient
          .from('projects')
          .select('id, name, end_date, visibility, stage')
          .is('deleted_at', null)
          .gte('end_date', start)
          .lte('end_date', end)
          .limit(300),
        include_events
          ? wsClient
              .from('calendar_events')
              .select(
                'id, title, kind, all_day, start_date, end_date, starts_at, ends_at, timezone, rrule, exdates, visibility',
              )
              .is('deleted_at', null)
              .or(
                [
                  `and(start_date.gte.${start},start_date.lte.${end})`,
                  `and(start_date.lt.${start},end_date.gte.${start})`,
                  `and(starts_at.gte.${startIso},starts_at.lt.${endIso})`,
                  'rrule.not.is.null',
                ].join(','),
              )
              .limit(500)
          : Promise.resolve({ data: [], error: null }),
      ])

      if (oppRes.error || taskRes.error || projRes.error || eventRes.error) {
        return toolErrorResult('Could not load deadlines for this workspace.')
      }

      const entries: DeadlineEntry[] = []

      for (const opp of (oppRes.data ?? []) as Array<{
        id: string
        title: string
        visibility: string
        dates?: Array<{
          id: string
          kind: string
          all_day: boolean
          on_date: string | null
          at_time: string | null
          source_timezone: string | null
        }>
      }>) {
        for (const d of opp.dates ?? []) {
          // Place timed items on the viewer's local date, matching Luna's itemDates(item, viewerTz).
          const day = d.on_date ?? (d.at_time ? instantDateInTimeZone(d.at_time, timezone) : null)
          if (!day || day < start || day > end) continue
          entries.push({
            source_type: 'opportunity_date',
            id: d.id,
            parent_id: opp.id,
            title: sanitizeUserText(`${opp.title} — ${d.kind.replace(/_/g, ' ')}`, 300),
            kind: d.kind,
            date: day,
            end_date: null,
            all_day: Boolean(d.all_day),
            starts_at: d.at_time,
            timezone: d.source_timezone,
            visibility: opp.visibility,
          })
        }
      }

      for (const t of (taskRes.data ?? []) as Array<{
        id: string
        project_id: string | null
        title: string
        due_date: string | null
        due_at: string | null
        due_timezone: string | null
        visibility: string
      }>) {
        const day = t.due_date ?? (t.due_at ? instantDateInTimeZone(t.due_at, timezone) : null)
        if (!day || day < start || day > end) continue
        entries.push({
          source_type: 'task',
          id: t.id,
          parent_id: t.project_id,
          title: sanitizeUserText(t.title, 300),
          kind: 'task_due',
          date: day,
          end_date: null,
          all_day: t.due_at === null,
          starts_at: t.due_at,
          timezone: t.due_timezone,
          visibility: t.visibility,
        })
      }

      for (const p of (projRes.data ?? []) as Array<{
        id: string
        name: string
        end_date: string | null
        visibility: string
      }>) {
        if (!p.end_date || p.end_date < start || p.end_date > end) continue
        entries.push({
          source_type: 'project_end',
          id: p.id,
          parent_id: p.id,
          title: sanitizeUserText(`${p.name} — project end`, 300),
          kind: 'milestone',
          date: p.end_date,
          end_date: null,
          all_day: true,
          starts_at: null,
          timezone: null,
          visibility: p.visibility,
        })
      }

      if (include_events) {
        for (const e of (eventRes.data ?? []) as Array<{
          id: string
          title: string
          kind: string
          all_day: boolean
          start_date: string | null
          end_date: string | null
          starts_at: string | null
          ends_at: string | null
          timezone: string | null
          rrule: string | null
          exdates: string[] | null
          visibility: string
        }>) {
          if (e.all_day && e.start_date) {
            const evEnd = e.end_date && e.end_date > e.start_date ? e.end_date : e.start_date
            if (!e.rrule) {
              if (e.start_date <= end && evEnd >= start) {
                entries.push({
                  source_type: 'calendar_event',
                  id: e.id,
                  parent_id: null,
                  title: sanitizeUserText(e.title, 300),
                  kind: e.kind,
                  date: e.start_date,
                  end_date: evEnd > e.start_date ? evEnd : null,
                  all_day: true,
                  starts_at: null,
                  timezone: e.timezone,
                  visibility: e.visibility,
                })
              }
            } else {
              const span = evEnd > e.start_date ? daysBetween(e.start_date, evEnd) : 0
              for (const d of expandEventOccurrences(
                e.start_date,
                e.rrule,
                e.exdates,
                addDays(start, -span),
                end,
              )) {
                const occEnd = span > 0 ? addDays(d, span) : d
                if (d <= end && occEnd >= start) {
                  entries.push({
                    source_type: 'calendar_event',
                    id: e.id,
                    parent_id: null,
                    title: sanitizeUserText(e.title, 300),
                    kind: e.kind,
                    date: d,
                    end_date: span > 0 ? occEnd : null,
                    all_day: true,
                    starts_at: null,
                    timezone: e.timezone,
                    visibility: e.visibility,
                  })
                }
              }
            }
          } else if (e.starts_at) {
            if (!e.rrule) {
              const day = instantDateInTimeZone(e.starts_at, timezone)
              if (day >= start && day <= end) {
                entries.push({
                  source_type: 'calendar_event',
                  id: e.id,
                  parent_id: null,
                  title: sanitizeUserText(e.title, 300),
                  kind: e.kind,
                  date: day,
                  end_date: null,
                  all_day: false,
                  starts_at: e.starts_at,
                  timezone: e.timezone,
                  visibility: e.visibility,
                })
              }
            } else {
              // Expand timed series in the event's own zone (preserving wall-clock across DST),
              // then place each occurrence on the viewer's local calendar day.
              const evTz = e.timezone || timezone
              const local = utcIsoToZonedLocal(e.starts_at, evTz)
              const anchor = local.slice(0, 10)
              const time = local.slice(11)
              for (const d of expandEventOccurrences(
                anchor,
                e.rrule,
                e.exdates,
                addDays(start, -1),
                addDays(end, 1),
              )) {
                const occStartsAt = zonedLocalToUtcIso(`${d}T${time}`, evTz)
                const viewerDay = instantDateInTimeZone(occStartsAt, timezone)
                if (viewerDay >= start && viewerDay <= end) {
                  entries.push({
                    source_type: 'calendar_event',
                    id: e.id,
                    parent_id: null,
                    title: sanitizeUserText(e.title, 300),
                    kind: e.kind,
                    date: viewerDay,
                    end_date: null,
                    all_day: false,
                    starts_at: occStartsAt,
                    timezone: e.timezone,
                    visibility: e.visibility,
                  })
                }
              }
            }
          }
        }
      }

      entries.sort((a, b) =>
        a.date < b.date
          ? -1
          : a.date > b.date
            ? 1
            : (a.starts_at ?? '').localeCompare(b.starts_at ?? '') || a.id.localeCompare(b.id),
      )
      const sliced = entries.slice(0, limit)

      return wrapUntrustedResult({
        workspace_id,
        timezone,
        from: start,
        to: end,
        total: entries.length,
        truncated: entries.length > sliced.length,
        deadlines: sliced,
      })
    },
  )

  // 3. list_tasks
  server.registerTool(
    'list_tasks',
    {
      title: 'List Tasks',
      description:
        'List tasks visible to the signed-in user in a specific workspace (read-only). Private tasks belonging to other members are hidden by RLS.',
      inputSchema: z.object({
        workspace_id: z.string().uuid(),
        project_id: z.string().uuid().optional(),
        status: z.enum(['backlog', 'todo', 'in_progress', 'review', 'done']).optional(),
        mine_only: z.boolean().optional().default(false),
        include_done: z.boolean().optional().default(false),
        limit: z.number().int().min(1).max(200).optional().default(50),
      }),
      annotations: READ_ONLY_ANNOTATIONS,
    },
    async ({ workspace_id, project_id, status, mine_only, include_done, limit }) => {
      const wsClient = makeScopedClient(opts, workspace_id)
      const rl = await enforceRateLimit(wsClient)
      if (!rl.ok) return toolErrorResult(rl.message)

      const member = await requireMemberWorkspace(wsClient, workspace_id)
      if (!member.ok) return toolErrorResult(member.message)

      let query = wsClient
        .from('tasks')
        .select(
          'id, title, description, status, priority, visibility, project_id, assignee_id, owner_id, due_date, due_at, due_timezone, tags, completed_at, updated_at, project:projects(id, name)',
        )
        .is('deleted_at', null)
        .order('due_date', { ascending: true, nullsFirst: false })
        .order('updated_at', { ascending: false })
        .limit(limit)

      if (project_id) query = query.eq('project_id', project_id)
      if (status) query = query.eq('status', status)
      else if (!include_done) query = query.neq('status', 'done')
      if (mine_only) query = query.eq('assignee_id', opts.auth.userId)

      const { data, error } = await query
      if (error) return toolErrorResult('Could not load tasks for this workspace.')

      const tasks = (
        (data ?? []) as Array<{
          id: string
          title: string
          description: string | null
          status: string
          priority: string
          visibility: string
          project_id: string | null
          assignee_id: string | null
          owner_id: string | null
          due_date: string | null
          due_at: string | null
          due_timezone: string | null
          tags: string[] | null
          completed_at: string | null
          updated_at: string
          project: { id: string; name: string } | { id: string; name: string }[] | null
        }>
      ).map((t) => {
        const proj = Array.isArray(t.project) ? t.project[0] : t.project
        return {
          id: t.id,
          title: sanitizeUserText(t.title, 300),
          description: sanitizeUserText(t.description, 1000),
          status: t.status,
          priority: t.priority,
          visibility: t.visibility,
          project_id: t.project_id,
          project_name: sanitizeUserText(proj?.name, 120),
          assignee_id: t.assignee_id,
          owner_id: t.owner_id,
          due_date: t.due_date, // exact YYYY-MM-DD string, never converted through Date
          due_at: t.due_at,
          due_timezone: t.due_timezone,
          tags: (t.tags ?? []).map((tag) => sanitizeUserText(tag, 50)).filter(Boolean),
          completed_at: t.completed_at,
          updated_at: t.updated_at,
        }
      })

      return wrapUntrustedResult({
        workspace_id,
        count: tasks.length,
        tasks,
      })
    },
  )

  return server
}

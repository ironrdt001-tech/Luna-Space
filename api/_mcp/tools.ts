import { createHash } from 'node:crypto'
import { McpServer } from '@modelcontextprotocol/server'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'
import type { VerifiedMcpAuth } from './auth.js'
import {
  addDays,
  DATE_ONLY_RE,
  expandEventOccurrences,
  instantDateInTimeZone,
  isDateOnly,
  todayInTimeZone,
} from './dates.js'
import { sanitizeUserText, toolErrorResult, wrapUntrustedResult } from './sanitize.js'

const READ_ONLY_ANNOTATIONS = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
} as const

const WRITE_TODO_ANNOTATIONS = {
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
} as const

interface RawTaskResult {
  id: string
  title: string
  description: string | null
  status: string
  priority: string
  visibility: string
  project_id: string | null
  project_name: string | null
  assignee_id: string | null
  owner_id: string | null
  due_date: string | null
  due_at: string | null
  due_timezone: string | null
  tags: string[] | null
  completed_at: string | null
  updated_at: string
  client_request_id: string | null
}

function sanitizeTaskOutput(t: RawTaskResult) {
  return {
    id: t.id,
    title: sanitizeUserText(t.title, 300),
    description: sanitizeUserText(t.description, 2000),
    status: t.status,
    priority: t.priority,
    visibility: t.visibility,
    project_id: t.project_id,
    project_name: sanitizeUserText(t.project_name, 120),
    assignee_id: t.assignee_id,
    owner_id: t.owner_id,
    due_date: t.due_date, // exact YYYY-MM-DD string, never converted through Date
    due_at: t.due_at,
    due_timezone: t.due_timezone,
    tags: (t.tags ?? []).map((tag) => sanitizeUserText(tag, 50)).filter(Boolean),
    completed_at: t.completed_at,
    updated_at: t.updated_at,
    client_request_id: t.client_request_id,
  }
}

function makeAutoRequestId(
  workspaceId: string,
  userId: string,
  payload: Record<string, unknown>,
  now: Date,
): string {
  // 2-minute bucket prevents accidental duplicate tasks when a client retries without client_request_id.
  const bucket = Math.floor(now.getTime() / 120_000)
  const digest = createHash('sha256')
    .update(JSON.stringify({ workspaceId, userId, bucket, payload }))
    .digest('hex')
    .slice(0, 32)
  return `auto:${digest}`
}

function mapWriteRpcError(
  err: { code?: string | null; hint?: string | null; message?: string | null },
  fallback: string,
): string {
  if (isRateLimitError(err)) {
    return 'Rate limit reached (10 task writes/minute). Please wait and try again.'
  }
  if (err.code === '42501') {
    return 'Access denied — explicit workspace membership and allowed fields only.'
  }
  if (err.code === 'P0002') {
    return err.message || 'Requested item was not found in this workspace.'
  }
  if (err.code === '22023') {
    return err.message || 'Invalid task field value.'
  }
  return fallback
}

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
 * Builds a fresh, stateless MCP Phase 2 server.
 * Exposes: list_workspaces, get_deadlines, list_tasks, add_todo, update_todo (NO deleting).
 * Always queries Supabase with the anon key + caller's OAuth JWT (never service_role).
 */
export function createLunaMcpServer(opts: CreateLunaMcpOptions): McpServer {
  const server = new McpServer({
    name: 'luna-space-mcp',
    version: '2.0.0',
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

      const [oppRes, taskRes, projRes, eventRes] = await Promise.all([
        wsClient
          .from('opportunities')
          .select(
            'id, title, visibility, dates:opportunity_dates(id, kind, all_day, on_date, at_time, source_timezone)',
          )
          .is('deleted_at', null)
          .limit(300),
        wsClient
          .from('tasks')
          .select('id, project_id, title, due_date, due_at, due_timezone, visibility, status')
          .is('deleted_at', null)
          .neq('status', 'done')
          .or('due_date.not.is.null,due_at.not.is.null')
          .limit(500),
        wsClient
          .from('projects')
          .select('id, name, end_date, visibility, stage')
          .is('deleted_at', null)
          .not('end_date', 'is', null)
          .limit(200),
        include_events
          ? wsClient
              .from('calendar_events')
              .select(
                'id, title, kind, all_day, start_date, end_date, starts_at, ends_at, timezone, rrule, exdates, visibility',
              )
              .is('deleted_at', null)
              .limit(300)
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
          const itemTz = d.source_timezone || timezone
          const day = d.on_date ?? (d.at_time ? instantDateInTimeZone(d.at_time, itemTz) : null)
          if (!day || day < start || day > end) continue
          entries.push({
            source_type: 'opportunity_date',
            id: d.id,
            parent_id: opp.id,
            title: sanitizeUserText(`${opp.title} — ${d.kind.replace(/_/g, ' ')}`, 300),
            kind: d.kind,
            date: day,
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
        const itemTz = t.due_timezone || timezone
        const day = t.due_date ?? (t.due_at ? instantDateInTimeZone(t.due_at, itemTz) : null)
        if (!day || day < start || day > end) continue
        entries.push({
          source_type: 'task',
          id: t.id,
          parent_id: t.project_id,
          title: sanitizeUserText(t.title, 300),
          kind: 'task_due',
          date: day,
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
          starts_at: string | null
          timezone: string | null
          rrule: string | null
          exdates: string[] | null
          visibility: string
        }>) {
          const itemTz = e.timezone || timezone
          const anchor =
            e.start_date ?? (e.starts_at ? instantDateInTimeZone(e.starts_at, itemTz) : null)
          if (!anchor) continue
          const dates = expandEventOccurrences(anchor, e.rrule, e.exdates, start, end, 30)
          for (const day of dates) {
            entries.push({
              source_type: 'calendar_event',
              id: e.id,
              parent_id: null,
              title: sanitizeUserText(e.title, 300),
              kind: e.kind,
              date: day,
              all_day: Boolean(e.all_day),
              starts_at: e.rrule ? null : e.starts_at,
              timezone: e.timezone,
              visibility: e.visibility,
            })
          }
        }
      }

      entries.sort((a, b) =>
        a.date < b.date ? -1 : a.date > b.date ? 1 : a.id.localeCompare(b.id),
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

  // 4. add_todo (Phase 2 — explicit workspace_id, idempotent, no deleting)
  server.registerTool(
    'add_todo',
    {
      title: 'Add To-Do',
      description:
        'Create a new task in a specific Luna Space workspace. Requires explicit workspace_id (no fallback). Retries with the same client_request_id return the existing task without creating duplicates.',
      inputSchema: z
        .object({
          workspace_id: z.string().uuid(),
          title: z.string().trim().min(1).max(300),
          description: z.string().max(20000).optional(),
          project_id: z.string().uuid().optional(),
          visibility: z.enum(['shared', 'private']).optional().default('shared'),
          status: z
            .enum(['backlog', 'todo', 'in_progress', 'review', 'done'])
            .optional()
            .default('todo'),
          priority: z.enum(['low', 'medium', 'high', 'urgent']).optional().default('medium'),
          assignee_id: z.string().uuid().optional(),
          due_date: z.string().regex(DATE_ONLY_RE, 'Use YYYY-MM-DD').optional(),
          tags: z.array(z.string().trim().min(1).max(50)).max(20).optional().default([]),
          client_request_id: z.string().trim().min(1).max(128).optional(),
        })
        .strict(),
      annotations: WRITE_TODO_ANNOTATIONS,
    },
    async ({
      workspace_id,
      title,
      description,
      project_id,
      visibility,
      status,
      priority,
      assignee_id,
      due_date,
      tags,
      client_request_id,
    }) => {
      if (due_date && !isDateOnly(due_date)) {
        return toolErrorResult('Invalid "due_date" — use YYYY-MM-DD.')
      }
      if (project_id && visibility === 'private') {
        return toolErrorResult('Project tasks must have shared visibility.')
      }

      const wsClient = makeScopedClient(opts, workspace_id)
      const member = await requireMemberWorkspace(wsClient, workspace_id)
      if (!member.ok) return toolErrorResult(member.message)

      const requestId =
        client_request_id ??
        makeAutoRequestId(
          workspace_id,
          opts.auth.userId,
          {
            title,
            description: description ?? null,
            project_id: project_id ?? null,
            visibility,
            status,
            priority,
            assignee_id: assignee_id ?? null,
            due_date: due_date ?? null,
            tags,
          },
          getNow(),
        )

      const { data, error } = await wsClient.rpc('mcp_add_todo', {
        p_workspace_id: workspace_id,
        p_title: title,
        p_client_request_id: requestId,
        p_description: description ?? null,
        p_project_id: project_id ?? null,
        p_visibility: visibility,
        p_status: status,
        p_priority: priority,
        p_assignee_id: assignee_id ?? null,
        p_due_date: due_date ?? null,
        p_tags: tags,
      })

      if (error) {
        return toolErrorResult(mapWriteRpcError(error, 'Could not create task.'))
      }

      const payload = data as { created?: boolean; task?: RawTaskResult } | null
      if (!payload?.task) {
        return toolErrorResult('Could not create task.')
      }
      const created = Boolean(payload.created)
      return wrapUntrustedResult({
        workspace_id,
        created,
        deduplicated: !created,
        task: sanitizeTaskOutput(payload.task),
      })
    },
  )

  // 5. update_todo (Phase 2 — explicit workspace_id, strict allowlist, no deleting)
  server.registerTool(
    'update_todo',
    {
      title: 'Update To-Do',
      description:
        'Update editable fields on an existing non-deleted task in a specific Luna Space workspace. Requires explicit workspace_id (no fallback). Deleting tasks or changing workspace/owner/visibility/project is blocked.',
      inputSchema: z
        .object({
          workspace_id: z.string().uuid(),
          task_id: z.string().uuid(),
          title: z.string().trim().min(1).max(300).optional(),
          description: z.string().max(20000).nullable().optional(),
          status: z.enum(['backlog', 'todo', 'in_progress', 'review', 'done']).optional(),
          priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
          due_date: z.string().regex(DATE_ONLY_RE, 'Use YYYY-MM-DD').nullable().optional(),
          assignee_id: z.string().uuid().nullable().optional(),
          tags: z.array(z.string().trim().min(1).max(50)).max(20).optional(),
        })
        .strict(),
      annotations: WRITE_TODO_ANNOTATIONS,
    },
    async ({
      workspace_id,
      task_id,
      title,
      description,
      status,
      priority,
      due_date,
      assignee_id,
      tags,
    }) => {
      if (typeof due_date === 'string' && !isDateOnly(due_date)) {
        return toolErrorResult('Invalid "due_date" — use YYYY-MM-DD.')
      }

      const patch: Record<string, unknown> = {}
      if (title !== undefined) patch.title = title
      if (description !== undefined) patch.description = description
      if (status !== undefined) patch.status = status
      if (priority !== undefined) patch.priority = priority
      if (due_date !== undefined) patch.due_date = due_date
      if (assignee_id !== undefined) patch.assignee_id = assignee_id
      if (tags !== undefined) patch.tags = tags

      if (Object.keys(patch).length === 0) {
        return toolErrorResult('Provide at least one field to update.')
      }

      const wsClient = makeScopedClient(opts, workspace_id)
      const member = await requireMemberWorkspace(wsClient, workspace_id)
      if (!member.ok) return toolErrorResult(member.message)

      const { data, error } = await wsClient.rpc('mcp_update_todo', {
        p_workspace_id: workspace_id,
        p_task_id: task_id,
        p_patch: patch,
      })

      if (error) {
        return toolErrorResult(mapWriteRpcError(error, 'Could not update task.'))
      }

      const payload = data as { task?: RawTaskResult } | null
      if (!payload?.task) {
        return toolErrorResult('Could not update task.')
      }
      return wrapUntrustedResult({
        workspace_id,
        task: sanitizeTaskOutput(payload.task),
      })
    },
  )

  return server
}

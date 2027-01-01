import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/types/database'
import { publicEnv } from './env'
import {
  LOCAL_BACKEND_URL,
  LOCAL_MODE,
  localBackendFetch,
  LocalRealtimeChannel,
} from './local-backend'

export type LunaClient = SupabaseClient<Database>

const CORE_REST_PATHS = new Set([
  'profiles',
  'teams',
  'team_members',
  'hackathons',
  'team_hackathons',
  'checklist_items',
  'notifications',
  'push_subscriptions',
])

let workspaceHeader: string | null = null
let extraTablesReady = false

/** Marks whether `supabase/extra_tables.sql` columns & workspace tables exist in Postgres. */
export function setExtraTablesReady(ready: boolean) {
  extraTablesReady = ready
}

export function isExtraTablesReady(): boolean {
  return extraTablesReady
}

/**
 * Which workspace this tab is looking at (ADR 0018). Sent as `x-workspace-id` on database API
 * calls; the database uses it only when the caller is a member of that workspace.
 */
export function setWorkspaceHeader(id: string | null) {
  workspaceHeader = id
}
export function getWorkspaceHeader(): string | null {
  return workspaceHeader
}

const localFetchWithWorkspace: typeof fetch = (input, init) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
  const headers = new Headers(
    init?.headers ?? (input instanceof Request ? input.headers : undefined),
  )
  if (workspaceHeader && url.includes('/rest/v1/')) headers.set('x-workspace-id', workspaceHeader)
  return localBackendFetch(input, { ...init, headers })
}

const liveFetchWithWorkspace: typeof fetch = (input, init) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
  const headers = new Headers(
    init?.headers ?? (input instanceof Request ? input.headers : undefined),
  )
  const restIdx = url.indexOf('/rest/v1/')
  if (restIdx !== -1) {
    if (workspaceHeader) headers.set('x-workspace-id', workspaceHeader)
    if (!extraTablesReady) {
      const restPath = url.slice(restIdx + 9).split(/[?/]/)[0] ?? ''
      if (!CORE_REST_PATHS.has(restPath)) {
        const parsed = new URL(url)
        const localUrl = `${LOCAL_BACKEND_URL}${parsed.pathname}${parsed.search}`
        return localBackendFetch(localUrl, {
          ...(input instanceof Request ? { method: input.method, body: input.body } : {}),
          ...init,
          headers,
        })
      }
    }
  }
  return fetch(input, { ...init, headers })
}

const client: LunaClient =
  !LOCAL_MODE && publicEnv.ok
    ? createClient<Database>(publicEnv.env.supabaseUrl, publicEnv.env.supabaseAnonKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
        },
        global: { fetch: liveFetchWithWorkspace },
      })
    : (() => {
        const c = createClient<Database>(LOCAL_BACKEND_URL, 'local-development-only', {
          auth: {
            persistSession: false,
            autoRefreshToken: false,
            detectSessionInUrl: false,
          },
          global: { fetch: localFetchWithWorkspace },
        })
        // Realtime is intentionally a no-op locally. It must never open a socket to Supabase.
        c.channel = (() => new LocalRealtimeChannel()) as unknown as typeof c.channel
        c.removeChannel = ((channel: LocalRealtimeChannel) =>
          channel.unsubscribe()) as unknown as typeof c.removeChannel
        return c
      })()

export const supabase: LunaClient = client

/** Use from feature APIs; routes to live Supabase or local browser adapter. */
export function requireSupabase(): LunaClient {
  return supabase
}

export interface RawPostgrestError {
  message: string
  code?: string
  details?: string
  hint?: string
}

export interface RawResponse<T = Record<string, unknown>[]> {
  data: T | null
  error: RawPostgrestError | null
  count: number | null
}

export interface RawFilterBuilder<T = Record<string, unknown>[]> extends PromiseLike<
  RawResponse<T>
> {
  select: (
    cols?: string,
    opts?: { count?: 'exact' | 'planned' | 'estimated'; head?: boolean },
  ) => RawFilterBuilder<T>
  eq: (col: string, val: unknown) => RawFilterBuilder<T>
  neq: (col: string, val: unknown) => RawFilterBuilder<T>
  in: (col: string, vals: readonly unknown[]) => RawFilterBuilder<T>
  gte: (col: string, val: unknown) => RawFilterBuilder<T>
  is: (col: string, val: unknown) => RawFilterBuilder<T>
  order: (col: string, opts?: { ascending?: boolean }) => RawFilterBuilder<T>
  limit: (n: number) => RawFilterBuilder<T>
  single: () => Promise<RawResponse<Record<string, unknown>>>
  maybeSingle: () => Promise<RawResponse<Record<string, unknown>>>
}

export interface RawTableClient {
  select: (
    cols?: string,
    opts?: { count?: 'exact' | 'planned' | 'estimated'; head?: boolean },
  ) => RawFilterBuilder
  insert: (values: Record<string, unknown> | Record<string, unknown>[]) => RawFilterBuilder
  update: (values: Record<string, unknown>) => RawFilterBuilder
  upsert: (
    values: Record<string, unknown> | Record<string, unknown>[],
    opts?: { onConflict?: string },
  ) => RawFilterBuilder
  delete: () => RawFilterBuilder
}

/**
 * Untyped PostgREST table accessor for tables/columns created by `master_schema.sql`
 * before `npm run db:types` is regenerated against the live database.
 */
export function rawFrom(table: string): RawTableClient {
  return requireSupabase().from(table as never) as unknown as RawTableClient
}

import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/types/database'
import { LOCAL_BACKEND_URL, localBackendFetch, LocalRealtimeChannel } from './local-backend'

export type LunaClient = SupabaseClient<Database>

let workspaceHeader: string | null = null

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

const fetchWithWorkspace: typeof fetch = (input, init) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
  const headers = new Headers(
    init?.headers ?? (input instanceof Request ? input.headers : undefined),
  )
  if (workspaceHeader && url.includes('/rest/v1/')) headers.set('x-workspace-id', workspaceHeader)
  return localBackendFetch(input, { ...init, headers })
}

/** All feature queries are served by the browser's local demo store. */
const client = createClient<Database>(LOCAL_BACKEND_URL, 'local-development-only', {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
  global: { fetch: fetchWithWorkspace },
})

// Realtime is intentionally a no-op locally. It must never open a socket to Supabase.
client.channel = (() => new LocalRealtimeChannel()) as unknown as typeof client.channel
client.removeChannel = ((channel: LocalRealtimeChannel) =>
  channel.unsubscribe()) as unknown as typeof client.removeChannel

export const supabase: LunaClient = client

/** Use from feature APIs; requests are handled by the local browser adapter. */
export function requireSupabase(): LunaClient {
  return supabase
}

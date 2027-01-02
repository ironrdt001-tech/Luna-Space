/**
 * Blocks Supabase OAuth 2.1 client tokens (which carry a non-empty `client_id` JWT claim)
 * from invoking Edge Functions outside MCP Phase 1's read-only allowlist.
 *
 * Note: This check inspects the decoded JWT payload only AFTER Supabase/GoTrue JWT
 * verification has passed (or right before forwarding the token to GoTrue/PostgREST).
 * It is defense-in-depth alongside database RLS/RPC guards.
 */
export function extractJwtClientId(authHeader: string | null): string | null {
  if (!authHeader) return null
  const match = authHeader.match(/^Bearer\s+(.+)$/i)
  const token = match?.[1]?.trim()
  if (!token) return null
  const parts = token.split('.')
  if (parts.length !== 3 || !parts[1]) return null
  try {
    const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4)
    const payload = JSON.parse(atob(padded)) as { client_id?: unknown }
    if (typeof payload.client_id !== 'string') return null
    const trimmed = payload.client_id.trim()
    return trimmed.length > 0 ? trimmed : null
  } catch {
    return null
  }
}

export function isOAuthClientRequest(authHeader: string | null): boolean {
  return extractJwtClientId(authHeader) !== null
}

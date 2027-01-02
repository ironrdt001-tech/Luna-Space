import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose'

export interface VerifiedMcpAuth {
  token: string
  userId: string
  clientId: string
  email: string | null
  aud: string | string[] | undefined
}

export type AuthVerifyResult =
  | { ok: true; auth: VerifiedMcpAuth }
  | { ok: false; status: 401 | 403; error: string; description: string }

const jwksCache = new Map<string, JWTVerifyGetKey>()

function getRemoteJwks(supabaseUrl: string): JWTVerifyGetKey {
  const normalized = supabaseUrl.replace(/\/+$/, '')
  let jwks = jwksCache.get(normalized)
  if (!jwks) {
    jwks = createRemoteJWKSet(new URL(`${normalized}/auth/v1/.well-known/jwks.json`))
    jwksCache.set(normalized, jwks)
  }
  return jwks
}

export function parseBearerToken(authHeader: string | null): string | null {
  if (!authHeader) return null
  const match = authHeader.match(/^Bearer\s+(.+)$/i)
  const token = match?.[1]?.trim()
  return token && token.length > 0 ? token : null
}

/**
 * Verifies a Supabase OAuth 2.1 access token against the project's JWKS.
 * Enforces:
 *  - valid ES256/RS256 signature & exp
 *  - issuer === `${supabaseUrl}/auth/v1`
 *  - audience includes `'authenticated'`
 *  - non-empty `sub` (user UUID)
 *  - non-empty `client_id` (rejects normal Luna web session JWTs!)
 *  - optional `allowedClientIds` allowlist (from `MCP_ALLOWED_CLIENT_IDS`)
 */
export async function verifyMcpAccessToken(
  authHeader: string | null,
  options: {
    supabaseUrl: string
    jwks?: JWTVerifyGetKey
    allowedClientIds?: readonly string[] | null
  },
): Promise<AuthVerifyResult> {
  const token = parseBearerToken(authHeader)
  if (!token) {
    return {
      ok: false,
      status: 401,
      error: 'invalid_token',
      description: 'Missing Bearer access token.',
    }
  }

  const normalizedUrl = options.supabaseUrl.replace(/\/+$/, '')
  const expectedIssuer = `${normalizedUrl}/auth/v1`
  const keySet = options.jwks ?? getRemoteJwks(normalizedUrl)

  let payload: Record<string, unknown>
  try {
    const verified = await jwtVerify(token, keySet, {
      issuer: expectedIssuer,
      audience: 'authenticated',
    })
    payload = verified.payload as Record<string, unknown>
  } catch {
    return {
      ok: false,
      status: 401,
      error: 'invalid_token',
      description: 'Access token is invalid or expired.',
    }
  }

  const userId = typeof payload.sub === 'string' ? payload.sub.trim() : ''
  const clientId = typeof payload.client_id === 'string' ? payload.client_id.trim() : ''
  if (!userId) {
    return {
      ok: false,
      status: 401,
      error: 'invalid_token',
      description: 'Access token is missing subject claim.',
    }
  }
  // Reject non-OAuth Luna web session tokens (they have no client_id claim).
  if (!clientId) {
    return {
      ok: false,
      status: 401,
      error: 'invalid_token',
      description: 'An OAuth 2.1 client access token is required for MCP access.',
    }
  }

  if (
    options.allowedClientIds &&
    options.allowedClientIds.length > 0 &&
    !options.allowedClientIds.includes(clientId)
  ) {
    return {
      ok: false,
      status: 403,
      error: 'insufficient_scope',
      description: 'This OAuth client is not permitted to access Luna MCP.',
    }
  }

  return {
    ok: true,
    auth: {
      token,
      userId,
      clientId,
      email: typeof payload.email === 'string' ? payload.email : null,
      aud:
        typeof payload.aud === 'string' || Array.isArray(payload.aud)
          ? (payload.aud as string | string[])
          : undefined,
    },
  }
}

export function getPublicOrigin(req: Request): string {
  const forwardedHost = req.headers.get('x-forwarded-host')?.split(',')[0]?.trim()
  const forwardedProto = req.headers.get('x-forwarded-proto')?.split(',')[0]?.trim()
  if (forwardedHost) {
    return `${forwardedProto || 'https'}://${forwardedHost}`
  }
  return new URL(req.url).origin
}

/** Allows absent Origin (CLI/desktop MCP clients) and rejects untrusted browser Origins. */
export function isAllowedOrigin(req: Request, allowedOrigins: readonly string[]): boolean {
  const origin = req.headers.get('origin')
  if (!origin) return true
  const requestOrigin = getPublicOrigin(req)
  if (origin === requestOrigin) return true
  if (allowedOrigins.includes(origin)) return true
  try {
    const parsed = new URL(origin)
    return parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1'
  } catch {
    return false
  }
}

export function getMcpCorsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get('origin')
  return {
    'Access-Control-Allow-Origin': origin || '*',
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers':
      'Authorization, Content-Type, Accept, Mcp-Session-Id, MCP-Protocol-Version',
    'Access-Control-Expose-Headers': 'WWW-Authenticate, Mcp-Session-Id',
    Vary: 'Origin',
  }
}

export function protectedResourceMetadataUrl(origin: string): string {
  return `${origin.replace(/\/+$/, '')}/.well-known/oauth-protected-resource`
}

export function buildMetadataResponse(origin: string, supabaseUrl: string): Response {
  const normalizedOrigin = origin.replace(/\/+$/, '')
  const normalizedSupa = supabaseUrl.replace(/\/+$/, '')
  const metadata = {
    resource: `${normalizedOrigin}/api/mcp`,
    authorization_servers: [`${normalizedSupa}/auth/v1`],
    bearer_methods_supported: ['header'],
    scopes_supported: ['openid', 'profile', 'email', 'offline_access'],
    resource_name: 'Luna Space MCP (Phase 2 — Read + To-Dos)',
  }
  return new Response(JSON.stringify(metadata), {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'public, max-age=300',
    },
  })
}

export function authChallengeResponse(
  req: Request,
  result: Extract<AuthVerifyResult, { ok: false }>,
): Response {
  const origin = getPublicOrigin(req)
  const metadataUrl = protectedResourceMetadataUrl(origin)
  const challenge = `Bearer resource_metadata="${metadataUrl}", error="${result.error}", error_description="${result.description.replace(/"/g, "'")}"`
  return new Response(
    JSON.stringify({
      error: result.error,
      error_description: result.description,
    }),
    {
      status: result.status,
      headers: {
        ...getMcpCorsHeaders(req),
        'Content-Type': 'application/json',
        'WWW-Authenticate': challenge,
      },
    },
  )
}

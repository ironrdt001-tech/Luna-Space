import { createMcpHandler } from '@modelcontextprotocol/server'
import { checkRateLimit } from '@vercel/firewall'
import {
  authChallengeResponse,
  getMcpCorsHeaders,
  isAllowedOrigin,
  verifyMcpAccessToken,
} from './_mcp/auth.ts'
import { createLunaMcpServer } from './_mcp/tools.ts'

function getAllowedOrigins(): string[] {
  return (process.env.MCP_ALLOWED_ORIGINS ?? process.env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
}

function getAllowedClientIds(): string[] | null {
  const raw = process.env.MCP_ALLOWED_CLIENT_IDS
  if (!raw || !raw.trim()) return null
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
}

function getSupabaseConfig(): { url: string; anonKey: string } | null {
  const url = (process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL ?? '').trim()
  const anonKey = (process.env.SUPABASE_ANON_KEY ?? process.env.VITE_SUPABASE_ANON_KEY ?? '').trim()
  if (!url || !anonKey) return null
  // Defense-in-depth: refuse to run if a secret key was accidentally placed in anonKey.
  if (anonKey.startsWith('sb_secret_')) return null
  return { url, anonKey }
}

function withCors(req: Request, res: Response): Response {
  const headers = new Headers(res.headers)
  for (const [k, v] of Object.entries(getMcpCorsHeaders(req))) {
    headers.set(k, v)
  }
  return new Response(res.body, {
    status: res.status,
    statusText: res.statusText,
    headers,
  })
}

async function handleMcpRequest(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: getMcpCorsHeaders(req) })
  }

  if (!isAllowedOrigin(req, getAllowedOrigins())) {
    return new Response(JSON.stringify({ error: 'forbidden_origin' }), {
      status: 403,
      headers: { ...getMcpCorsHeaders(req), 'Content-Type': 'application/json' },
    })
  }

  // Edge rate-limit layer via Vercel Firewall (gracefully skipped locally / if rule unconfigured).
  try {
    const { rateLimited } = await checkRateLimit('mcp-read', { request: req })
    if (rateLimited) {
      return new Response(
        JSON.stringify({ error: 'rate_limited', error_description: 'Too many requests.' }),
        {
          status: 429,
          headers: { ...getMcpCorsHeaders(req), 'Content-Type': 'application/json' },
        },
      )
    }
  } catch (err) {
    console.warn(
      '[mcp] firewall rate limit check unavailable:',
      err instanceof Error ? err.message : err,
    )
  }

  const config = getSupabaseConfig()
  if (!config) {
    console.error('[mcp] SUPABASE_URL or SUPABASE_ANON_KEY is missing or invalid')
    return new Response(
      JSON.stringify({
        error: 'server_misconfigured',
        error_description: 'MCP server is not configured.',
      }),
      {
        status: 500,
        headers: { ...getMcpCorsHeaders(req), 'Content-Type': 'application/json' },
      },
    )
  }

  const verified = await verifyMcpAccessToken(req.headers.get('authorization'), {
    supabaseUrl: config.url,
    allowedClientIds: getAllowedClientIds(),
  })
  if (!verified.ok) {
    return authChallengeResponse(req, verified)
  }

  const handler = createMcpHandler(() =>
    createLunaMcpServer({
      supabaseUrl: config.url,
      supabaseAnonKey: config.anonKey,
      auth: verified.auth,
    }),
  )

  try {
    const res = await handler.fetch(req)
    return withCors(req, res)
  } catch (err) {
    console.error('[mcp] handler error:', err instanceof Error ? err.message : err)
    return new Response(JSON.stringify({ error: 'internal_error' }), {
      status: 500,
      headers: { ...getMcpCorsHeaders(req), 'Content-Type': 'application/json' },
    })
  }
}

export async function GET(req: Request): Promise<Response> {
  return handleMcpRequest(req)
}

export async function POST(req: Request): Promise<Response> {
  return handleMcpRequest(req)
}

export async function DELETE(req: Request): Promise<Response> {
  return handleMcpRequest(req)
}

export async function OPTIONS(req: Request): Promise<Response> {
  return new Response(null, { status: 204, headers: getMcpCorsHeaders(req) })
}

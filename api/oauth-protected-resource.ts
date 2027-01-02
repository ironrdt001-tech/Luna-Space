import { buildMetadataResponse, getMcpCorsHeaders, getPublicOrigin } from './_mcp/auth.js'

function getSupabaseUrl(): string | null {
  const url = (process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL ?? '').trim()
  return url || null
}

export async function GET(req: Request): Promise<Response> {
  const supabaseUrl = getSupabaseUrl()
  if (!supabaseUrl) {
    console.error('[mcp-metadata] SUPABASE_URL is not configured')
    return new Response(JSON.stringify({ error: 'server_misconfigured' }), {
      status: 500,
      headers: { ...getMcpCorsHeaders(req), 'Content-Type': 'application/json' },
    })
  }
  const res = buildMetadataResponse(getPublicOrigin(req), supabaseUrl)
  const headers = new Headers(res.headers)
  for (const [k, v] of Object.entries(getMcpCorsHeaders(req))) {
    headers.set(k, v)
  }
  return new Response(res.body, { status: res.status, headers })
}

export async function OPTIONS(req: Request): Promise<Response> {
  return new Response(null, { status: 204, headers: getMcpCorsHeaders(req) })
}

// generate-radar-notification — Dynamic AI push notification generator using Gemini.
// Accepts a matched hackathon, user profile (skills + teammates), and last 5 notification titles.
// Calls gemini-3.5-flash-lite with structured JSON output and inserts into `public.notifications`.
import { createClient } from '@supabase/supabase-js'
import { isOAuthClientRequest } from '../_shared/oauth-guard.ts'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const GEMINI_API_KEY = Deno.env.get('GEMINI_API_KEY') ?? ''

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })

interface RadarPayload {
  hackathon: {
    id: string
    title: string
    organizer?: string
    url: string
    prize_label?: string
    end_date?: string
    mode?: string
    city?: string | null
    tags?: string[]
    match_score?: number
    match_reason?: string
  }
  profile?: {
    displayName?: string
    skills?: string[]
    teammates?: Array<{ displayName: string; skills?: string[] }>
    city?: string | null
    workspaceId?: string
  }
  recentTitles?: string[]
}

async function generateCopyWithGemini(
  payload: RadarPayload,
): Promise<{ title: string; body: string }> {
  if (!GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is not configured')
  }

  const { hackathon, profile, recentTitles = [] } = payload
  const userSkills = (profile?.skills ?? []).join(', ') || 'General engineering'
  const teamSummary =
    (profile?.teammates ?? [])
      .map((t) => `${t.displayName} (${(t.skills ?? []).join(', ') || 'builder'})`)
      .join('; ') || 'Solo or duo team'
  const avoidList = recentTitles
    .slice(0, 5)
    .map((t, i) => `${i + 1}. "${t}"`)
    .join('\n')

  const prompt = [
    'You write crisp, scroll-stopping push notifications for a builder workspace app called Luna Space.',
    'Generate ONE personalized hackathon alert as JSON { "title": string, "body": string }.',
    '',
    'Rules:',
    '- Title: max 62 characters, punchy, specific to THIS hackathon and why it fits this user/team.',
    '- Body: max 140 characters, highlight concrete stakes (prize, deadline, skill overlap, or teammate synergy) + clear hook.',
    '- NEVER use generic boilerplate like "New hackathon alert", "Check out this event", "Exciting opportunity", or "Don\'t miss out".',
    "- NEVER repeat phrasing, sentence structure, or opening angles used in the user's last 5 notification titles.",
    '',
    `Hackathon: ${hackathon.title}`,
    `Organizer: ${hackathon.organizer ?? 'Unknown'}`,
    `Prize: ${hackathon.prize_label ?? 'Prizes & Grants'}`,
    `Mode / City: ${hackathon.mode ?? 'online'}${hackathon.city ? ` (${hackathon.city})` : ''}`,
    `Deadline: ${hackathon.end_date ?? 'Upcoming'}`,
    `Tags: ${(hackathon.tags ?? []).join(', ')}`,
    `Match Reason: ${hackathon.match_reason ?? 'Strong skill overlap'} (${hackathon.match_score ?? 85}%)`,
    '',
    `User: ${profile?.displayName ?? 'Builder'} — Skills: ${userSkills}`,
    `Teammates: ${teamSummary}`,
    '',
    'Last 5 notification titles to avoid repeating:',
    avoidList || '(none yet)',
  ].join('\n')

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.9,
        responseMimeType: 'application/json',
        responseSchema: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            body: { type: 'string' },
          },
          required: ['title', 'body'],
        },
      },
    }),
  })

  if (!res.ok) {
    const errText = await res.text()
    throw new Error(`Gemini API error ${res.status}: ${errText}`)
  }

  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>
  }
  const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text
  if (!rawText) throw new Error('Gemini returned empty response')

  const parsed = JSON.parse(rawText) as { title?: string; body?: string }
  if (!parsed.title?.trim() || !parsed.body?.trim()) {
    throw new Error('Gemini returned incomplete JSON')
  }

  return {
    title: parsed.title.trim().slice(0, 190),
    body: parsed.body.trim().slice(0, 900),
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json(405, { error: 'method_not_allowed' })

  const authHeader = req.headers.get('Authorization')
  if (!authHeader) return json(401, { error: 'missing_authorization' })
  if (isOAuthClientRequest(authHeader)) {
    return json(403, { error: 'oauth_client_forbidden' })
  }

  const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false },
  })
  const { data: userData, error: userErr } = await userClient.auth.getUser()
  if (userErr || !userData.user) return json(401, { error: 'unauthorized' })

  const body = (await req.json()) as RadarPayload
  if (!body?.hackathon?.id || !body?.hackathon?.title || !body?.hackathon?.url) {
    return json(400, { error: 'invalid_hackathon_payload' })
  }

  try {
    const generated = await generateCopyWithGemini(body)
    const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } })

    const { data: profileRow } = await admin
      .from('profiles')
      .select('active_workspace_id')
      .eq('id', userData.user.id)
      .maybeSingle()

    const workspaceId = body.profile?.workspaceId ?? profileRow?.active_workspace_id
    if (!workspaceId) return json(400, { error: 'no_active_workspace' })

    const { data: inserted, error: insertErr } = await admin
      .from('notifications')
      .insert({
        workspace_id: workspaceId,
        recipient_id: userData.user.id,
        hackathon_id: body.hackathon.id,
        type: 'hackathon.radar',
        title: generated.title,
        body: generated.body,
        deep_link: body.hackathon.url,
        link_path: '/hackathons',
        dedupe_key: `radar:${body.hackathon.id}:${Date.now()}`,
      })
      .select('*')
      .single()

    if (insertErr) return json(500, { error: insertErr.message })
    return json(200, { notification: inserted })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'generation_failed'
    return json(500, { error: message })
  }
})

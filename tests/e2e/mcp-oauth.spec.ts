import { createHash, randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { POST as mcpPost } from '../../api/mcp.ts'
import { onboardWithInvite, acceptInvite, signIn } from './support/actions'
import { createTestUser, localBackend, serviceRest } from './support/backend'

function readLocalAnonKey(): string {
  if (process.env.E2E_ANON_KEY) return process.env.E2E_ANON_KEY
  if (process.env.VITE_SUPABASE_ANON_KEY) return process.env.VITE_SUPABASE_ANON_KEY
  try {
    const env = readFileSync('.env.local', 'utf8')
    const line = env.split(/\r?\n/).find((l) => l.startsWith('VITE_SUPABASE_ANON_KEY='))
    if (line) return line.slice('VITE_SUPABASE_ANON_KEY='.length).trim()
  } catch {
    // ignore
  }
  throw new Error('Could not resolve local Supabase anon/publishable key')
}

function makePkce() {
  const verifier = randomBytes(32).toString('base64url')
  const challenge = createHash('sha256').update(verifier).digest('base64url')
  return { verifier, challenge }
}

function decodeJwtPayload(token: string): Record<string, unknown> {
  const part = token.split('.')[1]
  if (!part) throw new Error('Malformed JWT')
  return JSON.parse(Buffer.from(part, 'base64url').toString('utf8')) as Record<string, unknown>
}

async function completeOAuthFlow(
  page: Page,
  backendUrl: string,
  clientId: string,
  redirectUri: string,
): Promise<string> {
  const { verifier, challenge } = makePkce()
  const state = randomBytes(16).toString('hex')
  let capturedCode = ''
  let capturedState = ''

  await page.route(`${redirectUri}*`, async (route) => {
    const u = new URL(route.request().url())
    capturedCode = u.searchParams.get('code') ?? ''
    capturedState = u.searchParams.get('state') ?? ''
    await route.fulfill({ status: 200, contentType: 'text/plain', body: 'ok' })
  })

  const authorizeUrl = new URL(`${backendUrl}/auth/v1/oauth/authorize`)
  authorizeUrl.searchParams.set('response_type', 'code')
  authorizeUrl.searchParams.set('client_id', clientId)
  authorizeUrl.searchParams.set('redirect_uri', redirectUri)
  authorizeUrl.searchParams.set('scope', 'openid profile email')
  authorizeUrl.searchParams.set('code_challenge', challenge)
  authorizeUrl.searchParams.set('code_challenge_method', 'S256')
  authorizeUrl.searchParams.set('state', state)

  await page.goto(authorizeUrl.toString())
  await expect(page.getByRole('heading', { name: 'Authorize AI app' })).toBeVisible({
    timeout: 15_000,
  })
  await expect(page.getByText('list_workspaces')).toBeVisible()
  await expect(page.getByText('get_deadlines')).toBeVisible()
  await expect(page.getByText('list_tasks')).toBeVisible()
  await expect(page.getByText('add_todo')).toBeVisible()
  await expect(page.getByText('update_todo')).toBeVisible()
  await page.getByRole('button', { name: 'Allow read & to-do access' }).click()

  await expect.poll(() => capturedCode, { timeout: 15_000 }).not.toBe('')
  expect(capturedState).toBe(state)
  await page.unroute(`${redirectUri}*`)

  const tokenRes = await fetch(`${backendUrl}/auth/v1/oauth/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code: capturedCode,
      redirect_uri: redirectUri,
      client_id: clientId,
      code_verifier: verifier,
    }),
  })
  expect(tokenRes.status).toBe(200)
  const tokenJson = (await tokenRes.json()) as { access_token?: string }
  expect(tokenJson.access_token).toBeTruthy()
  return tokenJson.access_token!
}

async function callMcpTool(
  token: string,
  name: string,
  args: Record<string, unknown>,
): Promise<{ status: number; body: Record<string, unknown> }> {
  const req = new Request('http://localhost:4173/api/mcp', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name, arguments: args },
    }),
  })
  const res = await mcpPost(req)
  const text = await res.text()
  if (!text) return { status: res.status, body: {} }
  const dataLine = text.split('\n').find((l) => l.startsWith('data: '))
  const json = JSON.parse(dataLine ? dataLine.slice(6) : text) as Record<string, unknown>
  return { status: res.status, body: json }
}

test.describe('MCP Phase 2 OAuth 2.1 security, isolation & to-do writes', () => {
  test.skip(!localBackend(), 'needs the local Supabase stack')

  test('OAuth consent, direct Supabase 403 restrictions, isolation, privacy, and YYYY-MM-DD', async ({
    browser,
    isMobile,
  }) => {
    test.skip(isMobile, 'runs once on desktop against local Supabase')
    test.setTimeout(120_000)

    const backend = localBackend()!
    const anonKey = readLocalAnonKey()
    process.env.SUPABASE_URL = backend.url
    process.env.SUPABASE_ANON_KEY = anonKey

    const [ua, ub, uc] = await Promise.all([
      createTestUser('McpAna'),
      createTestUser('McpBen'),
      createTestUser('McpCara'),
    ])

    const ctxA = await browser.newContext()
    const pageA = await ctxA.newPage()
    const ctxB = await browser.newContext()
    const pageB = await ctxB.newPage()
    const ctxC = await browser.newContext()
    const pageC = await ctxC.newPage()

    try {
      // Set up ws1 (Ana + Ben) and ws2 (Cara).
      const inviteUrl = await onboardWithInvite(pageA, ua, 'MCP Team Alpha')
      await pageA.getByRole('button', { name: 'Go to my dashboard' }).click()
      await acceptInvite(pageB, inviteUrl, ub)
      await expect(pageB.getByRole('heading', { level: 1 })).toBeVisible()

      await pageC.goto('/auth/sign-in')
      await signIn(pageC, uc)
      await pageC.getByRole('button', { name: 'Continue' }).click()
      await pageC.getByLabel('Workspace name').fill('MCP Team Beta')
      await pageC.getByRole('button', { name: 'Create workspace' }).click()
      await pageC.getByRole('button', { name: 'Go to my dashboard' }).click()

      const [wsA] = await serviceRest<{ workspace_id: string }[]>(
        `workspace_members?user_id=eq.${ua.id}&select=workspace_id`,
      )
      const [wsC] = await serviceRest<{ workspace_id: string }[]>(
        `workspace_members?user_id=eq.${uc.id}&select=workspace_id`,
      )
      const ws1 = wsA!.workspace_id
      const ws2 = wsC!.workspace_id

      // Seed shared + private tasks and opportunity date with exact YYYY-MM-DD.
      await serviceRest('tasks', {
        method: 'POST',
        body: JSON.stringify([
          {
            workspace_id: ws1,
            owner_id: ua.id,
            visibility: 'shared',
            title: 'WS1 Shared MCP Task',
            due_date: '2027-02-15',
          },
          {
            workspace_id: ws1,
            owner_id: ua.id,
            visibility: 'private',
            title: 'WS1 Ana Secret Task',
            due_date: '2027-02-16',
          },
        ]),
      })

      const [privOpp] = await serviceRest<{ id: string }[]>('opportunities', {
        method: 'POST',
        body: JSON.stringify({
          workspace_id: ws1,
          owner_id: ua.id,
          visibility: 'private',
          type: 'hackathon',
          title: 'Ana Secret Hack',
        }),
      })
      await serviceRest('opportunity_dates', {
        method: 'POST',
        body: JSON.stringify({
          opportunity_id: privOpp!.id,
          workspace_id: ws1,
          kind: 'submission_deadline',
          all_day: true,
          on_date: '2027-02-20',
        }),
      })

      // Dynamic client registration (RFC 7591).
      const redirectUri = 'http://127.0.0.1:4173/oauth/callback-test'
      const regRes = await fetch(`${backend.url}/auth/v1/oauth/clients/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_name: 'Playwright MCP Test Client',
          redirect_uris: [redirectUri],
          token_endpoint_auth_method: 'none',
          grant_types: ['authorization_code', 'refresh_token'],
          response_types: ['code'],
        }),
      })
      expect(regRes.status).toBe(201)
      const reg = (await regRes.json()) as { client_id?: string }
      expect(reg.client_id).toBeTruthy()
      const clientId = reg.client_id!

      // Run real OAuth 2.1 PKCE + consent UI flows for Ana, Ben, and Cara.
      const tokenA = await completeOAuthFlow(pageA, backend.url, clientId, redirectUri)
      const tokenB = await completeOAuthFlow(pageB, backend.url, clientId, redirectUri)
      const tokenC = await completeOAuthFlow(pageC, backend.url, clientId, redirectUri)

      expect(decodeJwtPayload(tokenA).client_id).toBe(clientId)

      // HARD GATE: Direct Supabase calls with OAuth token MUST be blocked!
      const putUserRes = await fetch(`${backend.url}/auth/v1/user`, {
        method: 'PUT',
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${tokenA}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ data: { hacked: true } }),
      })
      expect(putUserRes.status, 'PUT /auth/v1/user must be 403 for OAuth token').toBe(403)

      const mfaRes = await fetch(`${backend.url}/auth/v1/factors`, {
        method: 'POST',
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${tokenA}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ factor_type: 'totp' }),
      })
      expect(mfaRes.status, 'POST /auth/v1/factors must be 403 for OAuth token').toBe(403)

      const insertTaskRes = await fetch(`${backend.url}/rest/v1/tasks`, {
        method: 'POST',
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${tokenA}`,
          'x-workspace-id': ws1,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          workspace_id: ws1,
          owner_id: ua.id,
          visibility: 'shared',
          title: 'Direct write attempt',
        }),
      })
      expect(insertTaskRes.status, 'POST /rest/v1/tasks must be 403 for OAuth token').toBe(403)

      const rpcRes = await fetch(`${backend.url}/rest/v1/rpc/create_workspace`, {
        method: 'POST',
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${tokenA}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ p_name: 'Hacked WS' }),
      })
      expect(rpcRes.status, 'create_workspace RPC must be 403 for OAuth token').toBe(403)

      const msgRes = await fetch(`${backend.url}/rest/v1/messages?select=id`, {
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${tokenA}`,
          'x-workspace-id': ws1,
        },
      })
      expect(await msgRes.json()).toEqual([])

      const noHeaderTasksRes = await fetch(`${backend.url}/rest/v1/tasks?select=id`, {
        headers: { apikey: anonKey, Authorization: `Bearer ${tokenA}` },
      })
      expect(await noHeaderTasksRes.json()).toEqual([])

      // MCP server MUST reject a normal non-OAuth web session JWT with 401.
      const webLoginRes = await fetch(`${backend.url}/auth/v1/token?grant_type=password`, {
        method: 'POST',
        headers: { apikey: anonKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: ua.email, password: ua.password }),
      })
      const webLogin = (await webLoginRes.json()) as { access_token: string }
      const webMcpRes = await callMcpTool(webLogin.access_token, 'list_workspaces', {})
      expect(webMcpRes.status).toBe(401)

      // MCP tool verification: Ana sees shared + private + exact YYYY-MM-DD.
      const anaTasks = await callMcpTool(tokenA, 'list_tasks', { workspace_id: ws1 })
      expect(anaTasks.status).toBe(200)
      const anaTaskText = JSON.stringify(anaTasks.body)
      expect(anaTaskText).toContain('WS1 Shared MCP Task')
      expect(anaTaskText).toContain('WS1 Ana Secret Task')
      expect(anaTaskText).toContain('2027-02-15')

      // Ben (same workspace) sees shared, NOT Ana's private task or opportunity deadline.
      const benTasks = await callMcpTool(tokenB, 'list_tasks', { workspace_id: ws1 })
      const benTaskText = JSON.stringify(benTasks.body)
      expect(benTaskText).toContain('WS1 Shared MCP Task')
      expect(benTaskText).not.toContain('WS1 Ana Secret Task')

      const anaDeadlines = await callMcpTool(tokenA, 'get_deadlines', {
        workspace_id: ws1,
        from: '2027-02-01',
        to: '2027-02-28',
      })
      expect(JSON.stringify(anaDeadlines.body)).toContain('2027-02-20')

      const benDeadlines = await callMcpTool(tokenB, 'get_deadlines', {
        workspace_id: ws1,
        from: '2027-02-01',
        to: '2027-02-28',
      })
      expect(JSON.stringify(benDeadlines.body)).not.toContain('Ana Secret Hack')

      // Cara (other workspace) cannot list Ana's workspaces or tasks.
      const caraWs = await callMcpTool(tokenC, 'list_workspaces', {})
      expect(JSON.stringify(caraWs.body)).toContain(ws2)
      expect(JSON.stringify(caraWs.body)).not.toContain(ws1)

      const caraTasks = await callMcpTool(tokenC, 'list_tasks', { workspace_id: ws1 })
      expect((caraTasks.body.result as { isError?: boolean }).isError).toBe(true)

      // PHASE 2: Direct PATCH / DELETE on public.tasks MUST stay blocked even with OAuth token.
      const [sharedTaskRow] = await serviceRest<{ id: string }[]>(
        `tasks?workspace_id=eq.${ws1}&title=eq.${encodeURIComponent('WS1 Shared MCP Task')}&select=id`,
      )
      const [privTaskRow] = await serviceRest<{ id: string }[]>(
        `tasks?workspace_id=eq.${ws1}&title=eq.${encodeURIComponent('WS1 Ana Secret Task')}&select=id`,
      )
      const directPatchRes = await fetch(
        `${backend.url}/rest/v1/tasks?id=eq.${sharedTaskRow!.id}`,
        {
          method: 'PATCH',
          headers: {
            apikey: anonKey,
            Authorization: `Bearer ${tokenA}`,
            'x-workspace-id': ws1,
            Prefer: 'return=representation',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ title: 'Direct patch blocked' }),
        },
      )
      expect(await directPatchRes.json()).toEqual([])

      const directDelRes = await fetch(`${backend.url}/rest/v1/tasks?id=eq.${sharedTaskRow!.id}`, {
        method: 'DELETE',
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${tokenA}`,
          'x-workspace-id': ws1,
          Prefer: 'return=representation',
        },
      })
      expect(await directDelRes.json()).toEqual([])

      // Direct RPC attack tests: delete attempt, missing header, forged foreign workspace.
      const delRpcRes = await fetch(`${backend.url}/rest/v1/rpc/mcp_update_todo`, {
        method: 'POST',
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${tokenA}`,
          'x-workspace-id': ws1,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          p_workspace_id: ws1,
          p_task_id: sharedTaskRow!.id,
          p_patch: { deleted_at: '2027-02-01T00:00:00Z' },
        }),
      })
      expect(delRpcRes.status, 'mcp_update_todo deleted_at must return 403').toBe(403)

      const noHdrAddRes = await fetch(`${backend.url}/rest/v1/rpc/mcp_add_todo`, {
        method: 'POST',
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${tokenA}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          p_workspace_id: ws1,
          p_title: 'Missing header blocked',
          p_client_request_id: 'e2e-no-hdr',
        }),
      })
      expect(noHdrAddRes.status, 'mcp_add_todo without x-workspace-id must return 403').toBe(403)

      const forgedWsAddRes = await fetch(`${backend.url}/rest/v1/rpc/mcp_add_todo`, {
        method: 'POST',
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${tokenA}`,
          'x-workspace-id': ws2,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          p_workspace_id: ws2,
          p_title: 'Forged ws2 blocked',
          p_client_request_id: 'e2e-forged-ws2',
        }),
      })
      expect(forgedWsAddRes.status, 'mcp_add_todo for foreign ws2 must return 403').toBe(403)

      // MCP add_todo + idempotent retry (zero duplicate rows in Postgres).
      const add1 = await callMcpTool(tokenA, 'add_todo', {
        workspace_id: ws1,
        title: 'MCP Phase 2 Created',
        due_date: '2027-02-22',
        client_request_id: 'e2e-idem-1',
      })
      expect(add1.status).toBe(200)
      const add1Data = JSON.parse(
        (add1.body.result as { content: Array<{ text: string }> }).content[0]!.text,
      ) as { created: boolean; deduplicated: boolean; task: { id: string; due_date: string } }
      expect(add1Data.created).toBe(true)
      expect(add1Data.deduplicated).toBe(false)
      expect(add1Data.task.due_date).toBe('2027-02-22')

      const add2 = await callMcpTool(tokenA, 'add_todo', {
        workspace_id: ws1,
        title: 'MCP Phase 2 Created',
        due_date: '2027-02-22',
        client_request_id: 'e2e-idem-1',
      })
      const add2Data = JSON.parse(
        (add2.body.result as { content: Array<{ text: string }> }).content[0]!.text,
      ) as { created: boolean; deduplicated: boolean; task: { id: string } }
      expect(add2Data.created).toBe(false)
      expect(add2Data.deduplicated).toBe(true)
      expect(add2Data.task.id).toBe(add1Data.task.id)

      const idemRows = await serviceRest<Array<{ id: string }>>(
        `tasks?workspace_id=eq.${ws1}&client_request_id=eq.e2e-idem-1&select=id`,
      )
      expect(idemRows.length).toBe(1)

      // MCP update_todo: status=done populates completed_at; clear due_date to null.
      const upd1 = await callMcpTool(tokenA, 'update_todo', {
        workspace_id: ws1,
        task_id: add1Data.task.id,
        title: 'MCP Phase 2 Done',
        status: 'done',
        due_date: null,
      })
      const upd1Data = JSON.parse(
        (upd1.body.result as { content: Array<{ text: string }> }).content[0]!.text,
      ) as {
        task: {
          title: string
          status: string
          due_date: string | null
          completed_at: string | null
        }
      }
      expect(upd1Data.task.title).toBe('MCP Phase 2 Done')
      expect(upd1Data.task.status).toBe('done')
      expect(upd1Data.task.due_date).toBe(null)
      expect(upd1Data.task.completed_at).toBeTruthy()

      // Isolation: Ben cannot update Ana's private task; Cara cannot add/update in ws1.
      const benUpdPriv = await callMcpTool(tokenB, 'update_todo', {
        workspace_id: ws1,
        task_id: privTaskRow!.id,
        title: 'Ben hijack attempt',
      })
      expect((benUpdPriv.body.result as { isError?: boolean }).isError).toBe(true)

      const caraAddWs1 = await callMcpTool(tokenC, 'add_todo', {
        workspace_id: ws1,
        title: 'Cara cross-ws add',
      })
      expect((caraAddWs1.body.result as { isError?: boolean }).isError).toBe(true)

      const caraUpdWs1 = await callMcpTool(tokenC, 'update_todo', {
        workspace_id: ws1,
        task_id: sharedTaskRow!.id,
        title: 'Cara cross-ws update',
      })
      expect((caraUpdWs1.body.result as { isError?: boolean }).isError).toBe(true)
    } finally {
      await ctxA.close()
      await ctxB.close()
      await ctxC.close()
    }
  })
})

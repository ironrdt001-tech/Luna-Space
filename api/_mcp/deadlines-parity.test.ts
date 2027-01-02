// @vitest-environment node
import { createMcpHandler } from '@modelcontextprotocol/server'
import { describe, expect, it } from 'vitest'
import { expandRecurring, itemDates, toFeedItem } from '../../src/features/calendar/model.ts'
import { occurrenceDates } from '../../src/features/calendar/recurrence.ts'
import { expandEventOccurrences } from './dates.js'
import { createLunaMcpServer } from './tools.js'

const SUPA_URL = 'https://example.supabase.co'
const WS_ID = '20000000-0000-4000-8000-000000000001'
const USER_A = '10000000-0000-4000-8000-000000000001'
const USER_B = '10000000-0000-4000-8000-000000000002'

interface TaskRow {
  id: string
  project_id: string | null
  title: string
  due_date: string | null
  due_at: string | null
  due_timezone: string | null
  visibility: 'shared' | 'private'
  owner_id: string
  status: string
  deleted_at: string | null
}

interface OppRow {
  id: string
  title: string
  visibility: 'shared' | 'private'
  owner_id: string
  deleted_at: string | null
  dates: Array<{
    id: string
    kind: string
    all_day: boolean
    on_date: string | null
    at_time: string | null
    source_timezone: string | null
  }>
}

interface ProjectRow {
  id: string
  name: string
  end_date: string | null
  visibility: 'shared' | 'private'
  owner_id: string
  stage: string
  deleted_at: string | null
}

interface EventRow {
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
  visibility: 'shared' | 'private'
  owner_id: string
  deleted_at: string | null
}

interface FixtureDb {
  timezone: string
  tasks: TaskRow[]
  opps: OppRow[]
  projects: ProjectRow[]
  events: EventRow[]
}

function visibleTo(row: { visibility: 'shared' | 'private'; owner_id: string }, userId: string) {
  return row.visibility === 'shared' || row.owner_id === userId
}

/** Builds a mock Supabase REST layer matching RLS + soft-delete + status filtering. */
function makeParityFetch(db: FixtureDb, userId: string): typeof fetch {
  return async (input) => {
    const url =
      typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
    const json = (body: unknown, status = 200) =>
      new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
      })

    if (url.includes('/rpc/mcp_consume_rate_limit')) return json(null)
    if (url.includes('/rpc/my_workspaces')) {
      return json([
        {
          id: WS_ID,
          name: 'Parity WS',
          emoji: null,
          role: 'owner',
          member_count: 2,
          joined_at: '2027-01-01T00:00:00Z',
        },
      ])
    }
    if (url.includes('/rest/v1/profiles')) return json({ timezone: db.timezone })
    if (url.includes('/rest/v1/tasks')) {
      return json(
        db.tasks.filter(
          (t) => t.deleted_at === null && t.status !== 'done' && visibleTo(t, userId),
        ),
      )
    }
    if (url.includes('/rest/v1/opportunities')) {
      return json(db.opps.filter((o) => o.deleted_at === null && visibleTo(o, userId)))
    }
    if (url.includes('/rest/v1/projects')) {
      return json(
        db.projects.filter(
          (p) => p.deleted_at === null && p.end_date !== null && visibleTo(p, userId),
        ),
      )
    }
    if (url.includes('/rest/v1/calendar_events')) {
      return json(db.events.filter((e) => e.deleted_at === null && visibleTo(e, userId)))
    }
    return json([])
  }
}

/** Runs Luna's own calendar_feed -> toFeedItem -> expandRecurring -> itemDates logic in memory. */
function runCalendarLogic(db: FixtureDb, userId: string, from: string, to: string) {
  const rawRows: Parameters<typeof toFeedItem>[0][] = []

  for (const e of db.events) {
    if (e.deleted_at !== null || !visibleTo(e, userId)) continue
    rawRows.push({
      source_type: 'event',
      source_id: e.id,
      parent_id: null,
      workspace_id: WS_ID,
      title: e.title,
      kind: e.kind,
      all_day: e.all_day,
      start_date: e.start_date,
      end_date: e.end_date,
      starts_at: e.starts_at,
      ends_at: e.ends_at,
      timezone: e.timezone,
      visibility: e.visibility,
      owner_id: e.owner_id,
      rrule: e.rrule,
      exdates: e.exdates,
    })
  }
  for (const o of db.opps) {
    if (o.deleted_at !== null || !visibleTo(o, userId)) continue
    for (const d of o.dates) {
      rawRows.push({
        source_type: 'opportunity_date',
        source_id: d.id,
        parent_id: o.id,
        workspace_id: WS_ID,
        title: `${o.title} — ${d.kind.replace(/_/g, ' ')}`,
        kind: 'deadline',
        all_day: d.all_day,
        start_date: d.on_date,
        end_date: d.on_date,
        starts_at: d.at_time,
        ends_at: d.at_time,
        timezone: d.source_timezone,
        visibility: o.visibility,
        owner_id: o.owner_id,
        rrule: null,
        exdates: null,
      })
    }
  }
  for (const t of db.tasks) {
    if (t.deleted_at !== null || t.status === 'done' || !visibleTo(t, userId)) continue
    if (!t.due_date && !t.due_at) continue
    rawRows.push({
      source_type: 'task',
      source_id: t.id,
      parent_id: t.project_id,
      workspace_id: WS_ID,
      title: t.title,
      kind: 'task_due',
      all_day: t.due_at === null,
      start_date: t.due_date,
      end_date: t.due_date,
      starts_at: t.due_at,
      ends_at: t.due_at,
      timezone: t.due_timezone,
      visibility: t.visibility,
      owner_id: t.owner_id,
      rrule: null,
      exdates: null,
    })
  }
  for (const p of db.projects) {
    if (p.deleted_at !== null || !p.end_date || !visibleTo(p, userId)) continue
    rawRows.push({
      source_type: 'project_end',
      source_id: p.id,
      parent_id: p.id,
      workspace_id: WS_ID,
      title: `${p.name} — project end`,
      kind: 'milestone',
      all_day: true,
      start_date: p.end_date,
      end_date: p.end_date,
      starts_at: null,
      ends_at: null,
      timezone: null,
      visibility: p.visibility,
      owner_id: p.owner_id,
      rrule: null,
      exdates: null,
    })
  }

  const items = rawRows.flatMap((r) => {
    const item = toFeedItem(r)
    return item ? [item] : []
  })
  const expanded = expandRecurring(items, from, to)
  const expected: Array<{
    source_type: string
    id: string
    date: string
    starts_at: string | null
  }> = []

  for (const item of expanded) {
    const dates = itemDates(item, db.timezone)
    if (!dates.length) continue
    const first = dates[0]!
    const last = dates[dates.length - 1]!
    if (first <= to && last >= from) {
      expected.push({
        source_type: item.sourceType === 'event' ? 'calendar_event' : item.sourceType,
        id: item.sourceId,
        date: first,
        starts_at: item.startsAt,
      })
    }
  }
  return expected.sort((a, b) =>
    a.date < b.date
      ? -1
      : a.date > b.date
        ? 1
        : (a.starts_at ?? '').localeCompare(b.starts_at ?? '') || a.id.localeCompare(b.id),
  )
}

async function callGetDeadlines(
  db: FixtureDb,
  userId: string,
  from: string,
  to: string,
  limit = 200,
) {
  const handler = createMcpHandler(() =>
    createLunaMcpServer({
      supabaseUrl: SUPA_URL,
      supabaseAnonKey: 'anon-test-key',
      auth: {
        token: 'fake-oauth-jwt',
        userId,
        clientId: 'mcp-client-1',
        email: 'user@test.local',
        aud: 'authenticated',
      },
      fetchImpl: makeParityFetch(db, userId),
      now: () => new Date('2027-02-01T00:00:00Z'),
    }),
  )
  const res = await handler.fetch(
    new Request('https://luna.example/api/mcp', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: { name: 'get_deadlines', arguments: { workspace_id: WS_ID, from, to, limit } },
      }),
    }),
  )
  expect(res.status).toBe(200)
  const text = await res.text()
  const line = text.split('\n').find((l) => l.startsWith('data: '))
  const json = JSON.parse(line ? line.slice(6) : text) as {
    result: { content: Array<{ text: string }> }
  }
  return JSON.parse(json.result.content[0]!.text) as {
    deadlines: Array<{
      source_type: string
      id: string
      date: string
      end_date: string | null
      starts_at: string | null
      visibility: string
    }>
    total: number
  }
}

describe('MCP expandEventOccurrences — exact parity with Luna recurrence.ts', () => {
  it('matches DAILY (>30 occurrences), WEEKLY (BYDAY + non-Monday anchor + INTERVAL=2), MONTHLY (Jan 31 skips short months), UNTIL, COUNT+exdates, and non-recurring exdates', () => {
    const cases: Array<{
      name: string
      anchor: string
      rrule: string | null
      exdates: string[]
      from: string
      to: string
    }> = [
      {
        name: 'daily over 45 days (no 30-item cap)',
        anchor: '2027-02-01',
        rrule: 'FREQ=DAILY',
        exdates: ['2027-02-10'],
        from: '2027-02-01',
        to: '2027-03-17',
      },
      {
        name: 'weekly INTERVAL=2 BYDAY=MO,WE with Wednesday anchor',
        anchor: '2027-02-03',
        rrule: 'FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,WE',
        exdates: ['2027-02-17'],
        from: '2027-02-01',
        to: '2027-03-31',
      },
      {
        name: 'monthly Jan 31 skips Feb and Apr, hits Mar 31 and May 31',
        anchor: '2027-01-31',
        rrule: 'FREQ=MONTHLY',
        exdates: [],
        from: '2027-01-01',
        to: '2027-06-30',
      },
      {
        name: 'COUNT counts matched occurrences before exdates filtering',
        anchor: '2027-02-01',
        rrule: 'FREQ=WEEKLY;COUNT=3',
        exdates: ['2027-02-08'],
        from: '2027-02-01',
        to: '2027-03-31',
      },
      {
        name: 'UNTIL boundary inclusive',
        anchor: '2027-02-01',
        rrule: 'FREQ=DAILY;INTERVAL=3;UNTIL=20270210',
        exdates: [],
        from: '2027-02-01',
        to: '2027-02-28',
      },
      {
        name: 'non-recurring event ignores exdates',
        anchor: '2027-02-15',
        rrule: null,
        exdates: ['2027-02-15'],
        from: '2027-02-01',
        to: '2027-02-28',
      },
    ]

    for (const c of cases) {
      const actual = expandEventOccurrences(c.anchor, c.rrule, c.exdates, c.from, c.to)
      const expected = occurrenceDates(c.anchor, c.rrule, c.exdates, c.from, c.to)
      expect(actual, c.name).toEqual(expected)
    }

    // Explicitly assert >30 occurrences and Jan-31 skipping Feb/Apr
    expect(
      expandEventOccurrences('2027-02-01', 'FREQ=DAILY', [], '2027-02-01', '2027-03-17').length,
    ).toBe(45)
    expect(
      expandEventOccurrences('2027-01-31', 'FREQ=MONTHLY', [], '2027-01-01', '2027-06-30'),
    ).toEqual(['2027-01-31', '2027-03-31', '2027-05-31'])
  })
})

describe('MCP get_deadlines — exact parity with Luna calendar logic', () => {
  const from = '2027-03-01'
  const to = '2027-03-31'

  const baseDb: FixtureDb = {
    timezone: 'Asia/Kolkata', // UTC+05:30
    tasks: [
      {
        id: 'task-open-from',
        project_id: null,
        title: 'Task on from boundary',
        due_date: '2027-03-01',
        due_at: null,
        due_timezone: null,
        visibility: 'shared',
        owner_id: USER_A,
        status: 'todo',
        deleted_at: null,
      },
      {
        id: 'task-open-to',
        project_id: null,
        title: 'Task on to boundary',
        due_date: '2027-03-31',
        due_at: null,
        due_timezone: null,
        visibility: 'shared',
        owner_id: USER_A,
        status: 'todo',
        deleted_at: null,
      },
      {
        id: 'task-before-from',
        project_id: null,
        title: 'Task day before from',
        due_date: '2027-02-28',
        due_at: null,
        due_timezone: null,
        visibility: 'shared',
        owner_id: USER_A,
        status: 'todo',
        deleted_at: null,
      },
      {
        id: 'task-after-to',
        project_id: null,
        title: 'Task day after to',
        due_date: '2027-04-01',
        due_at: null,
        due_timezone: null,
        visibility: 'shared',
        owner_id: USER_A,
        status: 'todo',
        deleted_at: null,
      },
      {
        id: 'task-done',
        project_id: null,
        title: 'Completed task',
        due_date: '2027-03-10',
        due_at: null,
        due_timezone: null,
        visibility: 'shared',
        owner_id: USER_A,
        status: 'done',
        deleted_at: null,
      },
      {
        id: 'task-deleted',
        project_id: null,
        title: 'Deleted task',
        due_date: '2027-03-11',
        due_at: null,
        due_timezone: null,
        visibility: 'shared',
        owner_id: USER_A,
        status: 'todo',
        deleted_at: '2027-03-01T00:00:00Z',
      },
      {
        id: 'task-timed-in-ist',
        project_id: null,
        // 2027-02-28T18:30:00Z === 2027-03-01T00:00 IST (IN) vs 2027-02-28T10:30 PST (OUT)
        title: 'Timed task at IST midnight on from',
        due_date: null,
        due_at: '2027-02-28T18:30:00Z',
        due_timezone: 'UTC',
        visibility: 'shared',
        owner_id: USER_A,
        status: 'todo',
        deleted_at: null,
      },
      {
        id: 'task-timed-just-before-from',
        project_id: null,
        // 2027-02-28T18:29:00Z === 2027-02-28T23:59 IST (OUT)
        title: 'Timed task 1 min before IST from',
        due_date: null,
        due_at: '2027-02-28T18:29:00Z',
        due_timezone: 'UTC',
        visibility: 'shared',
        owner_id: USER_A,
        status: 'todo',
        deleted_at: null,
      },
      {
        id: 'task-timed-at-to-plus-1',
        project_id: null,
        // 2027-03-31T18:30:00Z === 2027-04-01T00:00 IST (OUT) vs 2027-03-31T11:30 PDT (IN)
        title: 'Timed task at IST midnight after to',
        due_date: null,
        due_at: '2027-03-31T18:30:00Z',
        due_timezone: 'UTC',
        visibility: 'shared',
        owner_id: USER_A,
        status: 'todo',
        deleted_at: null,
      },
      {
        id: 'task-private-ana',
        project_id: null,
        title: 'Ana private task',
        due_date: '2027-03-12',
        due_at: null,
        due_timezone: null,
        visibility: 'private',
        owner_id: USER_A,
        status: 'todo',
        deleted_at: null,
      },
    ],
    opps: [
      {
        id: 'opp-shared',
        title: 'Global Hack',
        visibility: 'shared',
        owner_id: USER_A,
        deleted_at: null,
        dates: [
          {
            id: 'opp-d-dateonly',
            kind: 'submission_deadline',
            all_day: true,
            on_date: '2027-03-15',
            at_time: null,
            source_timezone: null,
          },
          {
            id: 'opp-d-timed-shift',
            kind: 'registration_deadline',
            all_day: false,
            on_date: null,
            // 2027-03-10T20:00:00Z === 2027-03-11T01:30 IST (and 2027-03-10T13:00 PDT)
            at_time: '2027-03-10T20:00:00Z',
            source_timezone: 'America/Los_Angeles',
          },
        ],
      },
      {
        id: 'opp-private',
        title: 'Secret Fellowship',
        visibility: 'private',
        owner_id: USER_A,
        deleted_at: null,
        dates: [
          {
            id: 'opp-d-priv',
            kind: 'submission_deadline',
            all_day: true,
            on_date: '2027-03-18',
            at_time: null,
            source_timezone: null,
          },
        ],
      },
      {
        id: 'opp-deleted',
        title: 'Deleted Hack',
        visibility: 'shared',
        owner_id: USER_A,
        deleted_at: '2027-03-01T00:00:00Z',
        dates: [
          {
            id: 'opp-d-del',
            kind: 'submission_deadline',
            all_day: true,
            on_date: '2027-03-19',
            at_time: null,
            source_timezone: null,
          },
        ],
      },
    ],
    projects: [
      {
        id: 'proj-on-from',
        name: 'Proj From',
        end_date: '2027-03-01',
        visibility: 'shared',
        owner_id: USER_A,
        stage: 'building',
        deleted_at: null,
      },
      {
        id: 'proj-on-to',
        name: 'Proj To',
        end_date: '2027-03-31',
        visibility: 'shared',
        owner_id: USER_A,
        stage: 'building',
        deleted_at: null,
      },
      {
        id: 'proj-out',
        name: 'Proj Outside',
        end_date: '2027-04-01',
        visibility: 'shared',
        owner_id: USER_A,
        stage: 'building',
        deleted_at: null,
      },
      {
        id: 'proj-priv',
        name: 'Ana Secret Proj',
        end_date: '2027-03-20',
        visibility: 'private',
        owner_id: USER_A,
        stage: 'building',
        deleted_at: null,
      },
      {
        id: 'proj-del',
        name: 'Deleted Proj',
        end_date: '2027-03-21',
        visibility: 'shared',
        owner_id: USER_A,
        stage: 'building',
        deleted_at: '2027-03-01T00:00:00Z',
      },
    ],
    events: [
      {
        id: 'ev-multiday-overlap',
        title: 'Sprint Overlap',
        kind: 'milestone',
        all_day: true,
        start_date: '2027-02-26',
        end_date: '2027-03-03',
        starts_at: null,
        ends_at: null,
        timezone: null,
        rrule: null,
        exdates: null,
        visibility: 'shared',
        owner_id: USER_A,
        deleted_at: null,
      },
      {
        id: 'ev-rec-multiday',
        title: 'Recurring Multi-Day',
        kind: 'meeting',
        all_day: true,
        start_date: '2027-02-27',
        end_date: '2027-03-02',
        starts_at: null,
        ends_at: null,
        timezone: null,
        rrule: 'FREQ=MONTHLY',
        exdates: null,
        visibility: 'shared',
        owner_id: USER_A,
        deleted_at: null,
      },
      {
        id: 'ev-rec-monthly-31',
        title: 'Month-End Sync',
        kind: 'meeting',
        all_day: true,
        start_date: '2027-01-31',
        end_date: null,
        starts_at: null,
        ends_at: null,
        timezone: null,
        rrule: 'FREQ=MONTHLY',
        exdates: null,
        visibility: 'shared',
        owner_id: USER_A,
        deleted_at: null,
      },
      {
        id: 'ev-rec-timed-dst',
        title: 'US DST Standup',
        kind: 'meeting',
        all_day: false,
        start_date: null,
        end_date: null,
        // US spring-forward DST happens 2027-03-14. 20:00 America/New_York shifts UTC offset.
        starts_at: '2027-03-07T01:00:00Z', // 2027-03-06 20:00 EST -> 2027-03-07 06:30 IST
        ends_at: '2027-03-07T02:00:00Z',
        timezone: 'America/New_York',
        rrule: 'FREQ=WEEKLY;INTERVAL=1',
        exdates: ['2027-03-20'],
        visibility: 'shared',
        owner_id: USER_A,
        deleted_at: null,
      },
      {
        id: 'ev-private-ana',
        title: 'Ana Private Dentist',
        kind: 'personal',
        all_day: true,
        start_date: '2027-03-25',
        end_date: null,
        starts_at: null,
        ends_at: null,
        timezone: null,
        rrule: null,
        exdates: null,
        visibility: 'private',
        owner_id: USER_A,
        deleted_at: null,
      },
    ],
  }

  it('matches Luna calendar logic exactly for owner (Asia/Kolkata)', async () => {
    const actual = await callGetDeadlines(baseDb, USER_A, from, to)
    const expected = runCalendarLogic(baseDb, USER_A, from, to)

    const actualCompact = actual.deadlines.map((d) => ({
      source_type: d.source_type,
      id: d.id,
      date: d.date,
      starts_at: d.starts_at,
    }))
    expect(actualCompact).toEqual(expected)

    // Verify DST-aware recurring timed standup kept 20:00 America/New_York wall clock
    const standups = actual.deadlines.filter((d) => d.id === 'ev-rec-timed-dst')
    expect(standups.map((s) => s.date)).toEqual(['2027-03-07', '2027-03-14', '2027-03-28'])
    expect(standups.map((s) => s.starts_at)).toEqual([
      '2027-03-07T01:00:00.000Z', // EST (UTC-5)
      '2027-03-14T01:00:00.000Z', // still EST (20:00 on Mar 13)
      '2027-03-28T00:00:00.000Z', // EDT (UTC-4, 20:00 on Mar 27)
    ])

    // Multi-day overlap keeps end_date
    const overlap = actual.deadlines.find((d) => d.id === 'ev-multiday-overlap')
    expect(overlap?.end_date).toBe('2027-03-03')
  })

  it('matches Luna calendar logic exactly for viewer in America/Los_Angeles', async () => {
    const laDb: FixtureDb = { ...baseDb, timezone: 'America/Los_Angeles' }
    const actual = await callGetDeadlines(laDb, USER_A, from, to)
    const expected = runCalendarLogic(laDb, USER_A, from, to)

    const actualCompact = actual.deadlines.map((d) => ({
      source_type: d.source_type,
      id: d.id,
      date: d.date,
      starts_at: d.starts_at,
    }))
    expect(actualCompact).toEqual(expected)

    // Timed opportunity date at 2027-03-10T20:00Z is Mar 10 in PDT (not Mar 11 IST)
    const oppTimed = actual.deadlines.find((d) => d.id === 'opp-d-timed-shift')
    expect(oppTimed?.date).toBe('2027-03-10')
    // Timed task at 2027-03-31T18:30Z is Mar 31 in PDT (inside [Mar 1, Mar 31])
    expect(actual.deadlines.some((d) => d.id === 'task-timed-at-to-plus-1')).toBe(true)
    // Timed task at 2027-02-28T18:30Z is Feb 28 in PST (outside [Mar 1, Mar 31])
    expect(actual.deadlines.some((d) => d.id === 'task-timed-in-ist')).toBe(false)
  })

  it('hides Ana private items from Ben (teammate) and matches calendar logic', async () => {
    const actual = await callGetDeadlines(baseDb, USER_B, from, to)
    const expected = runCalendarLogic(baseDb, USER_B, from, to)

    const actualCompact = actual.deadlines.map((d) => ({
      source_type: d.source_type,
      id: d.id,
      date: d.date,
      starts_at: d.starts_at,
    }))
    expect(actualCompact).toEqual(expected)
    expect(actual.deadlines.some((d) => d.id === 'task-private-ana')).toBe(false)
    expect(actual.deadlines.some((d) => d.id === 'opp-d-priv')).toBe(false)
    expect(actual.deadlines.some((d) => d.id === 'proj-priv')).toBe(false)
    expect(actual.deadlines.some((d) => d.id === 'ev-private-ana')).toBe(false)
  })
})

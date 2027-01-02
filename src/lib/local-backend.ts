import type { PostgrestError } from '@supabase/supabase-js'

type Row = Record<string, unknown>
type Tables = Record<string, Row[]>

const STORE_KEY = 'luna.local.workspace.v1'
export const LOCAL_USER_ID = '11111111-1111-4111-8111-111111111111'
export const LOCAL_PARTNER_ID = '22222222-2222-4222-8222-222222222222'
export const LOCAL_WORKSPACE_ID = '33333333-3333-4333-8333-333333333333'
const PROJECT_A = '44444444-4444-4444-8444-444444444441'
const PROJECT_B = '44444444-4444-4444-8444-444444444442'
const OPP_A = '55555555-5555-4555-8555-555555555551'
const OPP_B = '55555555-5555-4555-8555-555555555552'
const NOTE_A = '66666666-6666-4666-8666-666666666661'
const NOTE_B = '66666666-6666-4666-8666-666666666662'
export const LOCAL_BACKEND_URL = 'http://luna.local'
const envUrl =
  typeof import.meta.env?.VITE_SUPABASE_URL === 'string'
    ? import.meta.env.VITE_SUPABASE_URL.trim()
    : ''
const envKey =
  typeof import.meta.env?.VITE_SUPABASE_ANON_KEY === 'string'
    ? import.meta.env.VITE_SUPABASE_ANON_KEY.trim()
    : ''
const isLoopbackSupabase = /^http:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?(\/|$)/.test(envUrl)
export const LOCAL_MODE =
  import.meta.env?.MODE === 'test' ||
  (!isLoopbackSupabase && import.meta.env?.VITE_USE_SUPABASE !== 'true') ||
  !envUrl ||
  envUrl === LOCAL_BACKEND_URL ||
  !envKey ||
  envKey === 'local-development-only'

const stamp = () => new Date().toISOString()
const day = (offset = 0) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10)
const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString()
const id = () => crypto.randomUUID()

function seededTables(): Tables {
  const profile = {
    id: LOCAL_USER_ID,
    display_name: 'Alex',
    avatar_path: null,
    timezone: 'Asia/Kolkata',
    availability: 'available',
    status_text: null,
    status_expires_at: null,
    active_workspace_id: LOCAL_WORKSPACE_ID,
    bio: 'Building useful things with good people.',
    skills: ['React', 'Product design', 'Prototyping', 'AI Agents'],
    college: 'SRM AP',
    city: 'Bengaluru',
    country: 'India',
    experience_level: 'intermediate',
    github_username: null,
    linkedin_url: null,
    website_url: null,
    devpost_username: null,
    created_at: stamp(),
    updated_at: stamp(),
  }
  const partner = {
    ...profile,
    id: LOCAL_PARTNER_ID,
    display_name: 'Sam',
    availability: 'focusing',
    bio: 'Designing and shipping small tools.',
    skills: ['TypeScript', 'Research', 'Writing'],
  }
  const opportunities: Row[] = [
    {
      id: OPP_A,
      workspace_id: LOCAL_WORKSPACE_ID,
      owner_id: LOCAL_USER_ID,
      visibility: 'shared',
      type: 'hackathon',
      title: 'Open Source Weekend',
      organizer: 'Build Together',
      description: 'A weekend to make a small, useful open source project.',
      official_url: 'https://example.org/open-source-weekend',
      registration_url: 'https://example.org/open-source-weekend/register',
      rules_url: 'https://example.org/open-source-weekend/rules',
      rules_text: 'Build something useful. Keep the scope small.',
      mode: 'online',
      location: null,
      eligibility_text: 'Open to students and independent builders.',
      eligibility_criteria: null,
      team_min: 1,
      team_max: 4,
      is_free: true,
      fee_amount: null,
      fee_currency: 'INR',
      prizes: 'Community awards',
      benefits: 'Mentoring and project feedback',
      required_documents: [],
      tracks: ['Open source', 'Accessibility'],
      tags: ['open-source', 'weekend'],
      status: 'in_progress',
      created_at: ago(60 * 24 * 7),
      updated_at: ago(28),
      deleted_at: null,
      deleted_by: null,
    },
    {
      id: OPP_B,
      workspace_id: LOCAL_WORKSPACE_ID,
      owner_id: LOCAL_PARTNER_ID,
      visibility: 'shared',
      type: 'scholarship',
      title: 'Future Makers Fellowship',
      organizer: 'Northstar Foundation',
      description: 'A fellowship for students exploring technology and community.',
      official_url: 'https://example.org/future-makers',
      registration_url: 'https://example.org/future-makers/apply',
      rules_url: null,
      rules_text: null,
      mode: 'hybrid',
      location: 'Bengaluru, India',
      eligibility_text: 'Undergraduate students in India.',
      eligibility_criteria: null,
      team_min: null,
      team_max: null,
      is_free: true,
      fee_amount: null,
      fee_currency: 'INR',
      prizes: null,
      benefits: 'Mentorship and a learning grant',
      required_documents: ['Short essay', 'Project link'],
      tracks: [],
      tags: ['fellowship', 'learning'],
      status: 'interested',
      created_at: ago(60 * 24 * 3),
      updated_at: ago(60 * 4),
      deleted_at: null,
      deleted_by: null,
    },
  ]
  const tasks: Row[] = [
    {
      id: '77777777-7777-4777-8777-777777777771',
      workspace_id: LOCAL_WORKSPACE_ID,
      owner_id: LOCAL_USER_ID,
      visibility: 'shared',
      project_id: PROJECT_A,
      parent_task_id: null,
      title: 'Sketch the first-run flow',
      description: 'Keep the first session focused on one useful outcome.',
      status: 'done',
      priority: 'medium',
      assignee_id: LOCAL_USER_ID,
      due_date: day(-1),
      due_at: null,
      due_timezone: null,
      position: 1024,
      tags: ['product'],
      client_id: null,
      completed_at: ago(90),
      created_at: ago(60 * 24 * 4),
      updated_at: ago(90),
      deleted_at: null,
      deleted_by: null,
    },
    {
      id: '77777777-7777-4777-8777-777777777772',
      workspace_id: LOCAL_WORKSPACE_ID,
      owner_id: LOCAL_PARTNER_ID,
      visibility: 'shared',
      project_id: PROJECT_A,
      parent_task_id: null,
      title: 'Build the opportunity detail view',
      description: 'Show the deadline, source and next action clearly.',
      status: 'in_progress',
      priority: 'high',
      assignee_id: LOCAL_PARTNER_ID,
      due_date: day(2),
      due_at: null,
      due_timezone: null,
      position: 2048,
      tags: ['ui'],
      client_id: null,
      completed_at: null,
      created_at: ago(60 * 24 * 2),
      updated_at: ago(25),
      deleted_at: null,
      deleted_by: null,
    },
    {
      id: '77777777-7777-4777-8777-777777777773',
      workspace_id: LOCAL_WORKSPACE_ID,
      owner_id: LOCAL_USER_ID,
      visibility: 'shared',
      project_id: PROJECT_A,
      parent_task_id: null,
      title: 'Write the project README',
      description: 'Explain what it does and how to try it.',
      status: 'todo',
      priority: 'medium',
      assignee_id: LOCAL_USER_ID,
      due_date: day(4),
      due_at: null,
      due_timezone: null,
      position: 3072,
      tags: ['docs'],
      client_id: null,
      completed_at: null,
      created_at: ago(60 * 20),
      updated_at: ago(60 * 20),
      deleted_at: null,
      deleted_by: null,
    },
    {
      id: '77777777-7777-4777-8777-777777777774',
      workspace_id: LOCAL_WORKSPACE_ID,
      owner_id: LOCAL_USER_ID,
      visibility: 'shared',
      project_id: PROJECT_B,
      parent_task_id: null,
      title: 'Review fellowship requirements',
      description: 'Check the essay prompt and application dates.',
      status: 'todo',
      priority: 'low',
      assignee_id: LOCAL_USER_ID,
      due_date: day(6),
      due_at: null,
      due_timezone: null,
      position: 1024,
      tags: [],
      client_id: null,
      completed_at: null,
      created_at: ago(60 * 3),
      updated_at: ago(60 * 3),
      deleted_at: null,
      deleted_by: null,
    },
  ]
  const dates: Row[] = [
    {
      id: id(),
      workspace_id: LOCAL_WORKSPACE_ID,
      opportunity_id: OPP_A,
      kind: 'submission_deadline',
      label: null,
      all_day: true,
      on_date: day(3),
      at_time: null,
      source_timezone: null,
      created_at: stamp(),
      updated_at: stamp(),
    },
    {
      id: id(),
      workspace_id: LOCAL_WORKSPACE_ID,
      opportunity_id: OPP_A,
      kind: 'event_start',
      label: null,
      all_day: true,
      on_date: day(1),
      at_time: null,
      source_timezone: null,
      created_at: stamp(),
      updated_at: stamp(),
    },
    {
      id: id(),
      workspace_id: LOCAL_WORKSPACE_ID,
      opportunity_id: OPP_B,
      kind: 'registration_deadline',
      label: null,
      all_day: true,
      on_date: day(10),
      at_time: null,
      source_timezone: null,
      created_at: stamp(),
      updated_at: stamp(),
    },
  ]
  const projectA = {
    id: PROJECT_A,
    workspace_id: LOCAL_WORKSPACE_ID,
    owner_id: LOCAL_USER_ID,
    visibility: 'shared',
    opportunity_id: OPP_A,
    name: 'Open Source Weekend',
    category: 'hackathon',
    summary: 'A small collaborative build for a weekend event.',
    stage: 'building',
    start_date: day(-2),
    end_date: day(3),
    repo_urls: [],
    links: [{ label: 'Event page', url: 'https://example.org/open-source-weekend' }],
    created_at: ago(60 * 24 * 6),
    updated_at: ago(25),
    deleted_at: null,
    deleted_by: null,
  }
  const projectB = {
    id: PROJECT_B,
    workspace_id: LOCAL_WORKSPACE_ID,
    owner_id: LOCAL_PARTNER_ID,
    visibility: 'shared',
    opportunity_id: OPP_B,
    name: 'Fellowship application',
    category: 'personal',
    summary: 'Collect the application materials and share drafts.',
    stage: 'planning',
    start_date: day(0),
    end_date: day(10),
    repo_urls: [],
    links: [],
    created_at: ago(60 * 24),
    updated_at: ago(60 * 4),
    deleted_at: null,
    deleted_by: null,
  }
  const checklistId = '88888888-8888-4888-8888-888888888881'
  const messageRows = [
    {
      id: '99999999-9999-4999-8999-999999999991',
      sender_id: LOCAL_PARTNER_ID,
      body: 'I pushed the first screen draft. The deadline is close enough that we should keep the scope tight.',
      created_at: ago(62),
    },
    {
      id: '99999999-9999-4999-8999-999999999992',
      sender_id: LOCAL_USER_ID,
      body: 'Agreed. I will write down the smallest version we can ship.',
      created_at: ago(54),
    },
    {
      id: '99999999-9999-4999-8999-999999999993',
      sender_id: LOCAL_PARTNER_ID,
      body: 'Sounds good. I will focus on the opportunity detail and task board.',
      created_at: ago(31),
    },
  ].map((m) => ({
    ...m,
    workspace_id: LOCAL_WORKSPACE_ID,
    project_id: PROJECT_A,
    reply_to_id: null,
    kind: 'text',
    metadata: {},
    client_id: null,
    edited_at: null,
    deleted_at: null,
  }))
  const tables: Tables = {
    profiles: [profile, partner],
    workspaces: [
      {
        id: LOCAL_WORKSPACE_ID,
        name: 'Team Luna',
        emoji: '🌙',
        max_members: 12,
        created_at: ago(60 * 24 * 14),
        updated_at: stamp(),
        deleted_at: null,
      },
      {
        id: '22222222-2222-4222-8222-222222222222',
        name: 'Hackathon Alpha',
        emoji: '⚡',
        max_members: 6,
        created_at: ago(60 * 24 * 5),
        updated_at: stamp(),
        deleted_at: null,
      },
    ],
    workspace_members: [
      {
        workspace_id: LOCAL_WORKSPACE_ID,
        user_id: LOCAL_USER_ID,
        seat: 1,
        role: 'owner',
        joined_at: ago(60 * 24 * 14),
      },
      {
        workspace_id: LOCAL_WORKSPACE_ID,
        user_id: LOCAL_PARTNER_ID,
        seat: 2,
        role: 'member',
        joined_at: ago(60 * 24 * 13),
      },
      {
        workspace_id: '22222222-2222-4222-8222-222222222222',
        user_id: LOCAL_USER_ID,
        seat: 1,
        role: 'owner',
        joined_at: ago(60 * 24 * 5),
      },
    ],
    workspace_invitations: [],
    project_guest_memberships: [],
    project_guest_invitations: [],
    project_guest_settings: [
      {
        project_id: PROJECT_A,
        workspace_id: LOCAL_WORKSPACE_ID,
        max_guests: 10,
        collaborators_can_upload: true,
        collaborators_can_create_tasks: true,
        viewers_can_comment: false,
        guests_see_activity: true,
      },
    ],
    opportunities,
    opportunity_dates: dates,
    opportunity_sources: [
      {
        id: id(),
        workspace_id: LOCAL_WORKSPACE_ID,
        opportunity_id: OPP_A,
        url: 'https://example.org/open-source-weekend',
        normalized_url: 'example.org/open-source-weekend',
        domain: 'example.org',
        is_primary: true,
        credibility: 'unverified',
        credibility_reason: null,
        monitor: true,
        created_at: ago(60 * 24 * 7),
        last_checked_at: ago(60 * 24 * 7),
      },
      {
        id: id(),
        workspace_id: LOCAL_WORKSPACE_ID,
        opportunity_id: OPP_B,
        url: 'https://example.org/future-makers',
        normalized_url: 'example.org/future-makers',
        domain: 'example.org',
        is_primary: true,
        credibility: 'unverified',
        credibility_reason: null,
        monitor: true,
        created_at: ago(60 * 24 * 3),
        last_checked_at: ago(60 * 24 * 3),
      },
    ],
    opportunity_field_provenance: [],
    opportunity_field_history: [],
    extraction_runs: [],
    extraction_fields: [],
    projects: [projectA, projectB],
    project_members: [
      {
        project_id: PROJECT_A,
        workspace_id: LOCAL_WORKSPACE_ID,
        user_id: LOCAL_USER_ID,
        role_label: 'Product',
      },
      {
        project_id: PROJECT_A,
        workspace_id: LOCAL_WORKSPACE_ID,
        user_id: LOCAL_PARTNER_ID,
        role_label: 'Design',
      },
      {
        project_id: PROJECT_B,
        workspace_id: LOCAL_WORKSPACE_ID,
        user_id: LOCAL_USER_ID,
        role_label: null,
      },
      {
        project_id: PROJECT_B,
        workspace_id: LOCAL_WORKSPACE_ID,
        user_id: LOCAL_PARTNER_ID,
        role_label: null,
      },
    ],
    tasks,
    task_comments: [
      {
        id: id(),
        workspace_id: LOCAL_WORKSPACE_ID,
        task_id: tasks[1]?.id,
        author_id: LOCAL_USER_ID,
        body: 'I added the source and deadline to the card.',
        edited_at: null,
        created_at: ago(18),
        deleted_at: null,
      },
    ],
    templates: [
      {
        id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
        workspace_id: LOCAL_WORKSPACE_ID,
        title: 'Weekend project checklist',
        kind: 'submission_checklist',
        is_builtin: true,
        items: ['Confirm the demo works', 'Write a short README', 'Share the final link'],
      },
    ],
    checklists: [
      {
        id: checklistId,
        workspace_id: LOCAL_WORKSPACE_ID,
        project_id: PROJECT_A,
        title: 'Submission checklist',
        template_id: null,
        guest_visible: true,
        created_at: ago(60 * 24),
        deleted_at: null,
      },
    ],
    checklist_items: [
      {
        id: id(),
        workspace_id: LOCAL_WORKSPACE_ID,
        checklist_id: checklistId,
        label: 'Confirm the demo works',
        is_done: true,
        position: 1024,
        assignee_id: LOCAL_USER_ID,
        due_date: day(2),
        guest_visible: true,
        created_at: ago(60 * 24),
      },
      {
        id: id(),
        workspace_id: LOCAL_WORKSPACE_ID,
        checklist_id: checklistId,
        label: 'Write a short README',
        is_done: false,
        position: 2048,
        assignee_id: LOCAL_PARTNER_ID,
        due_date: day(3),
        guest_visible: true,
        created_at: ago(60 * 24),
      },
    ],
    calendar_events: [
      {
        id: id(),
        workspace_id: LOCAL_WORKSPACE_ID,
        owner_id: LOCAL_USER_ID,
        visibility: 'shared',
        kind: 'meeting',
        title: 'Weekly project check-in',
        description: 'Decide what is in and out of scope.',
        all_day: false,
        starts_at: new Date(Date.now() + 86_400_000).toISOString(),
        ends_at: new Date(Date.now() + 86_400_000 + 30 * 60_000).toISOString(),
        timezone: 'Asia/Kolkata',
        start_date: null,
        end_date: null,
        rrule: null,
        exdates: [],
        reminder_offsets: [1440, 15],
        project_id: PROJECT_A,
        opportunity_id: null,
        location: null,
        created_at: stamp(),
        updated_at: stamp(),
        deleted_at: null,
        deleted_by: null,
      },
      {
        id: id(),
        workspace_id: LOCAL_WORKSPACE_ID,
        owner_id: LOCAL_PARTNER_ID,
        visibility: 'shared',
        kind: 'milestone',
        title: 'Demo review',
        description: null,
        all_day: true,
        starts_at: null,
        ends_at: null,
        timezone: null,
        start_date: day(2),
        end_date: day(2),
        rrule: null,
        exdates: [],
        reminder_offsets: [1440],
        project_id: PROJECT_A,
        opportunity_id: null,
        location: null,
        created_at: stamp(),
        updated_at: stamp(),
        deleted_at: null,
        deleted_by: null,
      },
    ],
    messages: messageRows,
    message_reactions: [
      {
        message_id: '99999999-9999-4999-8999-999999999992',
        user_id: LOCAL_PARTNER_ID,
        emoji: '👍',
      },
    ],
    poll_votes: [],
    chat_read_state: [
      {
        workspace_id: LOCAL_WORKSPACE_ID,
        user_id: LOCAL_USER_ID,
        last_read_at: ago(10),
        last_read_message_id: '99999999-9999-4999-8999-999999999992',
      },
    ],
    notes: [
      {
        id: NOTE_A,
        workspace_id: LOCAL_WORKSPACE_ID,
        owner_id: LOCAL_USER_ID,
        visibility: 'shared',
        folder_id: null,
        project_id: PROJECT_A,
        kind: 'note',
        title: 'Project notes',
        body_md:
          '## Direction\n\nKeep the first version focused on the core workflow.\n\n- [x] List the key screens\n- [ ] Review the next deadline',
        version: 1,
        pinned: true,
        tags: ['planning'],
        guest_visible: true,
        client_id: null,
        updated_by: LOCAL_USER_ID,
        created_at: ago(60 * 24 * 2),
        updated_at: ago(60 * 2),
        deleted_at: null,
        deleted_by: null,
      },
      {
        id: NOTE_B,
        workspace_id: LOCAL_WORKSPACE_ID,
        owner_id: LOCAL_PARTNER_ID,
        visibility: 'shared',
        folder_id: null,
        project_id: null,
        kind: 'note',
        title: 'Ideas to revisit',
        body_md: 'A short list of possible follow-up improvements.',
        version: 1,
        pinned: false,
        tags: ['ideas'],
        guest_visible: false,
        client_id: null,
        updated_by: LOCAL_PARTNER_ID,
        created_at: ago(60 * 24),
        updated_at: ago(60 * 24),
        deleted_at: null,
        deleted_by: null,
      },
    ],
    vault_folders: [
      {
        id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
        workspace_id: LOCAL_WORKSPACE_ID,
        owner_id: LOCAL_USER_ID,
        visibility: 'shared',
        parent_id: null,
        name: 'Research',
        depth: 0,
        created_at: ago(60 * 24 * 5),
        updated_at: ago(60 * 24 * 2),
        deleted_at: null,
        deleted_by: null,
      },
      {
        id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2',
        workspace_id: LOCAL_WORKSPACE_ID,
        owner_id: LOCAL_USER_ID,
        visibility: 'shared',
        parent_id: null,
        name: 'Project files',
        depth: 0,
        created_at: ago(60 * 24 * 4),
        updated_at: ago(60 * 24 * 2),
        deleted_at: null,
        deleted_by: null,
      },
    ],
    bookmarks: [
      {
        id: id(),
        workspace_id: LOCAL_WORKSPACE_ID,
        owner_id: LOCAL_USER_ID,
        visibility: 'shared',
        folder_id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
        project_id: PROJECT_A,
        kind: 'bookmark',
        title: 'A guide to small projects',
        site_name: 'Example',
        url: 'https://example.org/guides/small-projects',
        description: 'A practical guide to scoping small projects.',
        tags: ['planning', 'reference'],
        created_at: ago(60 * 24 * 2),
        updated_at: ago(60 * 24 * 2),
        deleted_at: null,
        deleted_by: null,
      },
    ],
    files: [],
    activity_log: [
      {
        id: 1,
        workspace_id: LOCAL_WORKSPACE_ID,
        actor_id: LOCAL_PARTNER_ID,
        category: 'project',
        action: 'task_updated',
        entity_type: 'task',
        entity_id: tasks[1]?.id,
        project_id: PROJECT_A,
        summary: 'Sam moved “Build the opportunity detail view” to In progress',
        metadata: {},
        visibility: 'shared',
        guest_visible: false,
        created_at: ago(25),
      },
      {
        id: 2,
        workspace_id: LOCAL_WORKSPACE_ID,
        actor_id: LOCAL_USER_ID,
        category: 'opportunity',
        action: 'opportunity_created',
        entity_type: 'opportunity',
        entity_id: OPP_A,
        project_id: null,
        summary: 'Alex added Open Source Weekend',
        metadata: {},
        visibility: 'shared',
        guest_visible: false,
        created_at: ago(60 * 24 * 7),
      },
    ],
    notifications: [
      {
        id: id(),
        workspace_id: LOCAL_WORKSPACE_ID,
        user_id: LOCAL_USER_ID,
        kind: 'task_assigned',
        type: 'task_assigned',
        title: 'A task is ready for review',
        body: 'Sam updated the opportunity detail view.',
        path: '/projects/' + PROJECT_A,
        link_path: '/projects/' + PROJECT_A,
        read_at: null,
        created_at: ago(45),
        dedupe_key: null,
      },
      {
        id: id(),
        workspace_id: LOCAL_WORKSPACE_ID,
        user_id: LOCAL_USER_ID,
        kind: 'message',
        type: 'message',
        title: 'New message',
        body: 'Sam shared a project update.',
        path: '/chat',
        link_path: '/chat',
        read_at: ago(30),
        created_at: ago(30),
        dedupe_key: null,
      },
    ],
    notification_preferences: [
      {
        user_id: LOCAL_USER_ID,
        deadline_reminder_days: [7, 1, 0],
        timed_reminder_minutes: [1440, 60],
        quiet_start: null,
        quiet_end: null,
        lockscreen_details: false,
      },
    ],
    reminders: [],
    push_subscriptions: [],
    calendar_feed_tokens: [],
    team_posts: [
      {
        id: id(),
        workspace_id: LOCAL_WORKSPACE_ID,
        opportunity_id: OPP_A,
        user_id: LOCAL_USER_ID,
        kind: 'recruiting',
        status: 'open',
        skills: ['frontend', 'accessibility'],
        note: 'Looking for one more person to help with the demo.',
        created_at: ago(60 * 5),
        updated_at: ago(60 * 5),
        deleted_at: null,
      },
    ],
    rate_limit_events: [],
    export_jobs: [],
    app_config: [],
    client_errors: [],
    hackathons: seededRadarHackathons(),
    user_hackathon_actions: [],
  }
  return tables
}

function seededRadarHackathons(): Row[] {
  return [
    {
      id: '99999999-9999-4999-8999-999999999901',
      source: 'devpost',
      organizer: 'Google DeepMind & Devpost',
      title: 'Global Autonomous Agents Hackathon',
      url: 'https://devpost.com/hackathons',
      start_date: day(3),
      end_date: day(21),
      prize_label: '$75,000',
      tags: ['AI Agents', 'Tool Calling', 'Open Source'],
      mode: 'online',
      city: null,
      country: null,
      is_beginner_friendly: true,
      updated_at: stamp(),
    },
    {
      id: '99999999-9999-4999-8999-999999999902',
      source: 'dorahacks',
      organizer: 'ETHIndia & Devfolio',
      title: 'ETHIndia Onchain & Frontend Sprint',
      url: 'https://dorahacks.io/hackathon',
      start_date: day(5),
      end_date: day(18),
      prize_label: '$50,000',
      tags: ['React', 'Web3', 'Smart Contracts'],
      mode: 'hybrid',
      city: 'Bengaluru',
      country: 'India',
      college: null,
      submitted_by: null,
      is_beginner_friendly: false,
      updated_at: stamp(),
    },
    {
      id: '99999999-9999-4999-8999-999999999903',
      source: 'devpost',
      organizer: 'Vercel & Supabase',
      title: 'Fullstack TypeScript & Product Design Jam',
      url: 'https://devpost.com/hackathons?search=typescript',
      start_date: day(7),
      end_date: day(24),
      prize_label: '$30,000',
      tags: ['TypeScript', 'Product design', 'Prototyping'],
      mode: 'online',
      city: null,
      country: null,
      is_beginner_friendly: true,
      updated_at: stamp(),
    },
    {
      id: '99999999-9999-4999-8999-999999999904',
      source: 'dorahacks',
      organizer: 'Major League Hacking',
      title: 'MLH Global Hack Week: Builders Sprint',
      url: 'https://mlh.io',
      start_date: day(10),
      end_date: day(17),
      prize_label: 'Swag & Grants',
      tags: ['Beginner Friendly', 'Fullstack', 'Hardware'],
      mode: 'online',
      city: null,
      country: null,
      is_beginner_friendly: true,
      updated_at: stamp(),
    },
    {
      id: '99999999-9999-4999-8999-999999999905',
      source: 'dorahacks',
      organizer: 'Solana Foundation',
      title: 'Solana DePIN & High-Speed Infra Buildathon',
      url: 'https://solana.com',
      start_date: day(12),
      end_date: day(30),
      prize_label: '$1,000,000',
      tags: ['DePIN', 'High-Speed Infra', 'Payments'],
      mode: 'online',
      city: null,
      country: null,
      college: null,
      submitted_by: null,
      is_beginner_friendly: false,
      updated_at: stamp(),
    },
    {
      id: '99999999-9999-4999-8999-999999999906',
      source: 'community',
      organizer: 'SRM AP Tech Club',
      title: 'SRM AP Amaravati Campus Buildathon',
      url: 'https://devfolio.co/hackathons',
      start_date: day(1),
      end_date: day(4),
      prize_label: '₹1,50,000',
      tags: ['React', 'AI Agents', 'Campus'],
      mode: 'in-person',
      city: 'Bengaluru',
      country: 'India',
      college: 'SRM AP',
      submitted_by: LOCAL_USER_ID,
      is_beginner_friendly: true,
      updated_at: stamp(),
    },
  ]
}

function readTables(): Tables {
  try {
    const saved = localStorage.getItem(STORE_KEY)
    if (saved) {
      const parsed = JSON.parse(saved) as Tables
      let dirty = false
      if (!Array.isArray(parsed.hackathons) || parsed.hackathons.length === 0) {
        parsed.hackathons = seededRadarHackathons()
        dirty = true
      }
      if (!Array.isArray(parsed.user_hackathon_actions)) {
        parsed.user_hackathon_actions = []
        dirty = true
      }
      if (dirty) writeTables(parsed)
      return parsed
    }
  } catch {
    // A new in-memory workspace is still usable if browser storage is unavailable.
  }
  const tables = seededTables()
  writeTables(tables)
  return tables
}

function writeTables(tables: Tables) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(tables))
  } catch {
    // Keep the current view usable in private browsing or when storage is full.
  }
}

export function resetLocalData() {
  try {
    localStorage.removeItem(STORE_KEY)
  } catch {
    // The page will create a fresh demo workspace on its next request.
  }
}

export function syncLocalProfile(displayName: string) {
  const trimmed = displayName.trim()
  if (!trimmed) return
  const tables = readTables()
  const existing = (tables.profiles ?? []).find((p) => p.id === LOCAL_USER_ID)
  if (existing) {
    existing.display_name = trimmed
    existing.updated_at = stamp()
    writeTables(tables)
  }
}

function splitTopLevel(value: string, separator = ','): string[] {
  const out: string[] = []
  let depth = 0
  let quote = ''
  let start = 0
  for (let i = 0; i < value.length; i++) {
    const c = value[i]
    if ((c === '"' || c === "'") && value[i - 1] !== '\\') quote = quote === c ? '' : quote || c
    if (quote) continue
    if (c === '(' || c === '{') depth++
    if (c === ')' || c === '}') depth--
    if (c === separator && depth === 0) {
      out.push(value.slice(start, i).trim())
      start = i + 1
    }
  }
  if (start <= value.length) out.push(value.slice(start).trim())
  return out.filter(Boolean)
}

function isRelationMany(parent: string, relation: string): boolean {
  const child = relation.split('!')[0] ?? relation
  const defs: Record<string, { table: string; key: string; local: string; many: boolean }[]> = {
    opportunities: [{ table: 'opportunity_dates', key: 'opportunity_id', local: 'id', many: true }],
    opportunity_sources: [
      { table: 'opportunities', key: 'id', local: 'opportunity_id', many: false },
    ],
    workspace_members: [{ table: 'profiles', key: 'id', local: 'user_id', many: false }],
    tasks: [{ table: 'projects', key: 'id', local: 'project_id', many: false }],
    checklists: [{ table: 'checklist_items', key: 'checklist_id', local: 'id', many: true }],
    messages: [
      { table: 'message_reactions', key: 'message_id', local: 'id', many: true },
      { table: 'files', key: 'message_id', local: 'id', many: true },
      { table: 'poll_votes', key: 'message_id', local: 'id', many: true },
    ],
    team_posts: [{ table: 'profiles', key: 'id', local: 'user_id', many: false }],
  }
  const def = defs[parent]?.find((d) => d.table === child)
  return def ? def.many : false
}

function relationRows(parent: string, row: Row, relation: string, tables: Tables): Row[] {
  const child = relation.split('!')[0] ?? relation
  const defs: Record<string, { table: string; key: string; local: string; many: boolean }[]> = {
    opportunities: [{ table: 'opportunity_dates', key: 'opportunity_id', local: 'id', many: true }],
    opportunity_sources: [
      { table: 'opportunities', key: 'id', local: 'opportunity_id', many: false },
    ],
    workspace_members: [{ table: 'profiles', key: 'id', local: 'user_id', many: false }],
    tasks: [{ table: 'projects', key: 'id', local: 'project_id', many: false }],
    checklists: [{ table: 'checklist_items', key: 'checklist_id', local: 'id', many: true }],
    messages: [
      { table: 'message_reactions', key: 'message_id', local: 'id', many: true },
      { table: 'files', key: 'message_id', local: 'id', many: true },
      { table: 'poll_votes', key: 'message_id', local: 'id', many: true },
    ],
    team_posts: [{ table: 'profiles', key: 'id', local: 'user_id', many: false }],
  }
  const def = defs[parent]?.find((d) => d.table === child)
  if (!def) return []
  const localValue = row[def.local]
  const found = (tables[child] ?? []).filter((candidate) => candidate[def.key] === localValue)
  return def.many ? found : found.slice(0, 1)
}

function projectSelection(parent: string, row: Row, spec: string, tables: Tables): Row {
  const result: Row = {}
  for (const entry of splitTopLevel(spec)) {
    if (entry === '*' || entry.startsWith('*, ')) Object.assign(result, row)
    const open = entry.indexOf('(')
    if (open >= 0 && entry.endsWith(')')) {
      const head = entry.slice(0, open).trim()
      const colon = head.indexOf(':')
      const key = colon >= 0 ? head.slice(0, colon) : (head.split('!')[0] ?? head)
      const relation = colon >= 0 ? head.slice(colon + 1) : head
      const children = relationRows(parent, row, relation, tables)
      const childTable = relation.split('!')[0] ?? relation
      const selected = children.map((child) =>
        projectSelection(childTable, child, entry.slice(open + 1, -1), tables),
      )
      const isMany = isRelationMany(parent, relation)
      result[key] =
        relation.includes('!inner') && selected.length === 0
          ? null
          : isMany
            ? selected
            : (selected[0] ?? null)
      continue
    }
    if (entry === '*' || entry.startsWith('*, ')) continue
    const colon = entry.indexOf(':')
    const column = colon >= 0 ? entry.slice(colon + 1) : entry
    const key = colon >= 0 ? entry.slice(0, colon) : column
    if (column in row) result[key] = row[column]
  }
  return result
}

function scalar(raw: string): unknown {
  if (raw === 'null') return null
  if (raw === 'true') return true
  if (raw === 'false') return false
  if (/^-?\d+(\.\d+)?$/.test(raw)) return Number(raw)
  return raw.replace(/^"|"$/g, '').replace(/^'|'$/g, '').replace(/\\(.)/g, '$1')
}

function valueAt(row: Row, key: string): unknown {
  return key.split('.').reduce<unknown>((value, part) => {
    if (!value || typeof value !== 'object') return undefined
    return (value as Row)[part]
  }, row)
}

function matchCondition(row: Row, key: string, expression: string): boolean {
  const value = valueAt(row, key)
  if (expression.startsWith('not.')) return !matchCondition(row, key, expression.slice(4))
  if (expression.startsWith('in.(') && expression.endsWith(')')) {
    return splitTopLevel(expression.slice(4, -1)).map(scalar).includes(value)
  }
  const dot = expression.indexOf('.')
  const op = dot < 0 ? 'eq' : expression.slice(0, dot)
  const target = scalar(dot < 0 ? expression : expression.slice(dot + 1))
  if (op === 'is') return target === null ? value == null : value === target
  if (op === 'eq') return value === target || String(value ?? '') === String(target ?? '')
  if (op === 'neq') return value !== target && String(value ?? '') !== String(target ?? '')
  if (op === 'gt') return String(value ?? '') > String(target ?? '')
  if (op === 'gte') return String(value ?? '') >= String(target ?? '')
  if (op === 'lt') return String(value ?? '') < String(target ?? '')
  if (op === 'lte') return String(value ?? '') <= String(target ?? '')
  if (op === 'contains') {
    const list = Array.isArray(value) ? value : []
    const wanted = expression
      .slice(dot + 1)
      .replace(/^\{|\}$/g, '')
      .split(',')
    return wanted.every((item) => list.includes(item.replace(/^"|"$/g, '')))
  }
  if (op === 'like' || op === 'ilike' || op === 'fts' || op === 'wfts') {
    const source = String(value ?? '').toLowerCase()
    const term = String(target ?? '')
      .replace(/[()%*]/g, '')
      .toLowerCase()
    return term
      .split(/\s+/)
      .filter(Boolean)
      .every((part) => source.includes(part))
  }
  return true
}

function matchesOr(row: Row, expression: string): boolean {
  const body = expression.replace(/^or=\(|^\(|\)$/g, '')
  return splitTopLevel(body).some((part) => {
    const inner = part.replace(/^and=\(|^and\(|^\(|\)$/g, '')
    return splitTopLevel(inner).every((condition) => {
      const dot = condition.indexOf('.')
      return dot > 0 && matchCondition(row, condition.slice(0, dot), condition.slice(dot + 1))
    })
  })
}

function filterRows(rows: Row[], url: URL, headers: Headers): Row[] {
  const wsHeader = headers.get('x-workspace-id')
  const filtered = rows.filter((row) => {
    if (
      wsHeader &&
      'workspace_id' in row &&
      row.workspace_id != null &&
      row.workspace_id !== wsHeader
    ) {
      return false
    }
    for (const [key, value] of url.searchParams.entries()) {
      if (['select', 'order', 'limit', 'offset', 'on_conflict', 'columns'].includes(key)) continue
      if (key === 'or') {
        if (!matchesOr(row, value)) return false
      } else if (key === 'and') {
        const body = value.replace(/^\(|\)$/g, '')
        if (
          !splitTopLevel(body).every((part) => {
            const dot = part.indexOf('.')
            return dot > 0 && matchCondition(row, part.slice(0, dot), part.slice(dot + 1))
          })
        )
          return false
      } else if (!matchCondition(row, key, value)) return false
    }
    return true
  })
  const order = url.searchParams.getAll('order')
  for (const orderSpec of order) {
    const specs = splitTopLevel(orderSpec)
    for (let i = specs.length - 1; i >= 0; i--) {
      const [field, direction] = (specs[i] ?? '').split('.')
      filtered.sort((a, b) => {
        const av = valueAt(a, field ?? '')
        const bv = valueAt(b, field ?? '')
        if (av == null && bv == null) return 0
        if (av == null) return (specs[i] ?? '').includes('nullsfirst') ? -1 : 1
        if (bv == null) return (specs[i] ?? '').includes('nullsfirst') ? 1 : -1
        const compared = String(av).localeCompare(String(bv), undefined, { numeric: true })
        return direction === 'desc' ? -compared : compared
      })
    }
  }
  const range = headers.get('range')
  let offset = Number(url.searchParams.get('offset') ?? 0)
  let end = Number.POSITIVE_INFINITY
  if (range) {
    const [from, to] = range.split('-').map(Number)
    if (from !== undefined && Number.isFinite(from)) offset = from
    if (to !== undefined && Number.isFinite(to)) end = to + 1
  }
  const limit = Number(url.searchParams.get('limit'))
  if (Number.isFinite(limit) && limit > 0) end = Math.min(end, offset + limit)
  return filtered.slice(offset, end)
}

function joinData(table: string, rows: Row[], select: string, tables: Tables): Row[] {
  return rows.map((row) => projectSelection(table, row, select || '*', tables))
}

function defaults(table: string, input: Row): Row {
  const row: Row = { ...input }
  if (!('id' in row) && !['chat_read_state', 'notification_preferences'].includes(table))
    row.id = id()
  if (!('created_at' in row) && table !== 'profiles') row.created_at = stamp()
  if (!('updated_at' in row) || !row.updated_at) {
    if (
      ['notes', 'tasks', 'projects', 'opportunities', 'vault_folders', 'profiles'].includes(
        table,
      ) ||
      'updated_at' in input
    ) {
      row.updated_at = stamp()
    }
  }
  if (
    'workspace_id' in row ||
    [
      'opportunities',
      'projects',
      'tasks',
      'notes',
      'messages',
      'calendar_events',
      'bookmarks',
      'vault_folders',
      'notifications',
      'activity_log',
      'team_posts',
      'checklists',
      'checklist_items',
      'files',
      'task_comments',
    ].includes(table)
  )
    row.workspace_id ??= LOCAL_WORKSPACE_ID
  if (
    [
      'opportunities',
      'projects',
      'tasks',
      'notes',
      'calendar_events',
      'bookmarks',
      'vault_folders',
      'files',
    ].includes(table)
  )
    row.owner_id ??= LOCAL_USER_ID
  if (table === 'user_hackathon_actions') {
    row.user_id ??= LOCAL_USER_ID
  }
  if (table === 'tasks') {
    row.position ??= Date.now()
    row.status ??= 'todo'
    row.priority ??= 'medium'
    row.tags ??= []
    row.completed_at = row.status === 'done' ? (row.completed_at ?? stamp()) : null
  }
  if (table === 'notes') {
    row.version ??= 1
    row.pinned ??= false
    row.updated_by ??= LOCAL_USER_ID
    row.body_md ??= ''
    row.tags ??= []
    row.deleted_at ??= null
  }
  if (table === 'messages') {
    row.sender_id ??= LOCAL_USER_ID
    row.kind ??= 'text'
    row.metadata ??= {}
    row.client_id ??= id()
    row.deleted_at ??= null
  }
  if (table === 'opportunities') {
    row.created_at ??= stamp()
    row.updated_at ??= stamp()
    row.status ??= 'saved'
    row.tags ??= []
    row.required_documents ??= []
    row.tracks ??= []
    row.deleted_at ??= null
  }
  return row
}

function saveOpportunity(
  tables: Tables,
  fields: Row,
  dates: Row[],
  opportunityId?: string | null,
  sourceUrl?: string | null,
): string {
  const opportunities = tables.opportunities ?? (tables.opportunities = [])
  let row = opportunityId ? opportunities.find((item) => item.id === opportunityId) : undefined
  if (!row) {
    row = defaults('opportunities', {
      id: id(),
      workspace_id: LOCAL_WORKSPACE_ID,
      owner_id: LOCAL_USER_ID,
      visibility: 'shared',
      mode: 'unknown',
      ...fields,
    })
    opportunities.push(row)
  } else Object.assign(row, fields, { updated_at: stamp() })
  const oid = String(row.id)
  tables.opportunity_dates = (tables.opportunity_dates ?? []).filter(
    (d) => d.opportunity_id !== oid,
  )
  for (const date of dates)
    tables.opportunity_dates.push(defaults('opportunity_dates', { ...date, opportunity_id: oid }))
  if (sourceUrl && !tables.opportunity_sources?.some((source) => source.url === sourceUrl)) {
    const url = String(sourceUrl)
    tables.opportunity_sources ??= []
    tables.opportunity_sources.push(
      defaults('opportunity_sources', {
        workspace_id: LOCAL_WORKSPACE_ID,
        opportunity_id: oid,
        url,
        normalized_url: url
          .replace(/^https?:\/\/(www\.)?/i, '')
          .replace(/\/+$/, '')
          .toLowerCase(),
        domain: new URL(url).hostname,
        is_primary: true,
        monitor: true,
      }),
    )
  }
  return oid
}

function rpc(name: string, args: Row, tables: Tables): unknown {
  const workspaces = tables.workspaces ?? []
  const workspace = workspaces.find((w) => w.id === LOCAL_WORKSPACE_ID)
  switch (name) {
    case 'my_workspaces': {
      const activeId =
        (tables.profiles?.find((p) => p.id === LOCAL_USER_ID)?.active_workspace_id as string) ||
        LOCAL_WORKSPACE_ID
      return (tables.workspaces ?? []).map((w) => ({
        id: w.id,
        name: w.name,
        emoji: w.emoji ?? null,
        role:
          (tables.workspace_members ?? []).find(
            (m) => m.workspace_id === w.id && m.user_id === LOCAL_USER_ID,
          )?.role ?? 'owner',
        member_count:
          (tables.workspace_members ?? []).filter((m) => m.workspace_id === w.id).length || 1,
        max_members: w.max_members ?? 12,
        is_active: w.id === activeId,
      }))
    }
    case 'set_active_workspace': {
      const activeId = (args.p_workspace || args.p_workspace_id) as string
      if (activeId) {
        const p = tables.profiles?.find((p) => p.id === LOCAL_USER_ID)
        if (p) p.active_workspace_id = activeId
      }
      return null
    }
    case 'update_workspace':
      if (workspace) {
        if (args.p_name) workspace.name = args.p_name
        if (args.p_emoji !== undefined && args.p_emoji !== null) workspace.emoji = args.p_emoji
        if (args.p_max_members !== undefined && args.p_max_members !== null)
          workspace.max_members = args.p_max_members
      }
      return null
    case 'create_workspace':
      return LOCAL_WORKSPACE_ID
    case 'create_workspace_invitation':
    case 'create_project_invitation':
      return {
        ok: true,
        token: id().replace(/-/g, ''),
        expires_at: new Date(Date.now() + 7 * 86_400_000).toISOString(),
      }
    case 'revoke_workspace_invitation':
    case 'revoke_project_invitation':
    case 'set_guest_role':
    case 'remove_project_guest':
    case 'leave_project':
    case 'leave_workspace':
    case 'remove_workspace_member':
      return { ok: true }
    case 'accept_workspace_invitation':
      return { ok: true, workspace_id: LOCAL_WORKSPACE_ID }
    case 'accept_project_invitation':
      return { ok: true, project_id: PROJECT_A }
    case 'workspace_usage':
      return {
        members: 2,
        opportunities: (tables.opportunities ?? []).length,
        projects: (tables.projects ?? []).length,
        tasks: (tables.tasks ?? []).length,
        notes: (tables.notes ?? []).length,
        messages: (tables.messages ?? []).length,
        files: (tables.files ?? []).length,
        storage_bytes: 0,
        trash_bytes: 0,
        database_bytes: 0,
      }
    case 'save_opportunity':
    case 'accept_extraction':
      return saveOpportunity(
        tables,
        (args.p_fields ?? {}) as Row,
        (args.p_dates ?? []) as Row[],
        args.p_id as string | null,
        args.p_source_url as string | null,
      )
    case 'convert_opportunity_to_project': {
      const opportunity = (tables.opportunities ?? []).find((o) => o.id === args.p_opportunity)
      if (!opportunity) return null
      const project = defaults('projects', {
        workspace_id: LOCAL_WORKSPACE_ID,
        owner_id: LOCAL_USER_ID,
        visibility: 'shared',
        opportunity_id: opportunity.id,
        name: opportunity.title,
        category: opportunity.type === 'scholarship' ? 'personal' : 'hackathon',
        summary: opportunity.description ?? null,
        stage: 'planning',
        start_date: null,
        end_date: null,
        repo_urls: [],
        links: [],
      })
      tables.projects ??= []
      tables.projects.push(project)
      return project.id
    }
    case 'save_note': {
      const note = (tables.notes ?? []).find((n) => n.id === args.p_id)
      if (!note) return { ok: false, code: 'NOT_FOUND' }
      if (note.version !== args.p_version) {
        return {
          ok: false,
          code: 'VERSION_CONFLICT',
          version: note.version,
          title: note.title,
          body_md: note.body_md,
          updated_by: note.updated_by,
        }
      }
      note.title = args.p_title
      note.body_md = args.p_body
      note.version = Number(note.version ?? 0) + 1
      note.updated_by = LOCAL_USER_ID
      note.updated_at = stamp()
      return { ok: true, version: note.version }
    }
    case 'search_workspace': {
      const term = String(args.p_q ?? '')
        .toLowerCase()
        .trim()
      if (!term) return []
      const kinds = Array.isArray(args.p_kinds) ? (args.p_kinds as string[]) : null
      const hits: Row[] = []
      const add = (kind: string, source: Row[], titleKey: string, snippetKey: string) => {
        if (kinds && !kinds.includes(kind)) return
        for (const row of source) {
          const title = String(row[titleKey] ?? '')
          const snippet = String(row[snippetKey] ?? title)
          if ((title + ' ' + snippet).toLowerCase().includes(term)) {
            hits.push({
              kind,
              id: row.id,
              title: title || null,
              snippet: snippet.slice(0, 160),
              project_id: row.project_id ?? null,
              folder_id: row.folder_id ?? null,
              rank: 1,
              updated_at: row.updated_at ?? row.created_at ?? stamp(),
            })
          }
        }
      }
      add('note', tables.notes ?? [], 'title', 'body_md')
      add('bookmark', tables.bookmarks ?? [], 'title', 'description')
      add('file', tables.files ?? [], 'file_name', 'file_name')
      add('message', tables.messages ?? [], 'body', 'body')
      add('opportunity', tables.opportunities ?? [], 'title', 'description')
      add('task', tables.tasks ?? [], 'title', 'description')
      add('project', tables.projects ?? [], 'name', 'summary')
      return hits.slice(0, Number(args.p_limit ?? 40))
    }
    case 'recycle_bin':
      return []
    case 'restore_item': {
      const tableByKind: Record<string, string> = {
        opportunity: 'opportunities',
        project: 'projects',
        task: 'tasks',
        note: 'notes',
        bookmark: 'bookmarks',
        event: 'calendar_events',
        folder: 'vault_folders',
        file: 'files',
      }
      const table = tableByKind[String(args.p_kind)]
      const row = table ? (tables[table] ?? []).find((item) => item.id === args.p_id) : undefined
      if (row) {
        row.deleted_at = null
        row.deleted_by = null
      }
      return null
    }
    case 'get_personalized_hackathons': {
      const uid = String(args.p_user_id || LOCAL_USER_ID)
      const me = (tables.profiles ?? []).find((p) => p.id === uid)
      const userSkills = Array.isArray(me?.skills) ? (me.skills as string[]) : []
      const userCity = String(me?.city ?? '').toLowerCase()
      const userCountry = String(me?.country ?? '').toLowerCase()
      const userLevel = String(me?.experience_level ?? '')
      const activeWs = me?.active_workspace_id ?? LOCAL_WORKSPACE_ID

      const teamMemberIds = new Set(
        (tables.workspace_members ?? [])
          .filter((wm) => wm.workspace_id === activeWs && wm.user_id !== uid)
          .map((wm) => wm.user_id),
      )
      const teamSkills = (tables.profiles ?? [])
        .filter((p) => teamMemberIds.has(p.id))
        .flatMap((p) => (Array.isArray(p.skills) ? (p.skills as string[]) : []))

      const dismissedIds = new Set(
        (tables.user_hackathon_actions ?? [])
          .filter((a) => a.user_id === uid && a.action === 'dismissed')
          .map((a) => a.hackathon_id),
      )

      const today = day(0)
      const candidates = (tables.hackathons ?? []).filter((h) => {
        if (dismissedIds.has(h.id)) return false
        const endDate = String(h.end_date ?? '')
        if (endDate < today) return false
        const mode = String(h.mode ?? 'online')
        if (mode === 'online' || mode === 'hybrid') return true
        const hCity = String(h.city ?? '').toLowerCase()
        const hCountry = String(h.country ?? '').toLowerCase()
        if (!userCity && !userCountry) return true
        return (userCity && hCity === userCity) || (userCountry && hCountry === userCountry)
      })

      const matchTag = (tags: string[], skills: string[]) =>
        tags.filter((t) =>
          skills.some((s) => {
            const lt = t.toLowerCase()
            const ls = s.toLowerCase()
            return lt === ls || lt.includes(ls) || ls.includes(lt)
          }),
        )

      const scored = candidates.map((h) => {
        const tags = Array.isArray(h.tags) ? (h.tags as string[]) : []
        const matchedUser = matchTag(tags, userSkills)
        const matchedTeam = matchTag(tags, teamSkills)
        const cityMatch = Boolean(userCity && String(h.city ?? '').toLowerCase() === userCity)
        const countryMatch = Boolean(
          userCountry && String(h.country ?? '').toLowerCase() === userCountry,
        )
        const remote = h.mode === 'online' || h.mode === 'hybrid'
        const score = Math.min(
          99,
          45 +
            matchedUser.length * 22 +
            matchedTeam.length * 10 +
            (cityMatch ? 25 : countryMatch ? 12 : remote ? 8 : 0) +
            (userLevel === 'beginner' && h.is_beginner_friendly ? 10 : 0),
        )
        const reason = matchedUser[0]
          ? `Matches ${matchedUser[0]}`
          : matchedTeam[0]
            ? `Team fits ${matchedTeam[0]}`
            : cityMatch
              ? `In ${String(h.city)}`
              : userLevel === 'beginner' && h.is_beginner_friendly
                ? 'Beginner friendly'
                : 'Online · Upcoming'

        return {
          ...h,
          end_date: String(h.end_date ?? ''),
          match_score: score,
          match_reason: reason,
        }
      })

      scored.sort((a, b) => {
        if (b.match_score !== a.match_score) return b.match_score - a.match_score
        return a.end_date.localeCompare(b.end_date)
      })

      return scored.slice(0, 4)
    }
    case 'save_radar_push_subscription': {
      tables.push_subscriptions ??= []
      const sub = (args.p_subscription as Row | undefined) ?? {}
      const endpoint = String(sub.endpoint ?? `https://local.sw/${LOCAL_USER_ID}`)
      tables.push_subscriptions = tables.push_subscriptions.filter((s) => s.endpoint !== endpoint)
      tables.push_subscriptions.push({
        id: id(),
        user_id: LOCAL_USER_ID,
        endpoint,
        p256dh: String((sub.keys as Row | undefined)?.p256dh ?? 'local-web-push'),
        auth: String((sub.keys as Row | undefined)?.auth ?? 'local-auth'),
        subscription: sub,
        platform: String(args.p_platform ?? 'web'),
        user_agent: typeof navigator !== 'undefined' ? navigator.userAgent : 'web',
        created_at: stamp(),
        last_success_at: null,
        failure_count: 0,
      })
      return null
    }
    case 'mark_all_notifications_read':
      for (const notification of tables.notifications ?? [])
        if (notification.user_id === LOCAL_USER_ID && !notification.read_at)
          notification.read_at = stamp()
      return null
    case 'mark_chat_read': {
      const state = (tables.chat_read_state ?? []).find((row) => row.user_id === LOCAL_USER_ID)
      if (state) state.last_read_at = stamp()
      else {
        tables.chat_read_state ??= []
        tables.chat_read_state.push({
          workspace_id: LOCAL_WORKSPACE_ID,
          user_id: LOCAL_USER_ID,
          last_read_at: stamp(),
          last_read_message_id: args.p_message ?? null,
        })
      }
      return null
    }
    case 'confirm_upload': {
      const file = (tables.files ?? []).find((row) => row.id === args.p_file)
      if (file) file.upload_state = 'stored'
      return null
    }
    case 'create_checklist_from_template': {
      const template = (tables.templates ?? []).find((t) => t.id === args.p_template)
      if (!template) return null
      const checklistId = id()
      tables.checklists ??= []
      tables.checklists.push({
        id: checklistId,
        workspace_id: LOCAL_WORKSPACE_ID,
        project_id: args.p_project,
        title: template.title,
        template_id: template.id,
        guest_visible: true,
        created_at: stamp(),
        deleted_at: null,
      })
      tables.checklist_items ??= []
      const items = Array.isArray(template.items) ? (template.items as string[]) : []
      items.forEach((label, index) =>
        tables.checklist_items!.push({
          id: id(),
          workspace_id: LOCAL_WORKSPACE_ID,
          checklist_id: checklistId,
          label,
          is_done: false,
          position: (index + 1) * 1024,
          guest_visible: true,
          created_at: stamp(),
        }),
      )
      return checklistId
    }
    case 'save_checklist_as_template':
      return null
    case 'create_calendar_feed_token':
      return id().replace(/-/g, '')
    case 'revoke_calendar_feed_token':
      tables.calendar_feed_tokens = []
      return null
    case 'send_test_notification':
      return { ok: true }
    case 'save_push_subscription':
      return null
    case 'project_directory':
      return (tables.workspace_members ?? [])
        .filter((m) => m.workspace_id === LOCAL_WORKSPACE_ID)
        .map((m) => {
          const profile = (tables.profiles ?? []).find((p) => p.id === m.user_id)
          return {
            user_id: m.user_id,
            display_name:
              typeof profile?.display_name === 'string' ? profile.display_name : 'Member',
            kind: 'member',
            role: null,
          }
        })
    default:
      return null
  }
}

function makeCalendarFeed(tables: Tables): Row[] {
  const out: Row[] = []
  for (const event of tables.calendar_events ?? []) {
    if (event.deleted_at) continue
    out.push({
      source_type: 'event',
      source_id: event.id,
      parent_id: event.project_id ?? event.opportunity_id ?? null,
      title: event.title,
      kind: event.kind,
      all_day: event.all_day,
      start_date: event.start_date,
      end_date: event.end_date,
      starts_at: event.starts_at,
      ends_at: event.ends_at,
      timezone: event.timezone,
      visibility: event.visibility,
      owner_id: event.owner_id,
      workspace_id: event.workspace_id,
      rrule: event.rrule,
      exdates: event.exdates ?? [],
    })
  }
  for (const date of tables.opportunity_dates ?? []) {
    const opportunity = (tables.opportunities ?? []).find((o) => o.id === date.opportunity_id)
    if (!opportunity || opportunity.deleted_at) continue
    out.push({
      source_type: 'opportunity_date',
      source_id: date.id,
      parent_id: opportunity.id,
      title: String(opportunity.title) + ' · ' + String(date.kind).replaceAll('_', ' '),
      kind: date.kind,
      all_day: date.all_day,
      start_date: date.on_date,
      end_date: date.on_date,
      starts_at: date.at_time,
      ends_at: null,
      timezone: date.source_timezone,
      visibility: opportunity.visibility,
      owner_id: opportunity.owner_id,
      workspace_id: opportunity.workspace_id,
      rrule: null,
      exdates: [],
    })
  }
  for (const task of tables.tasks ?? []) {
    if (!task.due_date || task.deleted_at) continue
    out.push({
      source_type: 'task',
      source_id: task.id,
      parent_id: task.project_id,
      title: task.title,
      kind: 'task',
      all_day: true,
      start_date: task.due_date,
      end_date: task.due_date,
      starts_at: null,
      ends_at: null,
      timezone: null,
      visibility: task.visibility,
      owner_id: task.owner_id,
      workspace_id: task.workspace_id,
      rrule: null,
      exdates: [],
    })
  }
  return out
}

async function restRequest(request: Request, url: URL): Promise<Response> {
  const tables = readTables()
  const resource = decodeURIComponent(url.pathname.slice('/rest/v1/'.length))
  const isRpc = resource.startsWith('rpc/')
  if (isRpc) {
    const args =
      request.method === 'GET'
        ? Object.fromEntries(url.searchParams.entries())
        : await request.json().catch(() => ({}))
    const result = rpc(resource.slice(4), args as Row, tables)
    writeTables(tables)
    return json(result)
  }
  const table = resource
  if (!tables[table] && table !== 'calendar_feed') tables[table] = []
  const source = table === 'calendar_feed' ? makeCalendarFeed(tables) : (tables[table] ?? [])
  const filtered = filterRows(source, url, request.headers)
  const count = filtered.length
  let resultRows = filtered
  if (request.method === 'POST') {
    const bodyText = await request.text()
    const input = bodyText ? (JSON.parse(bodyText) as Row | Row[]) : {}
    const inserts = Array.isArray(input) ? input : [input]
    const destination = tables[table] ?? (tables[table] = [])
    const conflictField = url.searchParams.get('on_conflict')?.split(',')[0]
    const wsHeader = request.headers.get('x-workspace-id')
    resultRows = inserts.map((item) => {
      const row = defaults(table, item as Row)
      if (wsHeader && 'workspace_id' in row && !(item as Row).workspace_id) {
        row.workspace_id = wsHeader
      }
      const existing = conflictField
        ? destination.find((current) => current[conflictField] === row[conflictField])
        : undefined
      if (existing && request.headers.get('prefer')?.includes('resolution=merge-duplicates'))
        Object.assign(existing, row)
      else destination.push(row)
      return existing ?? row
    })
  } else if (request.method === 'PATCH') {
    const patchText = await request.text()
    const patch = patchText ? (JSON.parse(patchText) as Row) : {}
    resultRows = filtered.map((row) =>
      Object.assign(row, patch, { updated_at: row.updated_at ? stamp() : row.updated_at }),
    )
  } else if (request.method === 'DELETE') {
    const destination = tables[table] ?? []
    for (const row of filtered) {
      const at = destination.indexOf(row)
      if (at >= 0) destination.splice(at, 1)
    }
    resultRows = []
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') writeTables(tables)
  const prefer = request.headers.get('prefer') ?? ''
  const wantsCount = prefer.includes('count=exact')
  const headers = wantsCount
    ? { 'content-range': '0-' + Math.max(0, count - 1) + '/' + count }
    : undefined
  if (request.method === 'HEAD' || prefer.includes('return=minimal'))
    return new Response(null, { status: 204, headers })
  const select = url.searchParams.get('select') ?? '*'
  const joined = joinData(table, resultRows, select, tables)
  const accept = request.headers.get('accept') ?? ''
  if (accept.includes('application/vnd.pgrst.object+json')) {
    if (joined.length === 0) {
      return json(
        {
          code: 'PGRST116',
          details: 'The result contains 0 rows',
          hint: null,
          message: 'JSON object requested, multiple (or no) rows returned',
        },
        406,
      )
    }
    return json(joined[0], 200, headers)
  }
  return json(joined, 200, headers)
}

function json(payload: unknown, status = 200, headers?: Record<string, string>): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', ...headers },
  })
}

const objects = new Map<string, Blob>()

async function storageRequest(request: Request, url: URL): Promise<Response> {
  const parts = url.pathname.split('/').slice(4)
  const action = parts.shift()
  const bucket = parts.shift()
  const path = parts.join('/')
  if (action === 'object' && bucket && request.method === 'POST') {
    const body = await request.blob()
    objects.set(bucket + '/' + path, body)
    return json({ Key: bucket + '/' + path })
  }
  if (action === 'object' && bucket && path.startsWith('sign/')) {
    const objectPath = path.slice(5)
    const blob = objects.get(bucket + '/' + objectPath)
    const signedURL = blob ? URL.createObjectURL(blob) : ''
    return json({ signedURL })
  }
  if (action === 'object' && bucket && path.startsWith('download/')) {
    const blob = objects.get(bucket + '/' + path.slice(9))
    return blob
      ? new Response(blob)
      : json({ message: 'File is not available in this browser session.' }, 404)
  }
  return json({ message: 'Local file storage is ready for this session.' })
}

function mockExtract(url: string, text: string | undefined, tables: Tables): string {
  const runId = id()
  const title = text
    ? text.split('\n')[0]?.trim() || 'Extracted Opportunity'
    : url.replace(/^https?:\/\//, '').split('/')[0] || 'Extracted Opportunity'
  tables.extraction_runs ??= []
  tables.extraction_fields ??= []

  tables.extraction_runs.push({
    id: runId,
    workspace_id: LOCAL_WORKSPACE_ID,
    requested_by: LOCAL_USER_ID,
    source_url: url,
    final_url: url,
    http_status: 200,
    content_type: 'text/html',
    content_hash: null,
    status: 'succeeded',
    thin: false,
    extractor_version: '1.0-local',
    error_code: null,
    is_recheck: false,
    opportunity_id: null,
    started_at: stamp(),
    finished_at: stamp(),
    expires_at: new Date(Date.now() + 7 * 86_400_000).toISOString(),
  })

  const addField = (
    field_key: string,
    value: unknown,
    status = 'confirmed',
    evidence = 'Found on page',
  ) => {
    tables.extraction_fields!.push({
      id: id(),
      run_id: runId,
      field_key,
      candidate_no: 1,
      status,
      value,
      evidence,
      rule_id: 'local_rule',
      reason: null,
    })
  }

  addField('title', title)
  addField('organizer', 'Hackathon Organizer')
  addField('official_url', url)
  addField('mode', 'online')
  addField('type', 'hackathon')
  addField('description', text ? text.slice(0, 300) : `Extracted details for ${url}`)
  addField('registration_deadline', day(14))
  addField('submission_deadline', day(21))
  addField('team_min', 1)
  addField('team_max', 4)
  addField('prizes', '$10,000 in prizes')

  writeTables(tables)
  return runId
}

export async function localBackendFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  const request = input instanceof Request ? new Request(input, init) : new Request(input, init)
  const url = new URL(request.url)
  if (url.origin !== LOCAL_BACKEND_URL)
    return json({ message: 'Local mode does not make network requests.' }, 503)
  if (url.pathname.startsWith('/rest/v1/')) return restRequest(request, url)
  if (url.pathname.startsWith('/storage/v1/')) return storageRequest(request, url)
  if (url.pathname.startsWith('/functions/v1/extract-opportunity')) {
    try {
      const body = (await request.json()) as { url?: string; text?: string }
      const runId = mockExtract(body.url ?? 'https://example.com', body.text, readTables())
      return json({ ok: true, runId })
    } catch {
      const runId = mockExtract('https://example.com', undefined, readTables())
      return json({ ok: true, runId })
    }
  }

  if (url.pathname.startsWith('/functions/v1/')) return json({ ok: false, code: 'LOCAL_ONLY' })
  if (url.pathname.startsWith('/auth/v1/'))
    return json({ message: 'Authentication is disabled in local mode.' }, 404)
  return json({ message: 'No local handler for this request.' }, 404)
}

export class LocalRealtimeChannel {
  on() {
    return this
  }
  subscribe(callback?: (status: string, error?: Error) => void) {
    queueMicrotask(() => callback?.('SUBSCRIBED'))
    return this
  }
  track() {
    return Promise.resolve('ok')
  }
  send() {
    return Promise.resolve('ok')
  }
  presenceState() {
    return {}
  }
  unsubscribe() {
    return Promise.resolve('ok')
  }
}

export type LocalBackendError = PostgrestError

export {
  HACKATHON_CATEGORIES,
  HACKATHON_PLATFORMS,
  clearHackathonHistoryItem,
  getHackathons,
  localHackathonProvider,
  refreshHackathons,
  toggleHackathonApplied,
  trackHackathonClick,
  type HackathonCategory,
  type HackathonCoverStyle,
  type HackathonFeedState,
  type HackathonFeeType,
  type HackathonInteraction,
  type HackathonItem,
  type HackathonMode,
  type HackathonPlatform,
  type HackathonProvider,
  type HackathonWithHistory,
} from './hackathons-store'

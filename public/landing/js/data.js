/* ============================================================================
   LUNA SPACE LANDING — DATA & CONFIG
   Classic script (no ES modules). All sample data is clearly marked below.
   ============================================================================ */
;(function (global) {
  'use strict'

  /* Auth & app entry URLs — same-origin relative paths so dev and prod work cleanly */
  var SIGNUP_URL = '/auth/sign-up'
  var LOGIN_URL = '/auth/sign-in'

  var LUNA_DATA = {
    /* Primary CTAs (hero, nav pill, final CTA, join links) go to SIGNUP_URL;
       "Sign in" nav link goes to LOGIN_URL. APP_URL is kept as an alias of SIGNUP_URL. */
    SIGNUP_URL: SIGNUP_URL,
    LOGIN_URL: LOGIN_URL,
    APP_URL: SIGNUP_URL,

    /* Video color grading toggle:
       false = warm gold duotone matching the Luna palette
       true  = keep original cool blue/teal video look */
    KEEP_BLUE: false,

    /* ------------------------------------------------------------------------
       PART A — 2-BEAT INTRO COPY
       ------------------------------------------------------------------------ */
    story: {
      beat1: {
        eyebrow: 'FOR HACKATHON TEAMS',
        lines: ['Find Your Team.', "Build What's Next."],
        body: 'Track every hackathon, see who at your college is looking for a team, and chat in small rooms. All in one place.',
        primaryCta: 'GET STARTED',
        secondaryCta: 'SEE HOW IT WORKS',
      },
      beat2: {
        eyebrow: 'ABOUT LUNA SPACE',
        lines: ['One Space.', 'Every Hackathon.'],
        body: 'Deadlines, open teammate slots, and focused team chat — built for students who want to ship, not hunt across ten group chats.',
      },
    },

    /* ------------------------------------------------------------------------
       PART B — SECTION 1: HOW IT WORKS (3 interactive cards over bg-hud)
       ------------------------------------------------------------------------ */
    howItWorks: [
      {
        step: '01',
        title: 'Pick your college',
        body: 'Join your campus space to see active hackathons, open teammate requests, and builders around you.',
      },
      {
        step: '02',
        title: 'Find or form a team',
        body: 'Claim an open slot — frontend, ML, design, or pitch — or post what roles your squad still needs.',
      },
      {
        step: '03',
        title: 'Chat and ship',
        body: 'Coordinate inside a quiet hackathon room capped at 50 builders, track deadlines, and submit on time.',
      },
    ],

    /* ------------------------------------------------------------------------
       PART B — SECTION 2: FEATURES (6 glass cards; status badges driven here)
       Default: Hackathon feed & Rooms up to 50 = "Live", rest = "Soon"
       ------------------------------------------------------------------------ */
    features: [
      {
        id: 'hackathon-feed',
        title: 'Hackathon feed',
        description:
          'Upcoming college, national, and online hackathons in one clean timeline with tracks and deadlines.',
        status: 'Live',
        icon: 'compass',
      },
      {
        id: 'rooms-50',
        title: 'Rooms up to 50',
        description:
          'Small, focused chat rooms per hackathon so teammate calls never get buried in noisy channels.',
        status: 'Live',
        icon: 'chat',
      },
      {
        id: 'college-hub',
        title: 'College hub',
        description:
          'A dedicated directory for your campus showing who is free this weekend and what they build.',
        status: 'Soon',
        icon: 'campus',
      },
      {
        id: 'team-slots',
        title: 'Team slots',
        description:
          'Post exact open roles like "need a designer" or "need a backend dev" and fill your squad fast.',
        status: 'Soon',
        icon: 'slots',
      },
      {
        id: 'deadline-reminders',
        title: 'Deadline reminders',
        description:
          'Automatic nudges before registration cutoffs, PPT rounds, and final GitHub submission windows.',
        status: 'Soon',
        icon: 'bell',
      },
      {
        id: 'link-vault',
        title: 'Link vault & submission checklist',
        description:
          'Keep repo, Figma, deck, and demo video links together with a shared checklist before submission.',
        status: 'Soon',
        icon: 'checklist',
      },
    ],

    /* ------------------------------------------------------------------------
       SAMPLE DATA — CLEARLY MARKED MOCK DATA FOR COMMUNITY HUB PREVIEW
       Used to render the 4-card feed and cycle illustrative campus teams every
       ~7s. Replace with live app data when merging into Luna Space Main.
       ------------------------------------------------------------------------ */
    sampleCommunity: {
      college: 'SRM AP',
      roomName: '#smart-india-hack-26',
      roomCap: '24 / 50 in room',
      teams: [
        {
          id: 'orbital-forge',
          name: 'Orbital Forge',
          hackathon: 'Smart India Hackathon',
          lookingFor: 'Team looking for a designer',
          spots: '2/4',
          members: ['A', 'K'],
          totalSlots: 4,
          tags: ['UI/UX', 'Figma', 'React'],
          lead: 'Aarav',
          updated: '12m ago',
        },
        {
          id: 'nightshift-ml',
          name: 'Nightshift ML',
          hackathon: 'ETHIndia Builder Track',
          lookingFor: 'Need a smart-contract dev',
          spots: '3/4',
          members: ['M', 'S', 'V'],
          totalSlots: 4,
          tags: ['Web3', 'Solidity', 'TypeScript'],
          lead: 'Meera',
          updated: '38m ago',
        },
        {
          id: 'signal-craft',
          name: 'Signal Craft',
          hackathon: 'HackMIT Global',
          lookingFor: 'Looking for ML & pitch lead',
          spots: '2/4',
          members: ['R', 'N'],
          totalSlots: 4,
          tags: ['ML', 'Python', 'PyTorch'],
          lead: 'Rohan',
          updated: '1h ago',
        },
        {
          id: 'zero-latency',
          name: 'ZeroLatency',
          hackathon: 'Campus Game Jam',
          lookingFor: 'Open slot for Web3 / Unity dev',
          spots: '3/4',
          members: ['D', 'T', 'J'],
          totalSlots: 4,
          tags: ['Unity', 'GLSL', 'Web3'],
          lead: 'Diya',
          updated: '2h ago',
        },
        {
          id: 'pulse-labs',
          name: 'Pulse Labs',
          hackathon: 'Unstop GenAI Sprint',
          lookingFor: 'Need an ML engineer for RAG evals',
          spots: '2/4',
          members: ['I', 'P'],
          totalSlots: 4,
          tags: ['ML', 'Agents', 'FastAPI'],
          lead: 'Ishaan',
          updated: 'just now',
        },
        {
          id: 'atelier-grid',
          name: 'Atelier Grid',
          hackathon: 'Devfolio Designathon',
          lookingFor: 'Looking for motion & product designer',
          spots: '1/4',
          members: ['T'],
          totalSlots: 4,
          tags: ['Design', 'Figma', 'Motion'],
          lead: 'Tara',
          updated: 'just now',
        },
        {
          id: 'cipher-mesh',
          name: 'Cipher Mesh',
          hackathon: 'Polygon Campus Build',
          lookingFor: 'Need zk / Web3 frontend builder',
          spots: '3/4',
          members: ['K', 'A', 'R'],
          totalSlots: 4,
          tags: ['Web3', 'Viem', 'Next.js'],
          lead: 'Kabir',
          updated: 'just now',
        },
      ],
      sampleMessages: [
        {
          author: 'Aarav',
          role: 'Frontend',
          text: 'Anyone free for SIH problem statement #142? We need a UI/UX designer.',
          time: '9:14 PM',
        },
        {
          author: 'Kavya',
          role: 'Design',
          text: 'I can join! Already sketched wireframes for a similar flow last month.',
          time: '9:16 PM',
        },
        {
          author: 'Rohan',
          role: 'ML',
          text: 'Pinned the submission checklist and repo link in the vault.',
          time: '9:19 PM',
        },
      ],
    },
  }

  global.LUNA_DATA = LUNA_DATA
})(window)

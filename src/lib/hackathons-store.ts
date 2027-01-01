import { todayIn } from './dates'

export type HackathonPlatform = 'Unstop' | 'Devfolio' | 'Devpost' | 'HackerEarth'
export type HackathonMode = 'online' | 'offline' | 'hybrid'
export type HackathonFeeType = 'free' | 'paid'
export type HackathonCategory =
  | 'AI & ML'
  | 'Full Stack'
  | 'UI / UX'
  | 'Game Dev'
  | 'Web3'
  | 'App Dev'
  | 'Cybersecurity'
  | 'Hardware'
  | 'FinTech'
  | 'Open Track'

export type HackathonCoverStyle = 'aurora' | 'cosmos' | 'sunset' | 'emerald' | 'indigo' | 'crimson'

export interface HackathonItem {
  id: string
  title: string
  organizer: string
  platform: HackathonPlatform
  mode: HackathonMode
  feeType: HackathonFeeType
  feeAmount?: string
  isUniversityLevel: boolean
  university?: string
  city: string
  category: HackathonCategory
  /** ISO YYYY-MM-DD calendar date; never pass through `new Date()`. */
  deadlineDate: string
  externalUrl: string
  coverStyle: HackathonCoverStyle
  coverMonogram: string
  prizePool?: string
  isLive: boolean
  /** ISO instant string for Newest sort. */
  publishedAt: string
}

export interface HackathonInteraction {
  hackathonId: string
  clickedAt?: string
  applied: boolean
  appliedAt?: string
}

export interface HackathonWithHistory extends HackathonItem {
  clickedAt?: string
  applied: boolean
  appliedAt?: string
}

export interface HackathonFeedState {
  items: HackathonWithHistory[]
  lastSyncedAt: string
}

export interface HackathonProvider {
  getHackathons: () => Promise<HackathonFeedState>
  refreshHackathons: () => Promise<HackathonFeedState>
  trackHackathonClick: (id: string) => Promise<HackathonFeedState>
  toggleHackathonApplied: (id: string) => Promise<HackathonFeedState>
  clearHackathonHistoryItem: (id: string) => Promise<HackathonFeedState>
}

export const HACKATHON_PLATFORMS: readonly HackathonPlatform[] = [
  'Unstop',
  'Devfolio',
  'Devpost',
  'HackerEarth',
]

export const HACKATHON_CATEGORIES: readonly HackathonCategory[] = [
  'AI & ML',
  'Full Stack',
  'UI / UX',
  'Game Dev',
  'Web3',
  'App Dev',
  'Cybersecurity',
  'Hardware',
  'FinTech',
  'Open Track',
]

const FEED_STORAGE_KEY = 'luna.local.hackathons.feed.v1'
const HISTORY_STORAGE_KEY = 'luna.local.hackathons.history.v1'

function addDaysToDateOnly(dateOnly: string, days: number): string {
  const parts = dateOnly.split('-').map(Number)
  const y = parts[0] ?? 2026
  const m = parts[1] ?? 1
  const d = parts[2] ?? 1
  const utc = Date.UTC(y, m - 1, d + days)
  const dt = new Date(utc)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`
}

function isoHoursAgo(hours: number): string {
  return new Date(Date.now() - hours * 3_600_000).toISOString()
}

interface SeedSpec {
  id: string
  title: string
  organizer: string
  platform: HackathonPlatform
  mode: HackathonMode
  feeType: HackathonFeeType
  feeAmount?: string
  isUniversityLevel: boolean
  university?: string
  city: string
  category: HackathonCategory
  daysFromToday: number
  externalUrl: string
  coverStyle: HackathonCoverStyle
  coverMonogram: string
  prizePool?: string
  isLive: boolean
  hoursAgo: number
}

const SEED_SPECS: readonly SeedSpec[] = [
  {
    id: 'hk-iitb-techfest',
    title: "Techfest AI & Robotics Hack '26",
    organizer: 'IIT Bombay',
    platform: 'Unstop',
    mode: 'hybrid',
    feeType: 'free',
    isUniversityLevel: true,
    university: 'IIT Bombay',
    city: 'Mumbai',
    category: 'AI & ML',
    daysFromToday: 0,
    externalUrl: 'https://unstop.com/hackathons',
    coverStyle: 'aurora',
    coverMonogram: 'TF',
    prizePool: '₹5,00,000',
    isLive: true,
    hoursAgo: 2,
  },
  {
    id: 'hk-ethindia-blr',
    title: 'ETHIndia Onchain Builders Sprint',
    organizer: 'Devfolio & ETHIndia',
    platform: 'Devfolio',
    mode: 'offline',
    feeType: 'free',
    isUniversityLevel: false,
    city: 'Bengaluru',
    category: 'Web3',
    daysFromToday: 0,
    externalUrl: 'https://devfolio.co/hackathons',
    coverStyle: 'cosmos',
    coverMonogram: 'ETH',
    prizePool: '$50,000',
    isLive: true,
    hoursAgo: 4,
  },
  {
    id: 'hk-iitd-tryst',
    title: 'Tryst GenAI Systems Challenge',
    organizer: 'IIT Delhi',
    platform: 'Devfolio',
    mode: 'hybrid',
    feeType: 'free',
    isUniversityLevel: true,
    university: 'IIT Delhi',
    city: 'New Delhi',
    category: 'AI & ML',
    daysFromToday: 0,
    externalUrl: 'https://devfolio.co/hackathons',
    coverStyle: 'indigo',
    coverMonogram: 'TD',
    prizePool: '₹3,00,000',
    isLive: true,
    hoursAgo: 6,
  },
  {
    id: 'hk-iima-fintech',
    title: 'Red Brick FinTech & Quant Case Hack',
    organizer: 'IIM Ahmedabad',
    platform: 'Unstop',
    mode: 'online',
    feeType: 'free',
    isUniversityLevel: true,
    university: 'IIM Ahmedabad',
    city: 'Ahmedabad',
    category: 'FinTech',
    daysFromToday: 0,
    externalUrl: 'https://unstop.com/hackathons',
    coverStyle: 'emerald',
    coverMonogram: 'IIMA',
    prizePool: '₹2,50,000',
    isLive: true,
    hoursAgo: 8,
  },
  {
    id: 'hk-flipkart-grid',
    title: 'Flipkart GRiD 7.0 Software Track',
    organizer: 'Flipkart Engineering',
    platform: 'Unstop',
    mode: 'online',
    feeType: 'free',
    isUniversityLevel: true,
    university: 'Pan-India Universities',
    city: 'Bengaluru',
    category: 'Full Stack',
    daysFromToday: 1,
    externalUrl: 'https://unstop.com/hackathons',
    coverStyle: 'sunset',
    coverMonogram: 'FG',
    prizePool: '₹6,00,000',
    isLive: true,
    hoursAgo: 10,
  },
  {
    id: 'hk-srmap-hack',
    title: 'SRM AP Amaravati Buildathon',
    organizer: 'SRM University AP',
    platform: 'Devfolio',
    mode: 'offline',
    feeType: 'paid',
    feeAmount: '₹250',
    isUniversityLevel: true,
    university: 'SRM AP',
    city: 'Amaravati',
    category: 'Full Stack',
    daysFromToday: 1,
    externalUrl: 'https://devfolio.co/hackathons',
    coverStyle: 'aurora',
    coverMonogram: 'SRM',
    prizePool: '₹1,75,000',
    isLive: true,
    hoursAgo: 12,
  },
  {
    id: 'hk-pict-techfiesta',
    title: "TechFiesta '26 National Hack",
    organizer: 'PICT Pune',
    platform: 'Unstop',
    mode: 'offline',
    feeType: 'free',
    isUniversityLevel: true,
    university: 'PICT Pune',
    city: 'Pune',
    category: 'Open Track',
    daysFromToday: 2,
    externalUrl: 'https://unstop.com/hackathons',
    coverStyle: 'indigo',
    coverMonogram: 'TF',
    prizePool: '₹1,50,000',
    isLive: true,
    hoursAgo: 14,
  },
  {
    id: 'hk-gcp-genai',
    title: 'Google Cloud Agentic AI India Hack',
    organizer: 'Google Cloud India',
    platform: 'Devpost',
    mode: 'online',
    feeType: 'free',
    isUniversityLevel: false,
    city: 'Bengaluru',
    category: 'AI & ML',
    daysFromToday: 2,
    externalUrl: 'https://devpost.com/hackathons',
    coverStyle: 'cosmos',
    coverMonogram: 'GC',
    prizePool: '$25,000',
    isLive: true,
    hoursAgo: 16,
  },
  {
    id: 'hk-iitm-shaastra',
    title: 'Shaastra Embedded & Edge IoT Hack',
    organizer: 'IIT Madras',
    platform: 'Unstop',
    mode: 'offline',
    feeType: 'paid',
    feeAmount: '₹300',
    isUniversityLevel: true,
    university: 'IIT Madras',
    city: 'Chennai',
    category: 'Hardware',
    daysFromToday: 3,
    externalUrl: 'https://unstop.com/hackathons',
    coverStyle: 'crimson',
    coverMonogram: 'SH',
    prizePool: '₹2,20,000',
    isLive: true,
    hoursAgo: 18,
  },
  {
    id: 'hk-nitt-pragyan',
    title: 'Pragyan CyberDefense CTF & Hack',
    organizer: 'NIT Trichy',
    platform: 'HackerEarth',
    mode: 'hybrid',
    feeType: 'free',
    isUniversityLevel: true,
    university: 'NIT Trichy',
    city: 'Tiruchirappalli',
    category: 'Cybersecurity',
    daysFromToday: 3,
    externalUrl: 'https://www.hackerearth.com/challenges/hackathon/',
    coverStyle: 'crimson',
    coverMonogram: 'PR',
    prizePool: '₹1,80,000',
    isLive: true,
    hoursAgo: 20,
  },
  {
    id: 'hk-vit-yantra',
    title: 'Yantra Central Hack — Design & Product',
    organizer: 'VIT Vellore',
    platform: 'Devfolio',
    mode: 'offline',
    feeType: 'paid',
    feeAmount: '₹200',
    isUniversityLevel: true,
    university: 'VIT Vellore',
    city: 'Vellore',
    category: 'UI / UX',
    daysFromToday: 4,
    externalUrl: 'https://devfolio.co/hackathons',
    coverStyle: 'sunset',
    coverMonogram: 'YN',
    prizePool: '₹2,00,000',
    isLive: true,
    hoursAgo: 22,
  },
  {
    id: 'hk-razorpay-ftx',
    title: 'Razorpay FTX Payments Infrastructure Hack',
    organizer: 'Razorpay',
    platform: 'HackerEarth',
    mode: 'online',
    feeType: 'free',
    isUniversityLevel: false,
    city: 'Bengaluru',
    category: 'FinTech',
    daysFromToday: 4,
    externalUrl: 'https://www.hackerearth.com/challenges/hackathon/',
    coverStyle: 'indigo',
    coverMonogram: 'RX',
    prizePool: '₹4,00,000',
    isLive: true,
    hoursAgo: 24,
  },
  {
    id: 'hk-iiith-felicity',
    title: 'Felicity GameJam & Shader Sprint',
    organizer: 'IIIT Hyderabad',
    platform: 'Devpost',
    mode: 'hybrid',
    feeType: 'free',
    isUniversityLevel: true,
    university: 'IIIT Hyderabad',
    city: 'Hyderabad',
    category: 'Game Dev',
    daysFromToday: 5,
    externalUrl: 'https://devpost.com/hackathons',
    coverStyle: 'cosmos',
    coverMonogram: 'FG',
    prizePool: '₹1,40,000',
    isLive: true,
    hoursAgo: 28,
  },
  {
    id: 'hk-bits-apogee',
    title: 'APOGEE Mobile First Appathon',
    organizer: 'BITS Pilani',
    platform: 'Devfolio',
    mode: 'offline',
    feeType: 'paid',
    feeAmount: '₹350',
    isUniversityLevel: true,
    university: 'BITS Pilani',
    city: 'Pilani',
    category: 'App Dev',
    daysFromToday: 5,
    externalUrl: 'https://devfolio.co/hackathons',
    coverStyle: 'emerald',
    coverMonogram: 'AP',
    prizePool: '₹2,10,000',
    isLive: true,
    hoursAgo: 32,
  },
  {
    id: 'hk-iimb-vista',
    title: 'Vista Digital Product & UX Challenge',
    organizer: 'IIM Bangalore',
    platform: 'Unstop',
    mode: 'online',
    feeType: 'free',
    isUniversityLevel: true,
    university: 'IIM Bangalore',
    city: 'Bengaluru',
    category: 'UI / UX',
    daysFromToday: 6,
    externalUrl: 'https://unstop.com/hackathons',
    coverStyle: 'aurora',
    coverMonogram: 'VS',
    prizePool: '₹1,75,000',
    isLive: true,
    hoursAgo: 36,
  },
  {
    id: 'hk-nvidia-deeptech',
    title: 'NVIDIA Jetson & Vision AI Sprint',
    organizer: 'NVIDIA India',
    platform: 'HackerEarth',
    mode: 'online',
    feeType: 'free',
    isUniversityLevel: false,
    city: 'Pune',
    category: 'AI & ML',
    daysFromToday: 6,
    externalUrl: 'https://www.hackerearth.com/challenges/hackathon/',
    coverStyle: 'emerald',
    coverMonogram: 'NV',
    prizePool: '₹5,50,000',
    isLive: true,
    hoursAgo: 40,
  },
  {
    id: 'hk-iitk-techkriti',
    title: 'Techkriti Autonomous Drone & Hardware Hack',
    organizer: 'IIT Kanpur',
    platform: 'Unstop',
    mode: 'offline',
    feeType: 'paid',
    feeAmount: '₹400',
    isUniversityLevel: true,
    university: 'IIT Kanpur',
    city: 'Kanpur',
    category: 'Hardware',
    daysFromToday: 7,
    externalUrl: 'https://unstop.com/hackathons',
    coverStyle: 'crimson',
    coverMonogram: 'TK',
    prizePool: '₹3,25,000',
    isLive: true,
    hoursAgo: 44,
  },
  {
    id: 'hk-polygon-zk',
    title: 'Polygon Zero-Knowledge DeFi Hack',
    organizer: 'Polygon Labs',
    platform: 'Devfolio',
    mode: 'online',
    feeType: 'free',
    isUniversityLevel: false,
    city: 'Bengaluru',
    category: 'Web3',
    daysFromToday: 8,
    externalUrl: 'https://devfolio.co/hackathons',
    coverStyle: 'indigo',
    coverMonogram: 'PG',
    prizePool: '$30,000',
    isLive: true,
    hoursAgo: 48,
  },
  {
    id: 'hk-nitk-incident',
    title: 'Incident Coastal Tech & Full Stack Hack',
    organizer: 'NIT Surathkal',
    platform: 'Devfolio',
    mode: 'offline',
    feeType: 'free',
    isUniversityLevel: true,
    university: 'NIT Surathkal',
    city: 'Mangaluru',
    category: 'Full Stack',
    daysFromToday: 9,
    externalUrl: 'https://devfolio.co/hackathons',
    coverStyle: 'aurora',
    coverMonogram: 'IN',
    prizePool: '₹1,60,000',
    isLive: true,
    hoursAgo: 52,
  },
  {
    id: 'hk-postman-api',
    title: 'Postman API-First India Buildathon',
    organizer: 'Postman',
    platform: 'Devpost',
    mode: 'online',
    feeType: 'free',
    isUniversityLevel: false,
    city: 'Bengaluru',
    category: 'Full Stack',
    daysFromToday: 10,
    externalUrl: 'https://devpost.com/hackathons',
    coverStyle: 'sunset',
    coverMonogram: 'PM',
    prizePool: '$15,000',
    isLive: true,
    hoursAgo: 56,
  },
  {
    id: 'hk-iitkgp-kshitij',
    title: 'Kshitij Open Innovation Hack',
    organizer: 'IIT Kharagpur',
    platform: 'Unstop',
    mode: 'hybrid',
    feeType: 'free',
    isUniversityLevel: true,
    university: 'IIT Kharagpur',
    city: 'Kharagpur',
    category: 'Open Track',
    daysFromToday: 11,
    externalUrl: 'https://unstop.com/hackathons',
    coverStyle: 'cosmos',
    coverMonogram: 'KTJ',
    prizePool: '₹4,50,000',
    isLive: true,
    hoursAgo: 60,
  },
  {
    id: 'hk-iiitd-esya',
    title: 'Esya SecureNet AppSec Hackathon',
    organizer: 'IIIT Delhi',
    platform: 'HackerEarth',
    mode: 'hybrid',
    feeType: 'free',
    isUniversityLevel: true,
    university: 'IIIT Delhi',
    city: 'New Delhi',
    category: 'Cybersecurity',
    daysFromToday: 12,
    externalUrl: 'https://www.hackerearth.com/challenges/hackathon/',
    coverStyle: 'crimson',
    coverMonogram: 'ES',
    prizePool: '₹1,25,000',
    isLive: true,
    hoursAgo: 64,
  },
  {
    id: 'hk-iimr-problems',
    title: 'Rich People Problems | FinTech & Case',
    organizer: 'IIM Rohtak',
    platform: 'Unstop',
    mode: 'online',
    feeType: 'free',
    isUniversityLevel: true,
    university: 'IIM Rohtak',
    city: 'Rohtak',
    category: 'FinTech',
    daysFromToday: 13,
    externalUrl: 'https://unstop.com/hackathons',
    coverStyle: 'emerald',
    coverMonogram: 'IIMR',
    prizePool: '₹1,00,000',
    isLive: true,
    hoursAgo: 68,
  },
  {
    id: 'hk-klymb-ai',
    title: 'Klymb AI Hackathon 2026: Two Ways to Build',
    organizer: 'Klymb AI',
    platform: 'Unstop',
    mode: 'online',
    feeType: 'free',
    isUniversityLevel: false,
    city: 'Hyderabad',
    category: 'AI & ML',
    daysFromToday: 14,
    externalUrl: 'https://unstop.com/hackathons',
    coverStyle: 'crimson',
    coverMonogram: 'K.',
    prizePool: '₹2,50,000',
    isLive: true,
    hoursAgo: 72,
  },
  {
    id: 'hk-iitr-cognizance',
    title: 'Cognizance Smart Mobility & IoT Hack',
    organizer: 'IIT Roorkee',
    platform: 'Devfolio',
    mode: 'offline',
    feeType: 'paid',
    feeAmount: '₹299',
    isUniversityLevel: true,
    university: 'IIT Roorkee',
    city: 'Roorkee',
    category: 'Hardware',
    daysFromToday: 15,
    externalUrl: 'https://devfolio.co/hackathons',
    coverStyle: 'aurora',
    coverMonogram: 'CG',
    prizePool: '₹2,80,000',
    isLive: true,
    hoursAgo: 76,
  },
  {
    id: 'hk-ms-imagine',
    title: 'Microsoft Imagine Cup India Regional',
    organizer: 'Microsoft India',
    platform: 'Devpost',
    mode: 'online',
    feeType: 'free',
    isUniversityLevel: true,
    university: 'Pan-India Universities',
    city: 'Hyderabad',
    category: 'AI & ML',
    daysFromToday: 16,
    externalUrl: 'https://devpost.com/hackathons',
    coverStyle: 'indigo',
    coverMonogram: 'MS',
    prizePool: '$100,000',
    isLive: true,
    hoursAgo: 80,
  },
  {
    id: 'hk-nitw-technozion',
    title: 'Technozion Flutter & Native App Sprint',
    organizer: 'NIT Warangal',
    platform: 'Unstop',
    mode: 'offline',
    feeType: 'paid',
    feeAmount: '₹199',
    isUniversityLevel: true,
    university: 'NIT Warangal',
    city: 'Warangal',
    category: 'App Dev',
    daysFromToday: 17,
    externalUrl: 'https://unstop.com/hackathons',
    coverStyle: 'sunset',
    coverMonogram: 'TZ',
    prizePool: '₹1,30,000',
    isLive: true,
    hoursAgo: 84,
  },
  {
    id: 'hk-cred-fintech',
    title: 'CRED Design & FinTech Micro-Hack',
    organizer: 'CRED',
    platform: 'HackerEarth',
    mode: 'online',
    feeType: 'free',
    isUniversityLevel: false,
    city: 'Bengaluru',
    category: 'UI / UX',
    daysFromToday: 18,
    externalUrl: 'https://www.hackerearth.com/challenges/hackathon/',
    coverStyle: 'cosmos',
    coverMonogram: 'CR',
    prizePool: '₹3,50,000',
    isLive: true,
    hoursAgo: 88,
  },
  {
    id: 'hk-dtu-invictus',
    title: 'Invictus Unity & WebGL Game Jam',
    organizer: 'DTU Delhi',
    platform: 'Devpost',
    mode: 'hybrid',
    feeType: 'free',
    isUniversityLevel: true,
    university: 'DTU Delhi',
    city: 'New Delhi',
    category: 'Game Dev',
    daysFromToday: 19,
    externalUrl: 'https://devpost.com/hackathons',
    coverStyle: 'indigo',
    coverMonogram: 'DTU',
    prizePool: '₹1,10,000',
    isLive: true,
    hoursAgo: 92,
  },
  {
    id: 'hk-iith-elan',
    title: 'Elan & ηVision LLM Tooling Hack',
    organizer: 'IIT Hyderabad',
    platform: 'Devfolio',
    mode: 'offline',
    feeType: 'free',
    isUniversityLevel: true,
    university: 'IIT Hyderabad',
    city: 'Hyderabad',
    category: 'AI & ML',
    daysFromToday: 20,
    externalUrl: 'https://devfolio.co/hackathons',
    coverStyle: 'aurora',
    coverMonogram: 'EL',
    prizePool: '₹2,40,000',
    isLive: true,
    hoursAgo: 96,
  },
  {
    id: 'hk-aws-cloud',
    title: 'AWS Serverless India Builder Challenge',
    organizer: 'Amazon Web Services',
    platform: 'Devpost',
    mode: 'online',
    feeType: 'free',
    isUniversityLevel: false,
    city: 'Mumbai',
    category: 'Full Stack',
    daysFromToday: 21,
    externalUrl: 'https://devpost.com/hackathons',
    coverStyle: 'sunset',
    coverMonogram: 'AWS',
    prizePool: '$20,000',
    isLive: true,
    hoursAgo: 100,
  },
  {
    id: 'hk-coep-mindspark',
    title: 'MindSpark CivicTech & Open Hack',
    organizer: 'COEP Technological University',
    platform: 'Unstop',
    mode: 'offline',
    feeType: 'paid',
    feeAmount: '₹250',
    isUniversityLevel: true,
    university: 'COEP Pune',
    city: 'Pune',
    category: 'Open Track',
    daysFromToday: 22,
    externalUrl: 'https://unstop.com/hackathons',
    coverStyle: 'emerald',
    coverMonogram: 'MS',
    prizePool: '₹1,80,000',
    isLive: true,
    hoursAgo: 104,
  },
  {
    id: 'hk-manipal-tech',
    title: 'TechTatva Zero-Trust Security Hack',
    organizer: 'MIT Manipal',
    platform: 'HackerEarth',
    mode: 'hybrid',
    feeType: 'free',
    isUniversityLevel: true,
    university: 'MIT Manipal',
    city: 'Manipal',
    category: 'Cybersecurity',
    daysFromToday: 23,
    externalUrl: 'https://www.hackerearth.com/challenges/hackathon/',
    coverStyle: 'crimson',
    coverMonogram: 'TT',
    prizePool: '₹1,50,000',
    isLive: true,
    hoursAgo: 108,
  },
  {
    id: 'hk-iiitb-synergy',
    title: 'Synergy Spatial UI & Accessibility Hack',
    organizer: 'IIIT Bangalore',
    platform: 'Devfolio',
    mode: 'offline',
    feeType: 'free',
    isUniversityLevel: true,
    university: 'IIIT Bangalore',
    city: 'Bengaluru',
    category: 'UI / UX',
    daysFromToday: 24,
    externalUrl: 'https://devfolio.co/hackathons',
    coverStyle: 'indigo',
    coverMonogram: 'SYN',
    prizePool: '₹1,45,000',
    isLive: true,
    hoursAgo: 112,
  },
  {
    id: 'hk-phonepe-sprint',
    title: 'PhonePe UPI & Merchant TechSprint',
    organizer: 'PhonePe',
    platform: 'HackerEarth',
    mode: 'online',
    feeType: 'free',
    isUniversityLevel: false,
    city: 'Bengaluru',
    category: 'FinTech',
    daysFromToday: 25,
    externalUrl: 'https://www.hackerearth.com/challenges/hackathon/',
    coverStyle: 'cosmos',
    coverMonogram: 'PP',
    prizePool: '₹4,50,000',
    isLive: true,
    hoursAgo: 116,
  },
  {
    id: 'hk-iitg-techniche',
    title: 'Techniche North-East Agri & Climate Hack',
    organizer: 'IIT Guwahati',
    platform: 'Unstop',
    mode: 'hybrid',
    feeType: 'free',
    isUniversityLevel: true,
    university: 'IIT Guwahati',
    city: 'Guwahati',
    category: 'Open Track',
    daysFromToday: 26,
    externalUrl: 'https://unstop.com/hackathons',
    coverStyle: 'emerald',
    coverMonogram: 'TC',
    prizePool: '₹2,60,000',
    isLive: true,
    hoursAgo: 120,
  },
  {
    id: 'hk-nitr-innovision',
    title: 'Innovision Rust & WebAssembly Hack',
    organizer: 'NIT Rourkela',
    platform: 'Devpost',
    mode: 'online',
    feeType: 'free',
    isUniversityLevel: true,
    university: 'NIT Rourkela',
    city: 'Rourkela',
    category: 'Full Stack',
    daysFromToday: 28,
    externalUrl: 'https://devpost.com/hackathons',
    coverStyle: 'aurora',
    coverMonogram: 'INV',
    prizePool: '₹1,20,000',
    isLive: true,
    hoursAgo: 124,
  },
  {
    id: 'hk-rvce-hack',
    title: 'RVCE 8-Bit Arcade & Godot Game Jam',
    organizer: 'RV College of Engineering',
    platform: 'Devfolio',
    mode: 'offline',
    feeType: 'paid',
    feeAmount: '₹300',
    isUniversityLevel: true,
    university: 'RVCE Bengaluru',
    city: 'Bengaluru',
    category: 'Game Dev',
    daysFromToday: 30,
    externalUrl: 'https://devfolio.co/hackathons',
    coverStyle: 'sunset',
    coverMonogram: 'RV',
    prizePool: '₹1,15,000',
    isLive: true,
    hoursAgo: 128,
  },
  {
    id: 'hk-solana-india',
    title: 'Solana Superteam India Buildathon',
    organizer: 'Superteam India',
    platform: 'Devfolio',
    mode: 'hybrid',
    feeType: 'free',
    isUniversityLevel: false,
    city: 'Mumbai',
    category: 'Web3',
    daysFromToday: 32,
    externalUrl: 'https://devfolio.co/hackathons',
    coverStyle: 'cosmos',
    coverMonogram: 'SOL',
    prizePool: '$40,000',
    isLive: true,
    hoursAgo: 132,
  },
  {
    id: 'hk-iimk-echoes',
    title: 'Backwaters Consumer App & Growth Hack',
    organizer: 'IIM Kozhikode',
    platform: 'Unstop',
    mode: 'online',
    feeType: 'free',
    isUniversityLevel: true,
    university: 'IIM Kozhikode',
    city: 'Kozhikode',
    category: 'App Dev',
    daysFromToday: 34,
    externalUrl: 'https://unstop.com/hackathons',
    coverStyle: 'indigo',
    coverMonogram: 'IIMK',
    prizePool: '₹1,90,000',
    isLive: true,
    hoursAgo: 136,
  },
  {
    id: 'hk-zerodha-rainmatter',
    title: 'Rainmatter Open Finance API Hack',
    organizer: 'Zerodha & Rainmatter',
    platform: 'HackerEarth',
    mode: 'online',
    feeType: 'free',
    isUniversityLevel: false,
    city: 'Bengaluru',
    category: 'FinTech',
    daysFromToday: 36,
    externalUrl: 'https://www.hackerearth.com/challenges/hackathon/',
    coverStyle: 'emerald',
    coverMonogram: 'ZD',
    prizePool: '₹5,00,000',
    isLive: true,
    hoursAgo: 140,
  },
  {
    id: 'hk-anna-kurukshetra',
    title: 'Kurukshetra Smart Campus Hardware Hack',
    organizer: 'Anna University CEG',
    platform: 'Unstop',
    mode: 'offline',
    feeType: 'paid',
    feeAmount: '₹250',
    isUniversityLevel: true,
    university: 'Anna University',
    city: 'Chennai',
    category: 'Hardware',
    daysFromToday: 38,
    externalUrl: 'https://unstop.com/hackathons',
    coverStyle: 'crimson',
    coverMonogram: 'K!',
    prizePool: '₹1,70,000',
    isLive: true,
    hoursAgo: 144,
  },
]

function buildSeededItems(): HackathonItem[] {
  const baseDate = todayIn('Asia/Kolkata')
  return SEED_SPECS.map((s) => ({
    id: s.id,
    title: s.title,
    organizer: s.organizer,
    platform: s.platform,
    mode: s.mode,
    feeType: s.feeType,
    feeAmount: s.feeAmount,
    isUniversityLevel: s.isUniversityLevel,
    university: s.university,
    city: s.city,
    category: s.category,
    deadlineDate: addDaysToDateOnly(baseDate, s.daysFromToday),
    externalUrl: s.externalUrl,
    coverStyle: s.coverStyle,
    coverMonogram: s.coverMonogram,
    prizePool: s.prizePool,
    isLive: s.isLive,
    publishedAt: isoHoursAgo(s.hoursAgo),
  }))
}

function readFeed(): { items: HackathonItem[]; lastSyncedAt: string } {
  try {
    const raw = localStorage.getItem(FEED_STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as { items?: HackathonItem[]; lastSyncedAt?: string }
      if (Array.isArray(parsed.items) && parsed.items.length >= 36 && parsed.lastSyncedAt) {
        return { items: parsed.items, lastSyncedAt: parsed.lastSyncedAt }
      }
    }
  } catch {
    // Fall back to fresh seed if storage is unavailable or corrupt.
  }
  const seeded = {
    items: buildSeededItems(),
    lastSyncedAt: new Date(Date.now() - 6 * 60_000).toISOString(),
  }
  writeFeed(seeded)
  return seeded
}

function writeFeed(feed: { items: HackathonItem[]; lastSyncedAt: string }): void {
  try {
    localStorage.setItem(FEED_STORAGE_KEY, JSON.stringify(feed))
  } catch {
    // Ignore storage quota errors in restricted contexts.
  }
}

function readHistory(): Record<string, HackathonInteraction> {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, HackathonInteraction>
      if (parsed && typeof parsed === 'object') return parsed
    }
  } catch {
    // Ignore parse errors.
  }
  return {}
}

function writeHistory(history: Record<string, HackathonInteraction>): void {
  try {
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history))
  } catch {
    // Ignore storage quota errors.
  }
}

function mergeFeedWithHistory(
  feed: { items: HackathonItem[]; lastSyncedAt: string },
  history: Record<string, HackathonInteraction>,
): HackathonFeedState {
  const items: HackathonWithHistory[] = feed.items.map((item) => {
    const interaction = history[item.id]
    return {
      ...item,
      clickedAt: interaction?.clickedAt,
      applied: interaction?.applied ?? false,
      appliedAt: interaction?.appliedAt,
    }
  })
  return { items, lastSyncedAt: feed.lastSyncedAt }
}

export async function getHackathons(): Promise<HackathonFeedState> {
  return mergeFeedWithHistory(readFeed(), readHistory())
}

export async function refreshHackathons(): Promise<HackathonFeedState> {
  const current = readFeed()
  const updated = {
    items: current.items,
    lastSyncedAt: new Date().toISOString(),
  }
  writeFeed(updated)
  return mergeFeedWithHistory(updated, readHistory())
}

export async function trackHackathonClick(id: string): Promise<HackathonFeedState> {
  const history = readHistory()
  const existing = history[id]
  history[id] = {
    hackathonId: id,
    clickedAt: existing?.clickedAt ?? new Date().toISOString(),
    applied: existing?.applied ?? false,
    appliedAt: existing?.appliedAt,
  }
  writeHistory(history)
  return mergeFeedWithHistory(readFeed(), history)
}

export async function toggleHackathonApplied(id: string): Promise<HackathonFeedState> {
  const history = readHistory()
  const existing = history[id]
  const nextApplied = !(existing?.applied ?? false)
  const now = new Date().toISOString()
  history[id] = {
    hackathonId: id,
    clickedAt: existing?.clickedAt ?? now,
    applied: nextApplied,
    appliedAt: nextApplied ? now : undefined,
  }
  writeHistory(history)
  return mergeFeedWithHistory(readFeed(), history)
}

export async function clearHackathonHistoryItem(id: string): Promise<HackathonFeedState> {
  const history = readHistory()
  delete history[id]
  writeHistory(history)
  return mergeFeedWithHistory(readFeed(), history)
}

export const localHackathonProvider: HackathonProvider = {
  getHackathons,
  refreshHackathons,
  trackHackathonClick,
  toggleHackathonApplied,
  clearHackathonHistoryItem,
}

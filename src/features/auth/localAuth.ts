import type { Session, User } from '@supabase/supabase-js'
import { LOCAL_USER_ID, syncLocalProfile } from '@/lib/local-backend'

const ACCOUNTS_KEY = 'luna.local.auth.accounts.v1'
const SESSION_KEY = 'luna.local.auth.session.v1'

export interface LocalAccount {
  displayName: string
  email: string
  password: string
  createdAt: string
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase()
}

function readAccounts(): LocalAccount[] {
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (item): item is LocalAccount =>
        typeof item === 'object' &&
        item !== null &&
        typeof (item as LocalAccount).displayName === 'string' &&
        typeof (item as LocalAccount).email === 'string' &&
        typeof (item as LocalAccount).password === 'string' &&
        typeof (item as LocalAccount).createdAt === 'string',
    )
  } catch {
    return []
  }
}

function writeAccounts(accounts: LocalAccount[]): void {
  try {
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts))
  } catch {
    // Ignore storage quota or privacy-mode errors.
  }
}

function writeActiveEmail(email: string): void {
  try {
    localStorage.setItem(SESSION_KEY, email)
  } catch {
    // Ignore storage quota or privacy-mode errors.
  }
}

export function buildLocalSession(account: LocalAccount): Session {
  const user = {
    id: LOCAL_USER_ID,
    app_metadata: { provider: 'local', providers: ['local'] },
    user_metadata: {
      display_name: account.displayName,
      full_name: account.displayName,
    },
    aud: 'authenticated',
    created_at: account.createdAt,
    email: account.email,
    role: 'authenticated',
  } as User

  return {
    access_token: 'local-session',
    refresh_token: 'local-session',
    token_type: 'bearer',
    expires_in: 0,
    expires_at: 0,
    user,
  } as Session
}

export function getStoredLocalSession(): Session | null {
  try {
    const activeEmail = localStorage.getItem(SESSION_KEY)
    if (!activeEmail) return null
    const normalized = normalizeEmail(activeEmail)
    const account = readAccounts().find((a) => normalizeEmail(a.email) === normalized)
    return account ? buildLocalSession(account) : null
  } catch {
    return null
  }
}

export function localSignUp(
  displayName: string,
  email: string,
  password: string,
): { session: Session | null; error: string | null } {
  const trimmedName = displayName.trim()
  const normalizedEmail = normalizeEmail(email)
  if (!trimmedName) return { session: null, error: 'Enter your name.' }
  if (!normalizedEmail) return { session: null, error: 'Enter a valid email address.' }

  const accounts = readAccounts()
  if (accounts.some((a) => normalizeEmail(a.email) === normalizedEmail)) {
    return {
      session: null,
      error: 'An account with this email already exists. Sign in instead.',
    }
  }

  const account: LocalAccount = {
    displayName: trimmedName,
    email: normalizedEmail,
    password,
    createdAt: new Date().toISOString(),
  }

  writeAccounts([...accounts, account])
  writeActiveEmail(account.email)
  syncLocalProfile(account.displayName)
  return { session: buildLocalSession(account), error: null }
}

export function localSignIn(
  email: string,
  password: string,
): { session: Session | null; error: string | null } {
  const normalizedEmail = normalizeEmail(email)
  const account = readAccounts().find((a) => normalizeEmail(a.email) === normalizedEmail)
  if (!account || account.password !== password) {
    return { session: null, error: 'Email or password is incorrect.' }
  }

  writeActiveEmail(account.email)
  syncLocalProfile(account.displayName)
  return { session: buildLocalSession(account), error: null }
}

export function localSignOut(): void {
  try {
    localStorage.removeItem(SESSION_KEY)
  } catch {
    // Ignore storage errors.
  }
}

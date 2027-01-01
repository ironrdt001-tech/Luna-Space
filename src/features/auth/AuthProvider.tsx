import type { Session, User } from '@supabase/supabase-js'
import { useQueryClient } from '@tanstack/react-query'
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { LOCAL_MODE, LOCAL_USER_ID } from '@/lib/local-backend'
import { requireSupabase, setExtraTablesReady } from '@/lib/supabase'

interface AuthState {
  session: Session | null
  user: User | null
  loading: boolean
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

const localUser = {
  id: LOCAL_USER_ID,
  app_metadata: { provider: 'local', providers: ['local'] },
  user_metadata: { display_name: 'Alex', full_name: 'Alex' },
  aud: 'authenticated',
  created_at: '2026-01-01T00:00:00.000Z',
  email: 'alex@local.test',
  role: 'authenticated',
} as User

const localSession = {
  access_token: 'local-session',
  refresh_token: 'local-session',
  token_type: 'bearer',
  expires_in: 0,
  expires_at: 0,
  user: localUser,
} as Session

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [session, setSession] = useState<Session | null>(() => (LOCAL_MODE ? localSession : null))
  const [loading, setLoading] = useState<boolean>(() => !LOCAL_MODE)

  useEffect(() => {
    if (LOCAL_MODE) return
    let active = true
    const client = requireSupabase()

    void client.auth.getSession().then(({ data }) => {
      if (!active) return
      setSession(data.session ?? null)
      setLoading(false)
    })

    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return
      setSession(nextSession ?? null)
      setLoading(false)
      if (!nextSession) {
        setExtraTablesReady(false)
        queryClient.clear()
      }
    })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [queryClient])

  const value = useMemo<AuthState>(
    () => ({
      session,
      user: session?.user ?? null,
      loading,
      signOut: async () => {
        if (!LOCAL_MODE) {
          await requireSupabase().auth.signOut()
          setSession(null)
          setExtraTablesReady(false)
        }
        queryClient.clear()
      },
    }),
    [loading, queryClient, session],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}

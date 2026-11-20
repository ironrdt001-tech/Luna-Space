import type { Session, User } from '@supabase/supabase-js'
import { useQueryClient } from '@tanstack/react-query'
import { createContext, useContext, useMemo, type ReactNode } from 'react'
import { LOCAL_USER_ID } from '@/lib/local-backend'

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
  user_metadata: { display_name: 'Alex' },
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

  const value = useMemo<AuthState>(
    () => ({
      session: localSession,
      user: localUser,
      loading: false,
      signOut: async () => {
        queryClient.clear()
      },
    }),
    [queryClient],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}

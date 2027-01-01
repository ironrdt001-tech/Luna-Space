import type { Session, User } from '@supabase/supabase-js'
import { useQueryClient } from '@tanstack/react-query'
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { LOCAL_MODE } from '@/lib/local-backend'
import { requireSupabase, setExtraTablesReady } from '@/lib/supabase'
import { getStoredLocalSession, localSignIn, localSignOut, localSignUp } from './localAuth'
import { authRedirectUrl } from './redirect'

interface AuthState {
  session: Session | null
  user: User | null
  loading: boolean
  signInWithPassword: (values: { email: string; password: string }) => Promise<{
    error: string | null
  }>
  signUpWithPassword: (values: {
    displayName: string
    email: string
    password: string
  }) => Promise<{ error: string | null; needsConfirmation: boolean }>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [session, setSession] = useState<Session | null>(() =>
    LOCAL_MODE ? getStoredLocalSession() : null,
  )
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
      signInWithPassword: async (values) => {
        if (LOCAL_MODE) {
          const result = localSignIn(values.email, values.password)
          if (result.error || !result.session) {
            return { error: result.error ?? 'Email or password is incorrect.' }
          }
          setSession(result.session)
          return { error: null }
        }
        const { error: err } = await requireSupabase().auth.signInWithPassword(values)
        if (err) {
          return {
            error:
              err.code === 'email_not_confirmed'
                ? 'Please confirm your email first — check your inbox for the link.'
                : 'Email or password is incorrect.',
          }
        }
        return { error: null }
      },
      signUpWithPassword: async ({ displayName, email, password }) => {
        if (LOCAL_MODE) {
          const result = localSignUp(displayName, email, password)
          if (result.error || !result.session) {
            return {
              error: result.error ?? 'Could not create the account. Please try again.',
              needsConfirmation: false,
            }
          }
          setSession(result.session)
          return { error: null, needsConfirmation: false }
        }
        const { data, error: err } = await requireSupabase().auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: authRedirectUrl(),
            data: { full_name: displayName, display_name: displayName },
          },
        })
        if (err) {
          return {
            error:
              err.code === 'weak_password'
                ? 'That password is too easy to guess. Try a longer one.'
                : err.status === 429
                  ? 'Too many attempts. Please wait a few minutes.'
                  : err.message || 'Could not create the account. Please try again.',
            needsConfirmation: false,
          }
        }
        return { error: null, needsConfirmation: !data.session }
      },
      signOut: async () => {
        if (LOCAL_MODE) {
          localSignOut()
          setSession(null)
        } else {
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

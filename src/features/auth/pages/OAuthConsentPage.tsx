import { useEffect, useState } from 'react'
import { Navigate, useSearchParams } from 'react-router'
import { Button } from '@/components/ui/Button'
import { Alert } from '@/components/ui/Card'
import { PageSpinner } from '@/components/ui/Spinner'
import { LOCAL_MODE } from '@/lib/local-backend'
import { savePendingRoute } from '@/lib/pendingRoute'
import { requireSupabase } from '@/lib/supabase'
import { AuthFrame } from '../AuthLayout'
import { useAuth } from '../AuthProvider'

interface ConsentDetails {
  authorization_id: string
  redirect_uri: string
  client: {
    id: string
    name: string
    uri?: string
    logo_uri?: string
  }
  user: {
    id: string
    email: string
  }
  scope: string
}

/**
 * /oauth/consent — OAuth 2.1 consent screen for Supabase Auth's OAuth Server (MCP Phase 1).
 * Users explicitly approve or deny read-only MCP access (list_workspaces, get_deadlines, list_tasks).
 */
export function OAuthConsentPage() {
  const { user, loading: authLoading } = useAuth()
  const [params] = useSearchParams()
  const authorizationId = params.get('authorization_id')?.trim() ?? ''

  const [details, setDetails] = useState<ConsentDetails | null>(null)
  const [loadedAuthId, setLoadedAuthId] = useState<string | null>(null)
  const [deciding, setDeciding] = useState<'approve' | 'deny' | null>(null)
  const [error, setError] = useState<string | null>(null)

  const fetching =
    !authLoading &&
    Boolean(user) &&
    !LOCAL_MODE &&
    Boolean(authorizationId) &&
    loadedAuthId !== authorizationId

  useEffect(() => {
    if (authLoading || !user || LOCAL_MODE || !authorizationId) return
    let active = true

    void requireSupabase()
      .auth.oauth.getAuthorizationDetails(authorizationId)
      .then(({ data, error: err }) => {
        if (!active) return
        if (err || !data) {
          setError(err?.message || 'Could not load this authorization request.')
          setLoadedAuthId(authorizationId)
          return
        }
        if ('redirect_url' in data && !('authorization_id' in data)) {
          window.location.assign(data.redirect_url)
          return
        }
        setDetails(data as ConsentDetails)
        setError(null)
        setLoadedAuthId(authorizationId)
      })
      .catch((e: unknown) => {
        if (!active) return
        setError(e instanceof Error ? e.message : 'Could not load this authorization request.')
        setLoadedAuthId(authorizationId)
      })

    return () => {
      active = false
    }
  }, [authLoading, authorizationId, user])

  if (authLoading) return <PageSpinner label="Checking your session" fullScreen />

  if (!authorizationId) {
    return (
      <AuthFrame>
        <div className="space-y-4">
          <h1 className="font-sans text-h1">Invalid authorization request</h1>
          <Alert tone="danger">
            Missing authorization ID. Start the connection again from your AI app.
          </Alert>
        </div>
      </AuthFrame>
    )
  }

  if (!user) {
    savePendingRoute(`/oauth/consent?${params.toString()}`)
    return <Navigate to="/auth/sign-in" replace />
  }

  if (LOCAL_MODE) {
    return (
      <AuthFrame>
        <div className="space-y-4">
          <h1 className="font-sans text-h1">OAuth consent unavailable</h1>
          <Alert tone="danger">MCP OAuth 2.1 consent requires Supabase mode to be enabled.</Alert>
        </div>
      </AuthFrame>
    )
  }

  const handleDecision = async (action: 'approve' | 'deny') => {
    setDeciding(action)
    setError(null)
    try {
      const oauth = requireSupabase().auth.oauth
      const res =
        action === 'approve'
          ? await oauth.approveAuthorization(authorizationId, { skipBrowserRedirect: true })
          : await oauth.denyAuthorization(authorizationId, { skipBrowserRedirect: true })

      if (res.error || !res.data?.redirect_url) {
        setError(res.error?.message || 'Could not complete authorization. Please try again.')
        setDeciding(null)
        return
      }
      window.location.assign(res.data.redirect_url)
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Could not complete authorization.')
      setDeciding(null)
    }
  }

  const scopes = (details?.scope ?? '')
    .split(/\s+/)
    .map((s) => s.trim())
    .filter(Boolean)

  return (
    <AuthFrame>
      <div className="space-y-5">
        <div>
          <p className="eyebrow">OAuth 2.1 · Read + To-Dos</p>
          <h1 className="mt-1 font-sans text-h1">Authorize AI app</h1>
        </div>

        {error ? <Alert tone="danger">{error}</Alert> : null}

        {fetching ? (
          <PageSpinner label="Loading authorization request" />
        ) : details ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-border bg-surface-raised p-4 space-y-2">
              <p className="text-body font-semibold text-text">
                {details.client.name || 'MCP Client'}
              </p>
              <p className="text-caption text-muted break-all">
                Redirects to: <span className="text-text">{details.redirect_uri}</span>
              </p>
              <p className="text-caption text-muted">
                Signed in as <span className="text-text">{details.user.email || user.email}</span>
              </p>
            </div>

            <div className="rounded-xl border border-border bg-surface p-4 space-y-2">
              <p className="text-body-sm font-semibold text-text">What this app can do (Phase 2)</p>
              <ul className="list-disc space-y-1 pl-5 text-body-sm text-muted">
                <li>
                  Read your workspaces (<code className="text-text">list_workspaces</code>)
                </li>
                <li>
                  Read upcoming deadlines (<code className="text-text">get_deadlines</code>)
                </li>
                <li>
                  Read tasks visible to you (<code className="text-text">list_tasks</code>)
                </li>
                <li>
                  Create tasks in a workspace you choose (
                  <code className="text-text">add_todo</code>)
                </li>
                <li>
                  Update non-deleted tasks (<code className="text-text">update_todo</code>)
                </li>
              </ul>
              <p className="pt-1 text-caption text-muted">
                Enforced at the database level: this token{' '}
                <strong className="text-text">cannot</strong> delete data, modify other modules,
                read chat/notes/files, or change account settings.
              </p>
              {scopes.length > 0 ? (
                <p className="pt-1 text-caption text-muted">
                  OIDC scopes requested: {scopes.join(', ')}
                </p>
              ) : null}
            </div>

            <div className="flex flex-col gap-2 sm:flex-row-reverse">
              <Button
                className="w-full"
                loading={deciding === 'approve'}
                disabled={deciding !== null}
                onClick={() => void handleDecision('approve')}
              >
                Allow read &amp; to-do access
              </Button>
              <Button
                className="w-full"
                variant="secondary"
                loading={deciding === 'deny'}
                disabled={deciding !== null}
                onClick={() => void handleDecision('deny')}
              >
                Deny
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    </AuthFrame>
  )
}

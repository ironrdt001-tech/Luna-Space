import { useQuery } from '@tanstack/react-query'
import { Navigate, Outlet } from 'react-router'
import { useAuth } from '@/features/auth'
import { Button } from '@/components/ui/Button'
import { Alert } from '@/components/ui/Card'
import { PageSpinner } from '@/components/ui/Spinner'
import { fetchHasGuestRooms } from './api'
import { useMembership } from './hooks'

/**
 * Members only. People without a workspace go to their guest rooms if they have any
 * (FR-GUEST-11), otherwise to onboarding (Flow §4).
 */
export function RequireWorkspace() {
  const { user, signOut } = useAuth()
  const { data, isPending, isError, error, refetch } = useMembership()
  const guestRooms = useQuery({
    queryKey: ['workspace', 'has-guest-rooms', user?.id],
    queryFn: () => fetchHasGuestRooms(user!.id),
    enabled: Boolean(user) && !isPending && !isError && !data,
  })
  if (isPending || (!isError && !data && guestRooms.isPending))
    return <PageSpinner label="Loading your workspace" fullScreen />
  if (isError) {
    const detail = error instanceof Error && error.message ? error.message : null
    return (
      <div className="flex min-h-dvh items-center justify-center px-5 py-12">
        <div className="w-full max-w-md space-y-4">
          <Alert tone="danger">
            <p>Couldn&apos;t load your workspace. Check your connection and try again.</p>
            {detail ? <p className="mt-1 text-caption opacity-80">{detail}</p> : null}
          </Alert>
          <div className="flex items-center gap-3">
            <Button variant="secondary" onClick={() => refetch()}>
              Retry
            </Button>
            <Button variant="ghost" onClick={() => void signOut()}>
              Sign out
            </Button>
          </div>
        </div>
      </div>
    )
  }
  if (!data) return <Navigate to={guestRooms.data ? '/guest' : '/onboarding'} replace />
  return <Outlet />
}

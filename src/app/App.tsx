import { lazy, Suspense, type ReactNode } from 'react'
import { Navigate, Route, Routes } from 'react-router'
import { PageSpinner } from '@/components/ui/Spinner'
import { RequireAuth, useAuth } from '@/features/auth'
import { RequireWorkspace } from '@/features/workspace'

// Every page and shell loads on demand, straight from its own module, so the first download stays
// well within the 300 kB gzipped performance budget (TR-FE-01, NFR-PERF-05, ADR 0022).
const AuthLayout = lazy(() =>
  import('@/features/auth/AuthLayout').then((x) => ({ default: x.AuthLayout })),
)
const AppShell = lazy(() => import('./AppShell').then((x) => ({ default: x.AppShell })))
const MorePage = lazy(() => import('./AppShell').then((x) => ({ default: x.MorePage })))
const HomePage = lazy(() =>
  import('@/features/dashboard/pages/HomePage').then((x) => ({ default: x.HomePage })),
)
const NotificationsPage = lazy(() =>
  import('@/features/notifications/components').then((x) => ({ default: x.NotificationsPage })),
)
const LandingPage = lazy(() => import('./LandingPage').then((x) => ({ default: x.LandingPage })))
const NotFoundPage = lazy(() => import('./NotFoundPage').then((x) => ({ default: x.NotFoundPage })))
const SharePage = lazy(() => import('./SharePage').then((x) => ({ default: x.SharePage })))
const SignInPage = lazy(() =>
  import('@/features/auth/pages/SignInPage').then((x) => ({ default: x.SignInPage })),
)
const SignUpPage = lazy(() =>
  import('@/features/auth/pages/SignUpPage').then((x) => ({ default: x.SignUpPage })),
)
const ResetPasswordPage = lazy(() =>
  import('@/features/auth/pages/ResetPasswordPage').then((x) => ({
    default: x.ResetPasswordPage,
  })),
)
const AuthCallbackPage = lazy(() =>
  import('@/features/auth/pages/AuthCallbackPage').then((x) => ({ default: x.AuthCallbackPage })),
)
const UpdatePasswordPage = lazy(() =>
  import('@/features/auth/pages/UpdatePasswordPage').then((x) => ({
    default: x.UpdatePasswordPage,
  })),
)
const OAuthConsentPage = lazy(() =>
  import('@/features/auth/pages/OAuthConsentPage').then((x) => ({
    default: x.OAuthConsentPage,
  })),
)
const CalendarPage = lazy(() =>
  import('@/features/calendar/CalendarPage').then((x) => ({ default: x.CalendarPage })),
)
const ChatPage = lazy(() =>
  import('@/features/chat/ChatPage').then((x) => ({ default: x.ChatPage })),
)
const RecycleBinPage = lazy(() =>
  import('@/features/data/RecycleBinPage').then((x) => ({ default: x.RecycleBinPage })),
)
const NotificationSettingsPage = lazy(() =>
  import('@/features/notifications/NotificationSettingsPage').then((x) => ({
    default: x.NotificationSettingsPage,
  })),
)
const DataSettingsPage = lazy(() =>
  import('@/features/data/DataSettingsPage').then((x) => ({ default: x.DataSettingsPage })),
)
const MissionPage = lazy(() =>
  import('@/features/mission/MissionPage').then((x) => ({ default: x.MissionPage })),
)
const NotesPage = lazy(() =>
  import('@/features/notes/NotesPage').then((x) => ({ default: x.NotesPage })),
)
const OpportunityListPage = lazy(() =>
  import('@/features/opportunities/pages/OpportunityListPage').then((x) => ({
    default: x.OpportunityListPage,
  })),
)
const OpportunityFormPage = lazy(() =>
  import('@/features/opportunities/pages/OpportunityFormPage').then((x) => ({
    default: x.OpportunityFormPage,
  })),
)
const OpportunityDetailPage = lazy(() =>
  import('@/features/opportunities/pages/OpportunityDetailPage').then((x) => ({
    default: x.OpportunityDetailPage,
  })),
)
const AddOpportunityPage = lazy(() =>
  import('@/features/opportunities/pages/AddOpportunityPage').then((x) => ({
    default: x.AddOpportunityPage,
  })),
)
const ReviewExtractionPage = lazy(() =>
  import('@/features/opportunities/pages/ReviewExtractionPage').then((x) => ({
    default: x.ReviewExtractionPage,
  })),
)
const TrophyWallPage = lazy(() =>
  import('@/features/opportunities/pages/TrophyWallPage').then((x) => ({
    default: x.TrophyWallPage,
  })),
)
const TeamFinderPage = lazy(() =>
  import('@/features/opportunities/teams/TeamFinder').then((x) => ({ default: x.TeamFinderPage })),
)
const ProfileSettingsPage = lazy(() =>
  import('@/features/profile/ProfileSettingsPage').then((x) => ({
    default: x.ProfileSettingsPage,
  })),
)
const ProjectListPage = lazy(() =>
  import('@/features/projects/pages/ProjectListPage').then((x) => ({ default: x.ProjectListPage })),
)
const ProjectRoomPage = lazy(() =>
  import('@/features/projects/pages/ProjectRoomPage').then((x) => ({ default: x.ProjectRoomPage })),
)
const MyTasksPage = lazy(() =>
  import('@/features/projects/pages/MyTasksPage').then((x) => ({ default: x.MyTasksPage })),
)
const JoinRoomPage = lazy(() =>
  import('@/features/projects/pages/JoinRoomPage').then((x) => ({ default: x.JoinRoomPage })),
)
const GuestShell = lazy(() =>
  import('@/features/projects/pages/GuestPages').then((x) => ({ default: x.GuestShell })),
)
const GuestHomePage = lazy(() =>
  import('@/features/projects/pages/GuestPages').then((x) => ({ default: x.GuestHomePage })),
)
const GuestRoomPage = lazy(() =>
  import('@/features/projects/pages/GuestPages').then((x) => ({ default: x.GuestRoomPage })),
)
const SearchPage = lazy(() =>
  import('@/features/search/SearchPage').then((x) => ({ default: x.SearchPage })),
)
const VaultPage = lazy(() =>
  import('@/features/vault/VaultPage').then((x) => ({ default: x.VaultPage })),
)
const OnboardingPage = lazy(() =>
  import('@/features/workspace/pages/OnboardingPage').then((x) => ({ default: x.OnboardingPage })),
)
const AcceptInvitePage = lazy(() =>
  import('@/features/workspace/pages/AcceptInvitePage').then((x) => ({
    default: x.AcceptInvitePage,
  })),
)
const WorkspaceSettingsPage = lazy(() =>
  import('@/features/workspace/pages/WorkspaceSettingsPage').then((x) => ({
    default: x.WorkspaceSettingsPage,
  })),
)
const NewWorkspacePage = lazy(() =>
  import('@/features/workspace/pages/NewWorkspacePage').then((x) => ({
    default: x.NewWorkspacePage,
  })),
)
const JoinWorkspacePage = lazy(() =>
  import('@/features/workspace/pages/NewWorkspacePage').then((x) => ({
    default: x.JoinWorkspacePage,
  })),
)

const page = (node: ReactNode) => <Suspense fallback={<PageSpinner />}>{node}</Suspense>

export function App() {
  return <AppRoutes />
}

/** Shows the hero landing page to signed-out visitors and the workspace Home to signed-in users. */
function RootRoute() {
  const { user, loading } = useAuth()
  if (loading) return <PageSpinner label="Checking your session" fullScreen />
  if (!user) return page(<LandingPage />)
  return <RequireWorkspace />
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="welcome" element={page(<LandingPage />)} />
      <Route path="auth" element={page(<AuthLayout />)}>
        <Route index element={<Navigate to="sign-in" replace />} />
        <Route path="sign-in" element={page(<SignInPage />)} />
        <Route path="sign-up" element={page(<SignUpPage />)} />
        <Route path="reset" element={page(<ResetPasswordPage />)} />
        <Route path="callback" element={page(<AuthCallbackPage />)} />
        <Route path="update-password" element={page(<UpdatePasswordPage />)} />
        <Route path="*" element={<Navigate to="/auth/sign-in" replace />} />
      </Route>
      <Route path="invite/:token" element={page(<AcceptInvitePage />)} />
      <Route path="join" element={page(<JoinRoomPage />)} />
      <Route path="oauth/consent" element={page(<OAuthConsentPage />)} />

      <Route path="/" element={<RootRoute />}>
        <Route element={page(<AppShell />)}>
          <Route index element={page(<HomePage />)} />
        </Route>
      </Route>

      <Route element={<RequireAuth />}>
        <Route path="onboarding" element={page(<OnboardingPage />)} />
        {/* Project guests: their rooms only, in a minimal shell (FR-GUEST-11). */}
        <Route path="guest" element={page(<GuestShell />)}>
          <Route index element={page(<GuestHomePage />)} />
          <Route path="rooms/:id" element={page(<GuestRoomPage />)} />
          <Route path="rooms/:id/:tab" element={page(<GuestRoomPage />)} />
          <Route path="notifications" element={page(<NotificationsPage />)} />
        </Route>
        <Route element={<RequireWorkspace />}>
          <Route element={page(<AppShell />)}>
            <Route path="opportunities" element={page(<OpportunityListPage />)} />
            <Route
              path="hackathons"
              element={<Navigate to="/opportunities?view=hackathons" replace />}
            />
            <Route path="opportunities/new" element={page(<AddOpportunityPage />)} />
            <Route path="opportunities/new/manual" element={page(<OpportunityFormPage />)} />
            <Route path="opportunities/review/:runId" element={page(<ReviewExtractionPage />)} />
            <Route path="opportunities/:id" element={page(<OpportunityDetailPage />)} />
            <Route path="opportunities/:id/edit" element={page(<OpportunityFormPage />)} />
            <Route path="projects" element={page(<ProjectListPage />)} />
            <Route path="projects/:id" element={page(<ProjectRoomPage />)} />
            <Route path="projects/:id/:tab" element={page(<ProjectRoomPage />)} />
            <Route path="meet" element={<Navigate to="/chat?view=meet" replace />} />
            <Route path="tasks" element={page(<MyTasksPage />)} />
            <Route path="calendar" element={page(<CalendarPage />)} />
            <Route path="notifications" element={page(<NotificationsPage />)} />
            <Route path="notes" element={page(<NotesPage />)} />
            <Route path="notes/:id" element={page(<NotesPage />)} />
            <Route path="chat" element={page(<ChatPage />)} />
            <Route path="vault" element={page(<VaultPage />)} />
            <Route path="vault/:folderId" element={page(<VaultPage />)} />
            <Route path="search" element={page(<SearchPage />)} />
            <Route path="mission/:id" element={page(<MissionPage />)} />
            <Route path="trophies" element={page(<TrophyWallPage />)} />
            <Route path="teams" element={page(<TeamFinderPage />)} />
            <Route path="share" element={page(<SharePage />)} />
            <Route path="trash" element={page(<RecycleBinPage />)} />
            <Route path="settings/data" element={page(<DataSettingsPage />)} />
            <Route path="more" element={page(<MorePage />)} />
            <Route path="more/notifications" element={page(<NotificationSettingsPage />)} />
            <Route path="settings/profile" element={page(<ProfileSettingsPage />)} />
            <Route path="settings/workspace" element={page(<WorkspaceSettingsPage />)} />
            <Route path="workspaces/new" element={page(<NewWorkspacePage />)} />
            <Route path="workspaces/join" element={page(<JoinWorkspacePage />)} />
            <Route path="*" element={page(<NotFoundPage />)} />
          </Route>
        </Route>
      </Route>
    </Routes>
  )
}

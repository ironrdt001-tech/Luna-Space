import { zodResolver } from '@hookform/resolvers/zod'
import { Crown, LogOut, Trash2, UserMinus } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useNavigate } from 'react-router'
import { z } from 'zod'
import { SettingsPageLayout } from '@/components/patterns/SettingsPageLayout'
import { Avatar } from '@/components/ui/Avatar'
import { Button } from '@/components/ui/Button'
import { Alert, Card } from '@/components/ui/Card'
import { CustomSelect } from '@/components/ui/CustomSelect'
import { Dialog } from '@/components/ui/Dialog'
import { TextField } from '@/components/ui/Field'
import { Spinner } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/Toast'
import { useAuth } from '@/features/auth'
import { useNotes } from '@/features/notes'
import { ProfileCard } from '@/features/profile'
import { useProjects, useWorkspaceTasks } from '@/features/projects'
import { formatDate, formatDateTime } from '@/lib/format'
import { InviteLinkPanel } from '../components/InviteLinkPanel'
import type { Member } from '../api'
import {
  useCurrentWorkspace,
  useLeaveWorkspace,
  useMembers,
  useMyWorkspaces,
  useOpenInvitation,
  useRemoveMember,
  useRevokeInvitation,
  useSwitchWorkspace,
  useUpdateWorkspace,
} from '../hooks'

const detailsSchema = z.object({
  name: z.string().trim().min(1, 'Enter a name').max(60),
})

const LIMITS = [2, 3, 4, 5, 6, 8, 10, 12, 16, 20, 30, 50]

/** /settings/workspace — details, members and invitations of the current workspace (ADR 0018). */
export function WorkspaceSettingsPage() {
  const ws = useCurrentWorkspace()
  const { user } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const members = useMembers(ws.workspaceId)
  const myWorkspaces = useMyWorkspaces()
  const switchWorkspace = useSwitchWorkspace()
  const projects = useProjects()
  const workspaceTasks = useWorkspaceTasks()
  const notes = useNotes('')
  const invitation = useOpenInvitation(ws.workspaceId)
  const update = useUpdateWorkspace()
  const revoke = useRevokeInvitation(ws.workspaceId)
  const remove = useRemoveMember(ws.workspaceId)
  const leave = useLeaveWorkspace()
  const [confirmRevoke, setConfirmRevoke] = useState(false)
  const [removing, setRemoving] = useState<Member | null>(null)
  const [confirmLeave, setConfirmLeave] = useState(false)
  const [confirmNameInput, setConfirmNameInput] = useState('')
  const [leaveError, setLeaveError] = useState<string | null>(null)
  const form = useForm<z.infer<typeof detailsSchema>>({
    resolver: zodResolver(detailsSchema),
    values: { name: ws.workspaceName },
  })
  const isOwner = ws.role === 'owner'
  const count = members.data?.length ?? ws.memberCount
  const full = count >= ws.maxMembers
  const onlyMember = count <= 1
  const hasNameChange = (form.watch('name') ?? '').trim() !== ws.workspaceName.trim()

  return (
    <SettingsPageLayout id="ws-title" title="Workspace settings">
      <Card>
        <form
          noValidate
          className="flex flex-col gap-4 sm:flex-row sm:items-end"
          onSubmit={form.handleSubmit((v) =>
            update.mutate(
              { name: v.name },
              { onSuccess: () => toast.show('Workspace settings saved', 'success') },
            ),
          )}
        >
          <div className="flex-1">
            <TextField
              label="Workspace name"
              error={form.formState.errors.name?.message}
              {...form.register('name')}
            />
          </div>
          <Button type="submit" disabled={!hasNameChange} loading={update.isPending}>
            Save
          </Button>
        </form>
        {update.error ? (
          <Alert tone="danger" className="mt-3">
            {update.error.message}
          </Alert>
        ) : null}
      </Card>

      <Card>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <h2 className="text-h2 font-semibold text-text">Members</h2>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-raised px-3 py-0.5 text-body font-semibold text-text">
              <span className="text-primary font-bold">{count}</span>
              <span className="text-muted text-caption font-medium">of</span>
              <span className="font-bold">{ws.maxMembers}</span>
            </span>
          </div>
          {isOwner ? (
            <div className="flex items-center gap-2">
              <span className="text-caption font-medium text-muted whitespace-nowrap">Limit</span>
              <div className="w-32">
                <CustomSelect
                  ariaLabel="Member limit"
                  align="right"
                  value={String(ws.maxMembers)}
                  onChange={(val) =>
                    update.mutate(
                      { maxMembers: Number(val) },
                      { onError: (err) => toast.show(err.message, 'error') },
                    )
                  }
                  options={LIMITS.filter((n) => n >= Math.max(count, 2)).map((n) => ({
                    value: String(n),
                    label: `${n} people`,
                  }))}
                />
              </div>
            </div>
          ) : null}
        </div>
        {members.isPending ? (
          <Spinner label="Loading members" />
        ) : members.error ? (
          <Alert tone="danger">{members.error.message}</Alert>
        ) : (
          <ul className="divide-y divide-hairline" data-testid="member-list">
            {members.data.map((m) => {
              const displayName = m.displayName?.trim() || 'Member'
              const roleLabel = m.role === 'owner' ? 'Owner' : 'Member'
              return (
                <li key={m.userId} className="flex items-center gap-3 py-2.5">
                  <span
                    className="group relative inline-flex shrink-0"
                    title={`${displayName} · ${roleLabel}`}
                  >
                    <Avatar
                      src={m.avatarPath}
                      name={displayName}
                      size="sm"
                      variant="amber"
                      alt={`${displayName} (${roleLabel})`}
                    />
                    <span
                      role="tooltip"
                      className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-1.5 -translate-x-1/2 whitespace-nowrap rounded-lg border border-border bg-surface-raised px-2 py-1 text-caption shadow-md opacity-0 transition-opacity duration-150 group-hover:opacity-100"
                    >
                      <span className="font-medium text-text">{displayName}</span>
                      <span className="text-muted"> · {roleLabel}</span>
                    </span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5 font-medium">
                      <ProfileCard userId={m.userId} label={displayName}>
                        {displayName}
                      </ProfileCard>
                      {m.userId === user?.id ? <span className="text-muted">(you)</span> : null}
                      {m.role === 'owner' ? (
                        <Crown className="size-3.5 text-highlight" aria-label="Owner" />
                      ) : null}
                    </span>
                    <span className="block text-caption text-muted">
                      {m.role === 'owner' ? 'Owner · ' : ''}Joined {formatDate(m.joinedAt)}
                    </span>
                  </span>
                  {isOwner && m.userId !== user?.id ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={<UserMinus className="size-4" aria-hidden />}
                      aria-label={`Remove ${displayName}`}
                      onClick={() => setRemoving(m)}
                    >
                      Remove
                    </Button>
                  ) : null}
                </li>
              )
            })}
          </ul>
        )}
      </Card>

      {!members.isPending && !full ? (
        <Card>
          <h2 className="mb-2 text-h3 font-semibold">Invite people</h2>
          {invitation.data ? (
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-[14px] bg-hairline px-4 py-3 text-body-sm">
              <span>
                An invite link is active until {formatDateTime(invitation.data.expiresAt)}.
              </span>
              <Button size="sm" variant="secondary" onClick={() => setConfirmRevoke(true)}>
                Turn off link
              </Button>
            </div>
          ) : null}
          <p className="mb-3 text-body-sm text-muted">
            Anyone with the link can join until the workspace is full or the link expires after 7
            days. Creating a new link turns off the old one.
          </p>
          <InviteLinkPanel workspaceId={ws.workspaceId} />
        </Card>
      ) : !members.isPending ? (
        <Card>
          <p className="text-body-sm text-muted">
            This workspace is full ({ws.maxMembers} people).
            {isOwner ? ' Raise the member limit above to invite more.' : ''}
          </p>
        </Card>
      ) : null}

      {/* Danger zone */}
      <Card className="border-danger/35" data-testid="workspace-danger-zone">
        <p className="mb-2 text-caption font-semibold tracking-wider text-danger uppercase">
          Danger zone
        </p>
        <h2 className="mb-1 text-h3 font-semibold text-text">
          {onlyMember ? 'Delete workspace' : 'Leave workspace'}
        </h2>
        <p className="mb-4 text-body-sm text-muted">
          {onlyMember
            ? 'You are the only member, so this permanently deletes the workspace and everything in it: projects, tasks, notes, chats and files. This cannot be undone.'
            : isOwner
              ? 'Transfer ownership to another member before leaving.'
              : 'You will lose access to this workspace. Your tasks assigned here will be unassigned.'}
        </p>
        {onlyMember ? (
          <Button
            variant="danger-outline"
            icon={<Trash2 className="size-4" aria-hidden />}
            onClick={() => {
              setConfirmNameInput('')
              setLeaveError(null)
              setConfirmLeave(true)
            }}
            data-testid="danger-action-btn"
          >
            Delete workspace
          </Button>
        ) : isOwner ? (
          <Button
            variant="danger-outline"
            icon={<LogOut className="size-4" aria-hidden />}
            disabled
            data-testid="danger-action-btn"
          >
            Leave workspace
          </Button>
        ) : (
          <Button
            variant="danger-outline"
            icon={<LogOut className="size-4" aria-hidden />}
            onClick={() => {
              setLeaveError(null)
              setConfirmLeave(true)
            }}
            data-testid="danger-action-btn"
          >
            Leave workspace
          </Button>
        )}
      </Card>

      <Dialog
        open={confirmRevoke}
        onOpenChange={setConfirmRevoke}
        title="Turn off the invite link?"
        description="Anyone who has the link will no longer be able to join. You can create a new one at any time."
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmRevoke(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={revoke.isPending}
              onClick={() =>
                revoke.mutate(undefined, {
                  onSuccess: () => {
                    setConfirmRevoke(false)
                    toast.show('Invite link turned off', 'success')
                  },
                })
              }
            >
              Turn off
            </Button>
          </>
        }
      />
      <Dialog
        open={removing !== null}
        onOpenChange={(o) => (o ? null : setRemoving(null))}
        title={`Remove ${removing?.displayName ?? ''}?`}
        description="They lose access to this workspace at once. Their open tasks become unassigned."
        footer={
          <>
            <Button variant="secondary" onClick={() => setRemoving(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={remove.isPending}
              onClick={() =>
                removing &&
                remove.mutate(removing.userId, {
                  onSuccess: () => {
                    toast.show(`${removing.displayName} was removed`, 'success')
                    setRemoving(null)
                  },
                  onError: (e) => toast.show(e.message, 'error'),
                })
              }
            >
              Remove
            </Button>
          </>
        }
      />
      <Dialog
        open={confirmLeave}
        onOpenChange={(o) => {
          setConfirmLeave(o)
          if (!o) {
            setConfirmNameInput('')
            setLeaveError(null)
          }
        }}
        title={onlyMember ? 'Delete workspace' : 'Leave workspace'}
        description={
          onlyMember
            ? `This will permanently delete "${ws.workspaceName}" and cannot be undone.`
            : `You will lose access to "${ws.workspaceName}". Your tasks assigned here will be unassigned.`
        }
        footer={
          <>
            <Button
              variant="secondary"
              autoFocus
              onClick={() => {
                setConfirmLeave(false)
                setConfirmNameInput('')
                setLeaveError(null)
              }}
            >
              Cancel
            </Button>
            <Button
              variant="danger-outline"
              loading={leave.isPending}
              disabled={onlyMember && confirmNameInput !== ws.workspaceName}
              data-testid="confirm-danger-action-btn"
              onClick={() => {
                setLeaveError(null)
                const deletedWsId = ws.workspaceId
                const deletedWsName = ws.workspaceName
                const remaining = (myWorkspaces.data ?? []).filter(
                  (w) => w.workspaceId !== deletedWsId,
                )
                leave.mutate(deletedWsId, {
                  onSuccess: () => {
                    setConfirmLeave(false)
                    setConfirmNameInput('')
                    toast.show(
                      onlyMember ? 'Workspace deleted' : `You left ${deletedWsName}`,
                      'success',
                    )
                    const nextWs = remaining[0]
                    if (nextWs) {
                      void switchWorkspace(nextWs.workspaceId, '/')
                      void navigate('/', { replace: true })
                    } else {
                      void navigate('/workspaces/new', { replace: true })
                    }
                  },
                  onError: (e) => {
                    setLeaveError(e.message || "Couldn't complete that request.")
                  },
                })
              }}
            >
              {onlyMember ? 'Delete workspace' : 'Leave workspace'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {onlyMember ? (
            <>
              <div className="rounded-xl border border-hairline bg-surface-raised/60 px-3.5 py-2.5 text-body-sm text-muted">
                <span className="font-medium text-text">{ws.workspaceName}</span> currently has{' '}
                <span className="font-medium text-text">
                  {projects.data?.length ?? 0}{' '}
                  {(projects.data?.length ?? 0) === 1 ? 'project' : 'projects'},{' '}
                  {workspaceTasks.data?.length ?? 0}{' '}
                  {(workspaceTasks.data?.length ?? 0) === 1 ? 'task' : 'tasks'},{' '}
                  {notes.data?.length ?? 0} {(notes.data?.length ?? 0) === 1 ? 'note' : 'notes'}
                </span>
                .
              </div>
              <TextField
                label={`Type "${ws.workspaceName}" to confirm`}
                value={confirmNameInput}
                onChange={(e) => setConfirmNameInput(e.target.value)}
                placeholder={ws.workspaceName}
                autoComplete="off"
                data-testid="delete-workspace-confirm-input"
              />
            </>
          ) : null}
          {leaveError ? (
            <Alert tone="danger">
              {leaveError}{' '}
              <button
                type="button"
                className="underline"
                onClick={() => {
                  setLeaveError(null)
                  leave.mutate(ws.workspaceId)
                }}
              >
                Retry
              </button>
            </Alert>
          ) : null}
        </div>
      </Dialog>
    </SettingsPageLayout>
  )
}

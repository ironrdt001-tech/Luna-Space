import { BellRing, Check, Clock, ExternalLink, ListChecks, Plus, Trash2, Users } from 'lucide-react'
import { useState } from 'react'
import { Dialog } from '@/components/ui/Dialog'
import { useToast } from '@/components/ui/Toast'
import { useCurrentWorkspace, useMembers } from '@/features/workspace'
import { daysBetween, formatDateOnly, isDateOnly, todayIn } from '@/lib/dates'
import {
  useAddTeamTask,
  useAssignTeamTask,
  useChecklistItems,
  useDeleteTeamTask,
  useToggleChecklistItem,
  useTrigger24hDeadlineNudge,
  type RadarHackathonRow,
  type TeamHackathonRow,
} from './radarTeamData'

interface TeamWorkspaceDrawerProps {
  hackathon: RadarHackathonRow | null
  teamHackathon: TeamHackathonRow | null
  onClose: () => void
}

function getCountdownInfo(endDate: string): { label: string; urgent: boolean } {
  const dateOnly = endDate.slice(0, 10)
  if (!isDateOnly(dateOnly)) {
    return { label: endDate, urgent: false }
  }
  const today = todayIn('Asia/Kolkata')
  const diff = daysBetween(today, dateOnly)
  if (diff < 0) return { label: 'Closed', urgent: true }
  if (diff === 0) return { label: 'Closes today (< 24h)', urgent: true }
  if (diff === 1) return { label: 'Closes in 24h', urgent: true }
  return { label: `${diff} days left · ${formatDateOnly(dateOnly)}`, urgent: false }
}

export function TeamWorkspaceDrawer({
  hackathon,
  teamHackathon,
  onClose,
}: TeamWorkspaceDrawerProps) {
  const workspace = useCurrentWorkspace()
  const membersQuery = useMembers(workspace?.workspaceId)
  const itemsQuery = useChecklistItems(teamHackathon?.id)
  const toggleItem = useToggleChecklistItem(teamHackathon?.id)
  const addTask = useAddTeamTask(teamHackathon?.id)
  const assignTask = useAssignTeamTask(teamHackathon?.id)
  const deleteTask = useDeleteTeamTask(teamHackathon?.id)
  const triggerNudge = useTrigger24hDeadlineNudge()
  const toast = useToast()

  const [newTaskTitle, setNewTaskTitle] = useState('')
  const [newTaskAssignee, setNewTaskAssignee] = useState('')

  const items = itemsQuery.data ?? []
  const submissionItems = items.filter((i) => i.category === 'submission')
  const teamTasks = items.filter((i) => i.category === 'task')
  const doneCount = submissionItems.filter((i) => i.is_done).length
  const totalSubmissions = submissionItems.length
  const progressPct = totalSubmissions > 0 ? Math.round((doneCount / totalSubmissions) * 100) : 0
  const members = membersQuery.data ?? []

  const open = Boolean(hackathon && teamHackathon)
  const countdown = hackathon ? getCountdownInfo(hackathon.end_date) : null

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = newTaskTitle.trim()
    if (!trimmed) return
    addTask.mutate(
      { title: trimmed, assignedTo: newTaskAssignee || null },
      {
        onSuccess: () => {
          setNewTaskTitle('')
          setNewTaskAssignee('')
        },
        onError: (err) => toast.show(err.message, 'error'),
      },
    )
  }

  const handleTriggerNudge = () => {
    if (!hackathon) return
    triggerNudge.mutate(
      { hackathon, items },
      {
        onSuccess: (res) => {
          toast.show(`24h deadline alert sent: ${res.title}`, 'success')
        },
        onError: (err) => toast.show(err.message, 'error'),
      },
    )
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
      title={hackathon?.title ?? 'Team Workspace'}
      description={
        hackathon
          ? `${hackathon.organizer} · ${hackathon.mode}${hackathon.city ? ` · ${hackathon.city}` : ''}`
          : undefined
      }
    >
      {hackathon && teamHackathon ? (
        <div className="space-y-5">
          {/* Countdown + External Link */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            {countdown ? (
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${
                  countdown.urgent
                    ? 'border-warning/40 bg-warning/15 text-warning'
                    : 'border-border bg-surface-muted text-muted'
                }`}
              >
                <Clock className="h-3.5 w-3.5" aria-hidden />
                {countdown.label}
              </span>
            ) : null}

            {hackathon.url ? (
              <a
                href={hackathon.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
              >
                Open hackathon page
                <ExternalLink className="h-3 w-3" aria-hidden />
              </a>
            ) : null}
          </div>

          {/* Submission Checklist */}
          <section className="rounded-xl border border-border bg-surface-muted/40 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ListChecks className="h-4 w-4 text-primary" aria-hidden />
                <h3 className="text-sm font-semibold text-text">Submission Checklist</h3>
              </div>
              <span className="text-xs font-semibold tabular-nums text-muted">
                {doneCount}/{totalSubmissions} ready
              </span>
            </div>

            <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
              <div
                className="h-full rounded-full bg-primary transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>

            <ul className="mt-3 space-y-2">
              {submissionItems.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => toggleItem.mutate({ id: item.id, isDone: !item.is_done })}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition hover:bg-surface-muted/60 cursor-pointer"
                  >
                    <span
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition ${
                        item.is_done
                          ? 'border-primary bg-primary text-primary-fg'
                          : 'border-border bg-surface'
                      }`}
                    >
                      {item.is_done ? <Check className="h-3 w-3" strokeWidth={3} /> : null}
                    </span>
                    <span
                      className={`text-sm ${
                        item.is_done ? 'text-muted line-through' : 'text-text'
                      }`}
                    >
                      {item.title}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>

          {/* Custom Team Tasks */}
          <section className="rounded-xl border border-border bg-surface-muted/40 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-muted" aria-hidden />
                <h3 className="text-sm font-semibold text-text">Team Tasks</h3>
              </div>
              <span className="text-xs text-muted">{teamTasks.length} tasks</span>
            </div>

            {teamTasks.length > 0 ? (
              <ul className="mt-3 space-y-2">
                {teamTasks.map((task) => (
                  <li
                    key={task.id}
                    className="flex items-center justify-between gap-2 rounded-lg bg-surface/60 px-2.5 py-1.5"
                  >
                    <button
                      type="button"
                      onClick={() => toggleItem.mutate({ id: task.id, isDone: !task.is_done })}
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-left cursor-pointer"
                    >
                      <span
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition ${
                          task.is_done
                            ? 'border-primary bg-primary text-primary-fg'
                            : 'border-border bg-surface'
                        }`}
                      >
                        {task.is_done ? <Check className="h-3 w-3" strokeWidth={3} /> : null}
                      </span>
                      <span
                        className={`truncate text-sm ${
                          task.is_done ? 'text-muted line-through' : 'text-text'
                        }`}
                      >
                        {task.title}
                      </span>
                    </button>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <select
                        aria-label={`Assign ${task.title}`}
                        value={task.assigned_to ?? ''}
                        onChange={(e) =>
                          assignTask.mutate({
                            id: task.id,
                            assignedTo: e.target.value || null,
                          })
                        }
                        className="rounded-md border border-border bg-surface px-1.5 py-0.5 text-[11px] text-muted focus:outline-none focus:ring-1 focus:ring-primary"
                      >
                        <option value="">Unassigned</option>
                        {members.map((m) => (
                          <option key={m.userId} value={m.userId}>
                            {m.displayName}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        onClick={() => deleteTask.mutate(task.id)}
                        aria-label={`Delete ${task.title}`}
                        className="rounded p-1 text-muted hover:bg-surface-muted hover:text-danger transition cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2.5 text-xs text-muted">
                No custom team tasks yet. Add one below for Alex or Sam.
              </p>
            )}

            <form onSubmit={handleAddTask} className="mt-3 flex flex-wrap gap-2">
              <input
                type="text"
                value={newTaskTitle}
                onChange={(e) => setNewTaskTitle(e.target.value)}
                placeholder="Add a team task (e.g. Build pitch slides)"
                className="min-w-0 flex-1 rounded-lg border border-border bg-surface px-3 py-1.5 text-sm text-text placeholder:text-muted focus:border-primary focus:outline-none"
              />
              <select
                aria-label="Assignee"
                value={newTaskAssignee}
                onChange={(e) => setNewTaskAssignee(e.target.value)}
                className="rounded-lg border border-border bg-surface px-2 py-1.5 text-xs text-muted focus:border-primary focus:outline-none"
              >
                <option value="">Assign</option>
                {members.map((m) => (
                  <option key={m.userId} value={m.userId}>
                    {m.displayName}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={!newTaskTitle.trim() || addTask.isPending}
                className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-fg hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden />
                Add
              </button>
            </form>
          </section>

          {/* Temporary Test 24h Deadline Nudge button */}
          <div className="flex items-center justify-between gap-3 border-t border-border pt-3">
            <span className="text-[11px] text-muted">
              Simulates the hourly 24h cron check for unchecked items
            </span>
            <button
              type="button"
              onClick={handleTriggerNudge}
              disabled={triggerNudge.isPending}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-warning/40 bg-warning/15 px-3 py-1.5 text-xs font-semibold text-warning hover:bg-warning/25 transition cursor-pointer disabled:opacity-50"
            >
              <BellRing className="h-3.5 w-3.5" aria-hidden />
              {triggerNudge.isPending ? 'Sending...' : 'Test 24h Deadline Nudge'}
            </button>
          </div>
        </div>
      ) : null}
    </Dialog>
  )
}

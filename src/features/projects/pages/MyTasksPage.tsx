import { useQueryClient } from '@tanstack/react-query'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useCallback, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { EmptyState } from '@/components/patterns/EmptyState'
import { PageHeader } from '@/components/patterns/PageHeader'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Alert } from '@/components/ui/Card'
import { Dialog } from '@/components/ui/Dialog'
import { SelectField, TextField } from '@/components/ui/Field'
import { PageSpinner } from '@/components/ui/Spinner'
import { TaskCheckbox } from '@/components/ui/TaskCheckbox'
import { useToast } from '@/components/ui/Toast'
import { useAuth } from '@/features/auth'
import { useViewerTimeZone } from '@/features/profile'
import { useCurrentWorkspace } from '@/features/workspace'
import { celebrate, useCompletionSounds } from '@/lib/celebrate'
import { formatDateOnly } from '@/lib/dates'
import { toAppError } from '@/lib/errors'
import { createTask, updateTask, type MyTask } from '../api'
import { PRIORITY_LABELS, PRIORITY_TONES, STATUS_LABELS, type TaskPriority } from '../constants'
import {
  projectKeys,
  useCreateProject,
  useMyCompletedTasks,
  useMyTasks,
  useProjects,
} from '../hooks'
import { dueInDays } from '../model'

type Group = 'overdue' | 'today' | 'week' | 'later' | 'none'
const GROUP_LABELS: Record<Group, string> = {
  overdue: 'Overdue',
  today: 'Today',
  week: 'Next 7 days',
  later: 'Later',
  none: 'No due date',
}

const pendingTaskTimers = new Map<string, number>()

/** /tasks — every open task assigned to me, grouped by due date (FR-PRJ-06). */
export function MyTasksPage() {
  const { user } = useAuth()
  const tasks = useMyTasks()
  const completedTasks = useMyCompletedTasks()
  const tz = useViewerTimeZone()
  const qc = useQueryClient()
  const toast = useToast()
  const reducedMotion = useReducedMotion()
  const { enabled: soundsEnabled } = useCompletionSounds(user?.id)

  const [params, setParams] = useSearchParams()
  const [creating, setCreating] = useState(() => params.get('new') === 'task')
  const [completingIds, setCompletingIds] = useState<Record<string, boolean>>({})
  const [completedExpanded, setCompletedExpanded] = useState(false)

  const handleOpenChange = (open: boolean) => {
    setCreating(open)
    if (!open && params.get('new') === 'task') {
      const next = new URLSearchParams(params)
      next.delete('new')
      setParams(next, { replace: true })
    }
  }

  const commitTaskStatus = useCallback(
    async (task: MyTask, nextDone: boolean) => {
      const openKey = projectKeys.myTasks()
      const doneKey = projectKeys.myCompletedTasks()
      const prevOpen = qc.getQueryData<MyTask[]>(openKey)
      const prevDone = qc.getQueryData<MyTask[]>(doneKey)
      const nowIso = new Date().toISOString()

      // Optimistic update across open + completed lists
      if (nextDone) {
        const updatedTask: MyTask = { ...task, status: 'done', completed_at: nowIso }
        qc.setQueryData<MyTask[]>(openKey, (list) => (list ?? []).filter((t) => t.id !== task.id))
        qc.setQueryData<MyTask[]>(doneKey, (list) => [
          updatedTask,
          ...(list ?? []).filter((t) => t.id !== task.id),
        ])
      } else {
        const restoredTask: MyTask = { ...task, status: 'todo', completed_at: null }
        qc.setQueryData<MyTask[]>(doneKey, (list) => (list ?? []).filter((t) => t.id !== task.id))
        qc.setQueryData<MyTask[]>(openKey, (list) => [
          restoredTask,
          ...(list ?? []).filter((t) => t.id !== task.id),
        ])
      }

      try {
        await updateTask(task.id, {
          status: nextDone ? 'done' : 'todo',
          completed_at: nextDone ? nowIso : null,
        })
        await qc.invalidateQueries({ queryKey: projectKeys.all })
      } catch (err) {
        // Roll back on failure
        if (prevOpen !== undefined) qc.setQueryData(openKey, prevOpen)
        if (prevDone !== undefined) qc.setQueryData(doneKey, prevDone)
        toast.show(toAppError(err).message || "Couldn't update task.", 'error')
      }
    },
    [qc, toast],
  )

  const handleToggleOpenTask = (
    task: MyTask,
    nextChecked: boolean,
    originEl: HTMLButtonElement | null,
  ) => {
    if (!nextChecked) {
      // User un-checked during the 900ms animation window -> cancel pending commit
      const timer = pendingTaskTimers.get(task.id)
      if (timer) {
        window.clearTimeout(timer)
        pendingTaskTimers.delete(task.id)
      }
      setCompletingIds((prev) => {
        const next = { ...prev }
        delete next[task.id]
        return next
      })
      return
    }

    if (completingIds[task.id]) return

    const openList = tasks.data ?? []
    const remainingOpenCount = openList.filter(
      (t) => t.id !== task.id && !completingIds[t.id],
    ).length
    const isLastOpen = remainingOpenCount === 0

    celebrate({
      originEl,
      allClear: isLastOpen,
      soundEnabled: soundsEnabled,
    })

    setCompletingIds((prev) => ({ ...prev, [task.id]: true }))

    const delayMs = reducedMotion ? 220 : 900
    const timerId = window.setTimeout(() => {
      pendingTaskTimers.delete(task.id)
      setCompletingIds((prev) => {
        const next = { ...prev }
        delete next[task.id]
        return next
      })
      void commitTaskStatus(task, true)
      toast.show('Task completed.', 'success', {
        duration: 5000,
        action: {
          label: 'Undo',
          onClick: () => {
            void commitTaskStatus(task, false)
          },
        },
      })
    }, delayMs)
    pendingTaskTimers.set(task.id, timerId)
  }

  const handleRestoreCompleted = useCallback(
    (task: MyTask) => {
      // Un-checking restores without confetti or sound
      void commitTaskStatus(task, false)
    },
    [commitTaskStatus],
  )

  const groupOf = (t: MyTask): Group => {
    if (!t.due_date) return 'none'
    const d = dueInDays(t.due_date, tz)
    return d < 0 ? 'overdue' : d === 0 ? 'today' : d <= 7 ? 'week' : 'later'
  }

  const openRows = tasks.data ?? []
  const doneRows = completedTasks.data ?? []
  const hasNoTasksAtAll =
    !tasks.isPending && !tasks.error && openRows.length === 0 && doneRows.length === 0
  const isAllClear =
    !tasks.isPending && !tasks.error && openRows.length === 0 && doneRows.length > 0

  return (
    <section aria-labelledby="my-tasks-title" className="space-y-4">
      <PageHeader
        id="my-tasks-title"
        title="My tasks"
        isEmpty={hasNoTasksAtAll}
        createAction={{ label: 'New task', onClick: () => setCreating(true) }}
      />

      {tasks.isPending ? (
        <PageSpinner label="Loading your tasks" />
      ) : tasks.error ? (
        <Alert tone="danger">
          Couldn&apos;t load your tasks.{' '}
          <button type="button" className="underline" onClick={() => tasks.refetch()}>
            Retry
          </button>
        </Alert>
      ) : hasNoTasksAtAll ? (
        <EmptyState
          title="Nothing assigned to you yet."
          primaryAction={<Button onClick={() => setCreating(true)}>Create your first task</Button>}
        >
          Tasks assigned to you show up here. Add one to get started.
        </EmptyState>
      ) : (
        <div className="space-y-5">
          {isAllClear ? (
            <div
              data-testid="my-tasks-all-clear"
              className="panel flex flex-wrap items-center justify-between gap-3 px-5 py-4"
            >
              <p className="text-body-sm text-muted">All clear. Nothing left to do.</p>
            </div>
          ) : (
            (Object.keys(GROUP_LABELS) as Group[]).map((g) => {
              const items = openRows.filter((t) => groupOf(t) === g)
              if (items.length === 0) return null
              return (
                <section key={g} aria-label={GROUP_LABELS[g]} className="space-y-2">
                  <h2 className={`eyebrow ${g === 'overdue' ? 'text-danger' : ''}`}>
                    {GROUP_LABELS[g]} · {items.length}
                  </h2>
                  <ul
                    className="panel divide-y divide-hairline overflow-hidden p-0"
                    data-testid={`my-tasks-${g}`}
                  >
                    <AnimatePresence initial={false}>
                      {items.map((t) => {
                        const isCompleting = Boolean(completingIds[t.id])
                        return (
                          <motion.li
                            key={t.id}
                            layout={!reducedMotion}
                            initial={reducedMotion ? false : { opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            exit={
                              reducedMotion
                                ? { opacity: 0, transition: { duration: 0.12 } }
                                : { opacity: 0, height: 0, transition: { duration: 0.24 } }
                            }
                            className={`overflow-hidden ${isCompleting ? 'task-row-sweep' : ''}`}
                          >
                            <div className="flex items-center gap-1 px-4 py-1.5 transition-colors hover:bg-hairline">
                              <TaskCheckbox
                                checked={isCompleting}
                                taskTitle={t.title}
                                onToggle={(next, el) => handleToggleOpenTask(t, next, el)}
                              />
                              <Link
                                to={`/projects/${t.project_id}/board?task=${t.id}`}
                                className="flex min-w-0 flex-1 flex-wrap items-center gap-2 py-1.5"
                              >
                                <span className="min-w-0 flex-1 text-body-sm">
                                  <span
                                    className={`transition-colors duration-200 ${
                                      isCompleting ? 'task-strike-line text-muted' : 'text-text'
                                    }`}
                                  >
                                    {t.title}
                                  </span>
                                  <span className="block text-caption text-muted">
                                    {t.project?.name ?? 'Project'} · {STATUS_LABELS[t.status]}
                                  </span>
                                </span>
                                {t.priority === 'high' || t.priority === 'urgent' ? (
                                  <Badge tone={PRIORITY_TONES[t.priority]}>
                                    {PRIORITY_LABELS[t.priority]}
                                  </Badge>
                                ) : null}
                                {t.due_date ? <Badge>{formatDateOnly(t.due_date)}</Badge> : null}
                              </Link>
                            </div>
                          </motion.li>
                        )
                      })}
                    </AnimatePresence>
                  </ul>
                </section>
              )
            })
          )}

          {/* Collapsed "Completed · N" group at the bottom */}
          {doneRows.length > 0 ? (
            <section
              aria-label="Completed tasks"
              className="space-y-2"
              data-testid="my-tasks-completed-section"
            >
              <button
                type="button"
                onClick={() => setCompletedExpanded((v) => !v)}
                aria-expanded={completedExpanded}
                data-testid="my-tasks-completed-toggle"
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-1 text-caption font-medium text-muted transition-colors hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-btn-primary cursor-pointer"
              >
                {completedExpanded ? (
                  <ChevronDown className="size-3.5" aria-hidden />
                ) : (
                  <ChevronRight className="size-3.5" aria-hidden />
                )}
                <span className="eyebrow">Completed · {doneRows.length}</span>
              </button>

              <AnimatePresence initial={false}>
                {completedExpanded ? (
                  <motion.div
                    key="completed-list"
                    initial={reducedMotion ? false : { opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={
                      reducedMotion
                        ? { opacity: 0, transition: { duration: 0.1 } }
                        : { opacity: 0, height: 0, transition: { duration: 0.2 } }
                    }
                    className="overflow-hidden"
                  >
                    <ul
                      className="panel divide-y divide-hairline overflow-hidden p-0"
                      data-testid="my-tasks-completed-list"
                    >
                      {doneRows.map((t) => (
                        <li key={t.id}>
                          <div className="flex items-center gap-1 px-4 py-1.5 transition-colors hover:bg-hairline">
                            <TaskCheckbox
                              checked
                              taskTitle={t.title}
                              onToggle={() => handleRestoreCompleted(t)}
                            />
                            <Link
                              to={`/projects/${t.project_id}/board?task=${t.id}`}
                              className="flex min-w-0 flex-1 flex-wrap items-center gap-2 py-1.5"
                            >
                              <span className="min-w-0 flex-1 text-body-sm">
                                <span className="text-muted line-through">{t.title}</span>
                                <span className="block text-caption text-muted">
                                  {t.project?.name ?? 'Project'} · Done
                                </span>
                              </span>
                            </Link>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </section>
          ) : null}
        </div>
      )}

      <CreateTaskDialog open={creating} onOpenChange={handleOpenChange} />
    </section>
  )
}

function CreateTaskDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { user } = useAuth()
  const { workspaceId } = useCurrentWorkspace()
  const projects = useProjects()
  const createProject = useCreateProject()
  const qc = useQueryClient()
  const toast = useToast()

  const activeProjects = (projects.data ?? []).filter(
    (p) => p.stage !== 'archived' && p.stage !== 'completed',
  )
  const hasProjects = activeProjects.length > 0

  const [title, setTitle] = useState('')
  const [selectedProjectId, setSelectedProjectId] = useState('')
  const [newProjectName, setNewProjectName] = useState('Personal')
  const [dueDate, setDueDate] = useState('')
  const [priority, setPriority] = useState<TaskPriority>('medium')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const resolvedProjectId =
    selectedProjectId && activeProjects.some((p) => p.id === selectedProjectId)
      ? selectedProjectId
      : (activeProjects[0]?.id ?? '')

  const reset = () => {
    setTitle('')
    setDueDate('')
    setPriority('medium')
    setNewProjectName('Personal')
    setError(null)
  }

  const handleClose = (nextOpen: boolean) => {
    if (!nextOpen) reset()
    onOpenChange(nextOpen)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const cleanTitle = title.trim()
    if (!cleanTitle) {
      setError('Enter a task title.')
      return
    }
    if (!user) return

    setError(null)
    setSubmitting(true)
    try {
      let targetProjectId = resolvedProjectId
      if (!targetProjectId) {
        const projName = newProjectName.trim() || 'Personal'
        targetProjectId = await createProject.mutateAsync({
          name: projName,
          category: 'other',
          stage: 'planning',
          summary: '',
          visibility: 'shared',
        })
      }

      await createTask({
        workspaceId,
        ownerId: user.id,
        projectId: targetProjectId,
        title: cleanTitle,
        status: 'todo',
        priority,
        assigneeId: user.id,
        dueDate: dueDate || null,
        position: Date.now(),
        clientId: crypto.randomUUID(),
      })

      await Promise.all([
        qc.invalidateQueries({ queryKey: projectKeys.all }),
        qc.invalidateQueries({ queryKey: ['calendar'] }),
      ])
      toast.show('Task added', 'success')
      handleClose(false)
    } catch (err) {
      setError(toAppError(err).message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleClose} title="New task">
      <form className="space-y-4" onSubmit={(e) => void handleSubmit(e)}>
        {error ? <Alert tone="danger">{error}</Alert> : null}

        <TextField
          label="Task"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g. Finish demo slides"
          maxLength={140}
          autoFocus
        />

        {hasProjects ? (
          <SelectField
            label="Project"
            value={resolvedProjectId}
            onChange={(e) => setSelectedProjectId(e.target.value)}
            options={activeProjects.map((p) => ({ value: p.id, label: p.name }))}
          />
        ) : (
          <TextField
            label="Project"
            value={newProjectName}
            onChange={(e) => setNewProjectName(e.target.value)}
            placeholder="Personal"
            maxLength={80}
            hint="Tasks belong to a project. We'll create this project automatically."
          />
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <TextField
            label="Due date"
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
          />
          <SelectField
            label="Priority"
            value={priority}
            onChange={(e) => setPriority(e.target.value as TaskPriority)}
            options={(Object.keys(PRIORITY_LABELS) as TaskPriority[]).map((p) => ({
              value: p,
              label: PRIORITY_LABELS[p],
            }))}
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" onClick={() => handleClose(false)}>
            Cancel
          </Button>
          <Button type="submit" loading={submitting}>
            Add task
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

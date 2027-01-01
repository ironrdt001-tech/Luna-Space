import { useQueryClient } from '@tanstack/react-query'
import { ArrowRight, Check, ChevronDown, Plus } from 'lucide-react'
import { motion, useReducedMotion } from 'motion/react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router'
import { Avatar } from '@/components/ui/Avatar'
import { Button } from '@/components/ui/Button'
import { SkeletonList } from '@/components/ui/Skeleton'
import { useMenuMotion } from '@/components/ui/staggered-variants'
import { TaskCheckbox } from '@/components/ui/TaskCheckbox'
import { useToast } from '@/components/ui/Toast'
import { useViewerTimeZone } from '@/features/profile'
import {
  useCreateTask,
  useProjects,
  useUpdateTask,
  useWorkspaceTasks,
} from '@/features/projects'
import { useCurrentWorkspace, useMembers } from '@/features/workspace'
import { celebrate, useCompletionSounds } from '@/lib/celebrate'
import { formatDateOnly, todayIn } from '@/lib/dates'

type Task = NonNullable<ReturnType<typeof useWorkspaceTasks>['data']>[number]
type Project = NonNullable<ReturnType<typeof useProjects>['data']>[number]

const ALL_VALUE = '__all__'

function filterStorageKey(userId: string | undefined, workspaceId: string): string {
  return `luna.home.tasks.filter.v1.${userId ?? 'anon'}.${workspaceId}`
}

function readStoredFilter(userId: string | undefined, workspaceId: string): string {
  try {
    return localStorage.getItem(filterStorageKey(userId, workspaceId)) || ALL_VALUE
  } catch {
    return ALL_VALUE
  }
}

function writeStoredFilter(userId: string | undefined, workspaceId: string, value: string) {
  try {
    localStorage.setItem(filterStorageKey(userId, workspaceId), value)
  } catch {
    // Ignore storage errors
  }
}

function addDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number)
  return new Date(Date.UTC(y!, (m ?? 1) - 1, (d ?? 1) + days)).toISOString().slice(0, 10)
}

function taskActivityMs(t: Task): number {
  const c = Date.parse(t.created_at) || 0
  const u = Date.parse(t.updated_at) || 0
  const d = t.completed_at ? Date.parse(t.completed_at) || 0 : 0
  return Math.max(c, u, d)
}

function dueBucket(dueDate: string | null, today: string): 0 | 1 | 2 | 3 {
  if (!dueDate) return 3
  if (dueDate < today) return 0
  if (dueDate === today) return 1
  return 2
}

function formatDueLabel(dueDate: string | null, today: string): { text: string; overdue: boolean } {
  if (!dueDate) return { text: '', overdue: false }
  if (dueDate < today) return { text: 'Overdue', overdue: true }
  if (dueDate === today) return { text: 'Today', overdue: false }
  const tomorrow = addDaysIso(today, 1)
  if (dueDate === tomorrow) return { text: 'Tomorrow', overdue: false }
  const weekEnd = addDaysIso(today, 6)
  if (dueDate <= weekEnd) {
    return {
      text: formatDateOnly(dueDate, { weekday: true }).split(',')[0] ?? dueDate,
      overdue: false,
    }
  }
  return { text: formatDateOnly(dueDate).replace(/ \d{4}$/, ''), overdue: false }
}

/**
 * Home "My tasks" card with inline neutral project pill dropdown ("Personal ▾" / "All ▾"),
 * per-user/workspace persistence, shared TaskCheckbox + celebrate(), and inline Add a task.
 */
export function MyTasksHomeCard({
  mine,
  userId,
}: {
  mine: boolean
  userId: string | undefined
}) {
  const projects = useProjects()
  const allTasks = useWorkspaceTasks()
  const ws = useCurrentWorkspace()
  const members = useMembers(ws.workspaceId)
  const tz = useViewerTimeZone()
  const today = todayIn(tz)
  const toast = useToast()
  const qc = useQueryClient()
  const reducedMotion = useReducedMotion()
  const { enabled: soundsEnabled } = useCompletionSounds(userId)

  const storageKey = filterStorageKey(userId, ws.workspaceId)
  const [selectedByKey, setSelectedByKey] = useState<Record<string, string>>(() => ({
    [storageKey]: readStoredFilter(userId, ws.workspaceId),
  }))
  const rawSelected = selectedByKey[storageKey] ?? readStoredFilter(userId, ws.workspaceId)

  const [switcherOpen, setSwitcherOpen] = useState(false)
  const [menuPos, setMenuPos] = useState<{
    top?: number
    bottom?: number
    left: number
    flipped: boolean
  } | null>(null)
  const [fadingIds, setFadingIds] = useState<Record<string, 'checking' | 'fading'>>({})
  const [addingInline, setAddingInline] = useState(false)
  const [newTaskTitle, setNewTaskTitle] = useState('')
  const [inlineProjectId, setInlineProjectId] = useState('')
  const [crossfadeKey, setCrossfadeKey] = useState(0)

  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const inlineInputRef = useRef<HTMLInputElement>(null)

  const memberMap = useMemo(() => {
    const map = new Map<string, { displayName: string; avatarPath: string | null }>()
    for (const m of members.data ?? []) {
      map.set(m.userId, { displayName: m.displayName, avatarPath: m.avatarPath })
    }
    return map
  }, [members.data])

  const projectStats = useMemo(() => {
    const tasksByProject = new Map<string, Task[]>()
    for (const t of allTasks.data ?? []) {
      if (!t.project_id || t.deleted_at) continue
      const list = tasksByProject.get(t.project_id) ?? []
      list.push(t)
      tasksByProject.set(t.project_id, list)
    }

    const activeProjects = (projects.data ?? []).filter((p) => p.stage !== 'archived')
    const enriched = activeProjects.map((p) => {
      const pTasks = tasksByProject.get(p.id) ?? []
      const latestTaskMs = pTasks.reduce((max, t) => Math.max(max, taskActivityMs(t)), 0)
      const latestMs = Math.max(latestTaskMs, Date.parse(p.updated_at) || 0)
      const visibleScoped = pTasks.filter((t) => !mine || t.assignee_id === userId)
      const openTasks = visibleScoped.filter((t) => t.status !== 'done')
      return {
        project: p,
        tasks: pTasks,
        latestMs,
        openCount: openTasks.length,
      }
    })

    const byActivity = [...enriched].sort((a, b) => b.latestMs - a.latestMs)
    const byId = new Map(enriched.map((e) => [e.project.id, e]))
    const totalOpen = enriched.reduce((sum, e) => sum + e.openCount, 0)
    return { enriched, byActivity, byId, totalOpen }
  }, [projects.data, allTasks.data, mine, userId])

  // Validate persisted selection against active projects
  const activeFilter = useMemo(() => {
    if (rawSelected === ALL_VALUE) return ALL_VALUE
    return projectStats.byId.has(rawSelected) ? rawSelected : ALL_VALUE
  }, [rawSelected, projectStats.byId])

  const selectedEntry =
    activeFilter === ALL_VALUE ? null : (projectStats.byId.get(activeFilter) ?? null)
  const selectedProject: Project | null = selectedEntry?.project ?? null

  const updateMenuPos = useCallback(() => {
    if (!triggerRef.current || typeof window === 'undefined') return
    const rect = triggerRef.current.getBoundingClientRect()
    const menuWidth = 240
    const vw = window.innerWidth
    const vh = window.innerHeight
    const left = Math.max(8, Math.min(rect.left, vw - menuWidth - 8))
    const spaceBelow = vh - rect.bottom - 14
    const spaceAbove = rect.top - 14
    const flipped = spaceBelow < 220 && spaceAbove > spaceBelow
    if (flipped) {
      setMenuPos({ bottom: Math.max(8, vh - rect.top + 6), left, flipped: true })
    } else {
      setMenuPos({ top: Math.max(8, rect.bottom + 6), left, flipped: false })
    }
  }, [])

  useEffect(() => {
    if (!switcherOpen) return
    window.addEventListener('resize', updateMenuPos)
    window.addEventListener('scroll', updateMenuPos, true)
    return () => {
      window.removeEventListener('resize', updateMenuPos)
      window.removeEventListener('scroll', updateMenuPos, true)
    }
  }, [switcherOpen, updateMenuPos])

  useEffect(() => {
    if (!switcherOpen) return
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return
      setSwitcherOpen(false)
    }
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        setSwitcherOpen(false)
        triggerRef.current?.focus()
      }
    }
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('keydown', handleEsc)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('keydown', handleEsc)
    }
  }, [switcherOpen])

  useEffect(() => {
    if (addingInline) {
      inlineInputRef.current?.focus()
    }
  }, [addingInline])

  const defaultAddProjectId =
    selectedProject?.id ??
    (inlineProjectId && projectStats.byId.has(inlineProjectId)
      ? inlineProjectId
      : (projectStats.byActivity[0]?.project.id ?? ''))

  const createTask = useCreateTask(defaultAddProjectId)
  const updateTask = useUpdateTask(selectedProject?.id ?? defaultAddProjectId)

  const visibleTasks = useMemo(() => {
    const sourceTasks = selectedEntry
      ? selectedEntry.tasks
      : (allTasks.data ?? []).filter((t) => t.project_id && projectStats.byId.has(t.project_id))

    const scoped = sourceTasks.filter((t) => {
      if (t.deleted_at) return false
      if (mine && t.assignee_id !== userId) return false
      if (t.status !== 'done') return true
      return Boolean(fadingIds[t.id])
    })

    return scoped
      .sort((a, b) => {
        const ba = dueBucket(a.due_date, today)
        const bb = dueBucket(b.due_date, today)
        if (ba !== bb) return ba - bb
        if (ba === 2 && a.due_date && b.due_date && a.due_date !== b.due_date) {
          return a.due_date < b.due_date ? -1 : 1
        }
        return taskActivityMs(b) - taskActivityMs(a)
      })
      .slice(0, 4)
  }, [selectedEntry, allTasks.data, projectStats.byId, mine, userId, today, fadingIds])

  const dueTodayStats = useMemo(() => {
    const sourceTasks = selectedEntry
      ? selectedEntry.tasks
      : (allTasks.data ?? []).filter((t) => t.project_id && projectStats.byId.has(t.project_id))
    const scopedToday = sourceTasks.filter(
      (t) => !t.deleted_at && t.due_date === today && (!mine || t.assignee_id === userId),
    )
    const done = scopedToday.filter((t) => t.status === 'done').length
    return { total: scopedToday.length, done }
  }, [selectedEntry, allTasks.data, projectStats.byId, today, mine, userId])

  const selectFilter = (next: string) => {
    setSelectedByKey((prev) => ({ ...prev, [storageKey]: next }))
    writeStoredFilter(userId, ws.workspaceId, next)
    setCrossfadeKey((k) => k + 1)
    setSwitcherOpen(false)
    triggerRef.current?.focus()
  }

  const handleCompleteTask = (task: Task, originEl: HTMLButtonElement | null) => {
    if (fadingIds[task.id]) return
    const remainingOpen = visibleTasks.filter((t) => t.id !== task.id && !fadingIds[t.id]).length
    celebrate({
      originEl,
      allClear: remainingOpen === 0,
      soundEnabled: soundsEnabled,
    })

    setFadingIds((prev) => ({ ...prev, [task.id]: 'checking' }))

    const fadeDelay = reducedMotion ? 120 : 250
    const commitDelay = reducedMotion ? 260 : 750

    window.setTimeout(() => {
      setFadingIds((prev) => ({ ...prev, [task.id]: 'fading' }))
    }, fadeDelay)

    window.setTimeout(() => {
      updateTask.mutate(
        {
          id: task.id,
          patch: { status: 'done', completed_at: new Date().toISOString() },
        },
        {
          onError: () => toast.show("Couldn't complete task.", 'error'),
          onSettled: () => void qc.invalidateQueries({ queryKey: ['projects'] }),
        },
      )
      setFadingIds((prev) => {
        const next = { ...prev }
        delete next[task.id]
        return next
      })
      toast.show('Task completed.', 'success', {
        duration: 5000,
        action: {
          label: 'Undo',
          onClick: () => {
            updateTask.mutate(
              {
                id: task.id,
                patch: { status: 'todo', completed_at: null },
              },
              {
                onSettled: () => void qc.invalidateQueries({ queryKey: ['projects'] }),
              },
            )
          },
        },
      })
    }, commitDelay)
  }

  const handleInlineAdd = (e: React.FormEvent) => {
    e.preventDefault()
    const title = newTaskTitle.trim()
    if (!title || !defaultAddProjectId) return
    createTask.mutate(
      { title },
      {
        onSuccess: () => {
          setNewTaskTitle('')
          setAddingInline(false)
          void qc.invalidateQueries({ queryKey: ['projects'] })
        },
      },
    )
  }

  const isLoading = projects.isPending || allTasks.isPending
  const loadError = projects.error ?? allTasks.error
  const hasAnyProjects = projectStats.byActivity.length > 0

  useEffect(() => {
    if (loadError) {
      console.error('[Luna] Failed to load tasks:', loadError)
    }
  }, [loadError])

  const pillLabel = selectedProject ? selectedProject.name : 'All'
  const projectMenuMotion = useMenuMotion(switcherOpen, { originY: menuPos?.flipped ? 1 : 0 })

  return (
    <section aria-labelledby="home-my-tasks-title" className="panel space-y-4 p-5">
      {/* Header: single row with My tasks + neutral inline pill + arrow button */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <h2 id="home-my-tasks-title" className="shrink-0 text-body font-medium text-text">
            My tasks
          </h2>
          {!isLoading && !loadError && hasAnyProjects ? (
            <button
              ref={triggerRef}
              type="button"
              data-testid="my-tasks-project-pill"
              onClick={() => {
                if (!switcherOpen) updateMenuPos()
                setSwitcherOpen((v) => !v)
              }}
              aria-expanded={switcherOpen}
              aria-haspopup="listbox"
              title={pillLabel}
              className="inline-flex h-7 max-w-[160px] sm:max-w-[190px] items-center gap-1 rounded-full border border-border bg-surface-raised/80 px-2.5 text-caption font-semibold text-text transition-colors hover:border-border-hover hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
            >
              <span className="truncate">{pillLabel}</span>
              <ChevronDown className="size-3.5 shrink-0 text-muted" aria-hidden />
            </button>
          ) : null}
        </div>

        <Link
          to={selectedProject ? `/projects/${selectedProject.id}` : '/tasks'}
          className="icon-btn size-8 shrink-0"
          aria-label={selectedProject ? `Open ${selectedProject.name} tasks` : 'Open all my tasks'}
        >
          <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>

      {/* Portaled solid-surface dropdown menu (shared useMenuMotion reference animation) */}
      {typeof document !== 'undefined' && menuPos
        ? createPortal(
            <motion.div
              ref={menuRef}
              role="listbox"
              aria-label="Filter tasks by project"
              aria-hidden={projectMenuMotion['aria-hidden']}
              data-testid="my-tasks-project-menu"
              initial={projectMenuMotion.initial}
              animate={projectMenuMotion.animate}
              variants={projectMenuMotion.wrapperVariants}
              style={{
                position: 'fixed',
                top: menuPos.top,
                bottom: menuPos.bottom,
                left: menuPos.left,
                width: 240,
                ...projectMenuMotion.style,
              }}
              className="z-[70] flex max-h-[60vh] flex-col overflow-hidden rounded-[16px] border border-border bg-surface p-1.5 shadow-2xl"
            >
              <p className="shrink-0 px-2.5 py-1 text-[11px] font-semibold tracking-wider text-muted uppercase">
                Projects
              </p>
              <div className="min-h-0 flex-1 overflow-y-auto space-y-0.5">
                <button
                  type="button"
                  role="option"
                  aria-selected={activeFilter === ALL_VALUE}
                  tabIndex={switcherOpen ? 0 : -1}
                  onClick={() => selectFilter(ALL_VALUE)}
                  className={`flex min-h-[40px] w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-body-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer ${
                    activeFilter === ALL_VALUE
                      ? 'bg-surface-raised font-semibold text-text'
                      : 'text-text hover:bg-surface-raised/60'
                  }`}
                >
                  <span className="min-w-0 flex-1 truncate">All</span>
                  <span className="flex shrink-0 items-center gap-1.5 text-caption tabular-nums text-muted">
                    <span>{projectStats.totalOpen} open</span>
                    {activeFilter === ALL_VALUE ? (
                      <Check className="size-3.5 text-text" aria-hidden />
                    ) : null}
                  </span>
                </button>
                {projectStats.byActivity.map((entry) => {
                  const active = entry.project.id === activeFilter
                  return (
                    <button
                      key={entry.project.id}
                      type="button"
                      role="option"
                      aria-selected={active}
                      tabIndex={switcherOpen ? 0 : -1}
                      title={entry.project.name}
                      onClick={() => selectFilter(entry.project.id)}
                      className={`flex min-h-[40px] w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-body-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer ${
                        active
                          ? 'bg-surface-raised font-semibold text-text'
                          : 'text-text hover:bg-surface-raised/60'
                      }`}
                    >
                      <span className="min-w-0 flex-1 truncate">{entry.project.name}</span>
                      <span className="flex shrink-0 items-center gap-1.5 text-caption tabular-nums text-muted">
                        <span>{entry.openCount} open</span>
                        {active ? <Check className="size-3.5 text-text" aria-hidden /> : null}
                      </span>
                    </button>
                  )
                })}
              </div>
            </motion.div>,
            document.body,
          )
        : null}

      {/* Body */}
      {isLoading ? (
        <SkeletonList label="Loading tasks" variant="line" rows={3} />
      ) : loadError ? (
        <div className="space-y-3 py-1" role="alert">
          <p className="text-body-sm text-muted">Couldn&apos;t load your tasks.</p>
          <Button
            size="sm"
            variant="secondary"
            loading={projects.isFetching || allTasks.isFetching}
            onClick={() => {
              void projects.refetch()
              void allTasks.refetch()
            }}
          >
            Try again
          </Button>
        </div>
      ) : !hasAnyProjects ? (
        <div className="space-y-3 py-1">
          <p className="text-body-sm text-muted">No tasks yet.</p>
          <Link to="/tasks?new=task" className="inline-block">
            <Button size="sm" variant="secondary">
              Add a task
            </Button>
          </Link>
        </div>
      ) : (
        <div
          key={crossfadeKey}
          className="space-y-3 transition-opacity duration-150 motion-reduce:transition-none"
        >
          {dueTodayStats.total > 0 ? (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-caption text-muted">
                <span>
                  {dueTodayStats.done} of {dueTodayStats.total} done
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-raised">
                <div
                  className="h-full rounded-full bg-primary transition-all duration-300 motion-reduce:transition-none"
                  style={{
                    width: `${Math.round((dueTodayStats.done / dueTodayStats.total) * 100)}%`,
                  }}
                />
              </div>
            </div>
          ) : null}

          {visibleTasks.length === 0 ? (
            <p className="py-1 text-body-sm text-muted">No tasks yet.</p>
          ) : (
            <ul className="divide-y divide-hairline" data-testid="home-my-tasks-list">
              {visibleTasks.map((task) => {
                const state = fadingIds[task.id]
                const isChecking = state === 'checking' || state === 'fading'
                const isFading = state === 'fading'
                const due = formatDueLabel(task.due_date, today)
                const assignee = task.assignee_id ? memberMap.get(task.assignee_id) : null
                const taskProjectName = task.project_id
                  ? projectStats.byId.get(task.project_id)?.project.name
                  : undefined

                return (
                  <li
                    key={task.id}
                    className={`flex min-h-[44px] items-center gap-1.5 py-1 transition-opacity duration-300 motion-reduce:transition-none ${
                      isChecking ? 'task-row-sweep' : ''
                    } ${isFading ? 'opacity-0' : 'opacity-100'}`}
                  >
                    <TaskCheckbox
                      checked={isChecking}
                      taskTitle={task.title}
                      onToggle={(_next, el) => handleCompleteTask(task, el)}
                    />

                    <Link
                      to={task.project_id ? `/projects/${task.project_id}` : '/tasks'}
                      className={`min-w-0 flex-1 truncate text-body-sm transition-colors ${
                        isChecking ? 'text-muted' : 'text-text hover:text-primary'
                      }`}
                    >
                      <span className={isChecking ? 'task-strike-line' : ''}>{task.title}</span>
                    </Link>

                    <div className="flex shrink-0 items-center gap-2">
                      {activeFilter === ALL_VALUE && taskProjectName ? (
                        <span className="max-w-[90px] truncate rounded-md bg-surface-raised px-1.5 py-0.5 text-[11px] text-muted">
                          {taskProjectName}
                        </span>
                      ) : null}
                      {due.text ? (
                        <span
                          className={`text-caption ${
                            due.overdue ? 'font-medium text-warning' : 'text-muted'
                          }`}
                        >
                          {due.text}
                        </span>
                      ) : null}
                      {!mine && assignee ? (
                        <Avatar
                          src={assignee.avatarPath}
                          name={assignee.displayName}
                          size={20}
                          className="shrink-0"
                        />
                      ) : null}
                    </div>
                  </li>
                )
              })}
            </ul>
          )}

          {/* Inline Add a task (asks which project when "All" is selected) */}
          {addingInline ? (
            <form onSubmit={handleInlineAdd} className="space-y-2 pt-1">
              {activeFilter === ALL_VALUE && projectStats.byActivity.length > 1 ? (
                <select
                  aria-label="Project for new task"
                  value={defaultAddProjectId}
                  onChange={(e) => setInlineProjectId(e.target.value)}
                  className="h-9 w-full rounded-xl border border-border bg-surface-raised px-2.5 text-caption text-text outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20"
                >
                  {projectStats.byActivity.map((entry) => (
                    <option key={entry.project.id} value={entry.project.id}>
                      {entry.project.name}
                    </option>
                  ))}
                </select>
              ) : null}
              <input
                ref={inlineInputRef}
                type="text"
                value={newTaskTitle}
                onChange={(e) => setNewTaskTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.preventDefault()
                    setNewTaskTitle('')
                    setAddingInline(false)
                  }
                }}
                placeholder={
                  selectedProject
                    ? `Add a task to ${selectedProject.name}…`
                    : `Add a task to ${projectStats.byId.get(defaultAddProjectId)?.project.name ?? 'project'}…`
                }
                maxLength={140}
                className="h-10 w-full rounded-xl border border-border bg-surface-raised/60 px-3 text-body-sm text-text placeholder:text-muted outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20"
              />
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setAddingInline(true)}
              className="flex min-h-[36px] w-full items-center gap-2 rounded-xl px-1 text-body-sm text-muted transition-colors hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
            >
              <Plus className="size-4 shrink-0" aria-hidden />
              <span>Add a task</span>
            </button>
          )}
        </div>
      )}
    </section>
  )
}

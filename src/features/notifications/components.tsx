import {
  Archive,
  AtSign,
  Bell,
  Calendar,
  Check,
  CheckSquare,
  ExternalLink,
  Mail,
  MailOpen,
  MessageSquare,
  MoreHorizontal,
  RefreshCw,
  Search,
  Settings,
  Trophy,
} from 'lucide-react'
import { motion, useReducedMotion } from 'motion/react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { MoonLogo } from '@/components/patterns/MoonLogo'
import { useMenuMotion } from '@/components/ui/staggered-variants'
import { Avatar } from '@/components/ui/Avatar'
import { Alert } from '@/components/ui/Card'
import { useToast } from '@/components/ui/Toast'
import { useViewerTimeZone } from '@/features/profile'
import {
  useCurrentWorkspace,
  useMembers,
  useMembership,
  useMyWorkspaces,
  useSwitchWorkspace,
  type Member,
} from '@/features/workspace'
import { formatDateTime } from '@/lib/format'
import {
  useMarkAllRead,
  useMarkRead,
  useMarkUnread,
  useNotifications,
  useNotificationsRealtime,
  useUnreadCount,
  type Notification,
} from './hooks'
import { readRadarEnabled, useEnableRadarAlerts, usePullAndGenerateRadarAlert } from './radarPush'

/** Sleek Apple SF Symbols-style Bell icon */
export function AppleBellIcon({ className = 'size-[18px]' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M12 3a5.5 5.5 0 0 0-5.5 5.5c0 4.2-1.2 6.3-1.8 7.2-.2.3 0 .8.4.8h13.8c.4 0 .6-.5.4-.8-.6-.9-1.8-3-1.8-7.2A5.5 5.5 0 0 0 12 3z" />
      <path d="M9.8 19a2.4 2.4 0 0 0 4.4 0" />
    </svg>
  )
}

function getBellRowIcon(n: Notification) {
  const raw = `${n.type ?? ''} ${(n as unknown as { kind?: string }).kind ?? ''}`.toLowerCase()
  if (raw.includes('radar') || raw.includes('hackathon')) return Trophy
  if (raw.includes('message') || raw.includes('chat') || raw.includes('comment'))
    return MessageSquare
  if (raw.includes('task') || raw.includes('review') || raw.includes('assign')) return Check
  if (
    raw.includes('calendar') ||
    raw.includes('deadline') ||
    raw.includes('event') ||
    raw.includes('due') ||
    raw.includes('reminder')
  ) {
    return Calendar
  }
  return Bell
}

/** Bell with an unread badge and minimal Apple-style notification dropdown. */
export function NotificationBell({ to = '/notifications' }: { to?: string }) {
  useNotificationsRealtime()
  const unread = useUnreadCount()
  const list = useNotifications()
  const markRead = useMarkRead()
  const markAll = useMarkAllRead()
  const enableRadar = useEnableRadarAlerts()
  const pullFresh = usePullAndGenerateRadarAlert()
  const navigate = useNavigate()
  const toast = useToast()
  const tz = useViewerTimeZone()

  const [open, setOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [justRefreshed, setJustRefreshed] = useState(false)
  const [radarOn, setRadarOn] = useState<boolean>(readRadarEnabled)
  const containerRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const refreshTimerRef = useRef<number | null>(null)

  useEffect(() => {
    if (!open) return
    const onOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setMenuOpen(false)
        setOpen(false)
      }
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (menuOpen) {
          setMenuOpen(false)
          return
        }
        setOpen(false)
        buttonRef.current?.focus()
      }
    }
    document.addEventListener('mousedown', onOutside)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onOutside)
      document.removeEventListener('keydown', onKey)
    }
  }, [open, menuOpen])

  useEffect(() => {
    return () => {
      if (refreshTimerRef.current) window.clearTimeout(refreshTimerRef.current)
    }
  }, [])

  const n = unread.data ?? 0
  const displayCount = n > 9 ? '9+' : n
  const allItems = list.data ?? []
  const newItems = allItems.filter((item) => !item.read_at)
  const earlierItems = allItems.filter((item) => Boolean(item.read_at))
  const isRefreshing = pullFresh.isPending || list.isFetching

  const handleRefresh = () => {
    if (isRefreshing) return
    const showCheck = () => {
      setJustRefreshed(true)
      if (refreshTimerRef.current) window.clearTimeout(refreshTimerRef.current)
      refreshTimerRef.current = window.setTimeout(() => setJustRefreshed(false), 1400)
    }

    if (radarOn) {
      pullFresh.mutate(allItems, {
        onSuccess: () => showCheck(),
        onError: () => {
          void list.refetch().then(showCheck)
        },
      })
    } else {
      void list.refetch().then(showCheck)
    }
  }

  const handleOpenItem = (item: Notification) => {
    setMenuOpen(false)
    setOpen(false)
    if (!item.read_at) markRead.mutate(item.id)
    if (item.deep_link && /^https?:\/\//i.test(item.deep_link)) {
      window.open(item.deep_link, '_blank', 'noopener,noreferrer')
      return
    }
    const targetPath = item.deep_link ?? item.link_path ?? to
    void navigate(targetPath)
  }

  const sections: Array<{ label: 'New' | 'Earlier'; items: Notification[] }> = []
  if (newItems.length > 0) sections.push({ label: 'New', items: newItems })
  if (earlierItems.length > 0) sections.push({ label: 'Earlier', items: earlierItems })

  const bellMenuMotion = useMenuMotion(open, { originY: 0 })
  const kebabMenuMotion = useMenuMotion(menuOpen, { originY: 0 })

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => {
          setMenuOpen(false)
          setRadarOn(readRadarEnabled())
          setOpen((v) => !v)
        }}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={n ? `Notifications, ${n} unread` : 'Notifications'}
        data-testid="notification-bell"
        className="group relative flex size-9 shrink-0 items-center justify-center rounded-full border border-border/60 bg-surface text-muted shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] transition-all duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-border/90 hover:bg-surface-raised hover:text-text active:scale-[0.94] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--navbar-bg)] motion-reduce:transition-none motion-reduce:transform-none before:absolute before:inset-[-4px] before:content-[''] select-none cursor-pointer"
      >
        <AppleBellIcon className="size-5 transition-colors" />
        {n > 0 ? (
          <span
            className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold text-on-primary ring-2 ring-[var(--navbar-bg)] leading-none select-none"
            aria-hidden="true"
          >
            {displayCount}
          </span>
        ) : null}
      </button>

      <motion.div
        role="dialog"
        aria-label="Notifications feed"
        aria-hidden={bellMenuMotion['aria-hidden']}
        inert={bellMenuMotion.inert}
        data-testid="notification-bell-menu"
        initial={bellMenuMotion.initial}
        animate={bellMenuMotion.animate}
        variants={bellMenuMotion.wrapperVariants}
        style={{ ...bellMenuMotion.style, transformOrigin: 'top right' }}
        className="fixed inset-x-3 top-16 z-50 flex max-h-[480px] flex-col overflow-hidden rounded-[16px] border border-border bg-surface shadow-2xl sm:absolute sm:inset-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[360px]"
      >
            {/* Header: Title on left; 32px Refresh + 32px More on right */}
            <div className="flex shrink-0 items-center justify-between border-b border-hairline px-4 py-3">
              <h2 className="text-[15px] font-semibold text-text">Notifications</h2>

              <div className="relative flex items-center gap-1">
                <button
                  type="button"
                  title="Refresh"
                  aria-label="Refresh notifications"
                  disabled={isRefreshing}
                  onClick={handleRefresh}
                  className="inline-flex size-8 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface-raised hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50 cursor-pointer"
                >
                  {justRefreshed && !isRefreshing ? (
                    <Check className="size-4 text-primary" aria-hidden />
                  ) : (
                    <RefreshCw
                      className={`size-4 ${isRefreshing ? 'animate-spin' : ''}`}
                      aria-hidden
                    />
                  )}
                </button>

                <button
                  type="button"
                  aria-label="Notification menu"
                  aria-expanded={menuOpen}
                  aria-haspopup="menu"
                  onClick={() => setMenuOpen((v) => !v)}
                  className="inline-flex size-8 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface-raised hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
                >
                  <MoreHorizontal className="size-4" aria-hidden />
                </button>

                <motion.div
                  role="menu"
                  aria-label="Notification actions"
                  aria-hidden={kebabMenuMotion['aria-hidden']}
                  inert={kebabMenuMotion.inert}
                  initial={kebabMenuMotion.initial}
                  animate={kebabMenuMotion.animate}
                  variants={kebabMenuMotion.wrapperVariants}
                  style={{ ...kebabMenuMotion.style, transformOrigin: 'top right' }}
                  className="absolute right-0 top-full z-20 mt-1.5 w-44 overflow-hidden rounded-xl border border-border bg-surface-raised p-1 shadow-xl"
                >
                  <button
                    type="button"
                    role="menuitem"
                    tabIndex={menuOpen ? 0 : -1}
                    onClick={() => {
                      setMenuOpen(false)
                      markAll.mutate()
                    }}
                    className="flex w-full items-center rounded-lg px-3 py-2 text-left text-caption font-medium text-text transition-colors hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
                  >
                    Mark all as read
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    tabIndex={menuOpen ? 0 : -1}
                    onClick={() => {
                      setMenuOpen(false)
                      setOpen(false)
                      void navigate('/more/notifications')
                    }}
                    className="flex w-full items-center rounded-lg px-3 py-2 text-left text-caption font-medium text-text transition-colors hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
                  >
                    Radar settings
                  </button>
                </motion.div>
              </div>
            </div>

            {/* Scrollable Body */}
            <div className="min-h-0 flex-1 overflow-y-auto">
              {/* Inline Radar prompt only when Radar is OFF */}
              {!radarOn ? (
                <div className="flex items-center justify-between gap-3 border-b border-hairline px-4 py-2.5">
                  <span className="text-caption text-muted">
                    Turn on Browser Alerts for 24h deadline nudges
                  </span>
                  <button
                    type="button"
                    disabled={enableRadar.isPending}
                    onClick={() => {
                      enableRadar.mutate(undefined, {
                        onSuccess: () => {
                          setRadarOn(true)
                          toast.show('Browser alerts enabled', 'success')
                        },
                        onError: (err) => toast.show(err.message, 'error'),
                      })
                    }}
                    className="shrink-0 text-caption font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded px-1 cursor-pointer disabled:opacity-50"
                  >
                    Enable Browser Alerts
                  </button>
                </div>
              ) : null}

              {list.isPending ? (
                <div className="divide-y divide-hairline" aria-label="Loading notifications">
                  {[0, 1, 2].map((i) => (
                    <div key={i} className="flex items-start gap-3 px-4 py-3 animate-pulse">
                      <div className="size-9 shrink-0 rounded-full bg-surface-raised" />
                      <div className="min-w-0 flex-1 space-y-2 pt-0.5">
                        <div className="flex items-center justify-between gap-3">
                          <div className="h-3.5 w-3/5 rounded bg-surface-raised" />
                          <div className="h-3 w-8 rounded bg-surface-raised" />
                        </div>
                        <div className="h-3 w-4/5 rounded bg-surface-raised/70" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : allItems.length === 0 ? (
                <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
                  <Bell className="mb-2.5 size-6 text-muted" strokeWidth={1.5} aria-hidden />
                  <p className="text-body-sm font-medium text-text">You&apos;re all caught up</p>
                </div>
              ) : (
                <div className="pb-1">
                  {sections.map((section) => (
                    <div key={section.label}>
                      <p className="px-4 pt-3 pb-1 text-[11px] font-medium text-muted">
                        {section.label}
                      </p>
                      <div className="divide-y divide-hairline">
                        {section.items.map((item) => {
                          const isUnread = !item.read_at
                          const RowIcon = getBellRowIcon(item)
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => handleOpenItem(item)}
                              className={`flex w-full items-start gap-2.5 px-4 py-3 text-left transition-colors hover:bg-surface-raised/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary cursor-pointer ${
                                isUnread ? '' : 'opacity-65'
                              }`}
                            >
                              <span
                                className={`mt-4 size-1.5 shrink-0 rounded-full ${
                                  isUnread ? 'bg-primary' : 'opacity-0'
                                }`}
                                aria-hidden
                              />
                              <span
                                className={`flex size-9 shrink-0 items-center justify-center rounded-full border border-border/60 bg-surface-raised ${
                                  isUnread ? 'text-primary' : 'text-muted'
                                }`}
                                aria-hidden
                              >
                                <RowIcon className="size-4" strokeWidth={1.85} />
                              </span>
                              <div className="min-w-0 flex-1 space-y-0.5">
                                <div className="flex items-start justify-between gap-2">
                                  <p
                                    className={`line-clamp-2 break-words text-body-sm leading-snug ${
                                      isUnread ? 'font-medium text-text' : 'font-normal text-muted'
                                    }`}
                                  >
                                    {item.title}
                                  </p>
                                  <span className="shrink-0 pt-0.5 text-[11px] text-muted">
                                    {formatRelativeTime(item.created_at, tz)}
                                  </span>
                                </div>
                                {item.body ? (
                                  <p className="line-clamp-1 text-caption text-muted">
                                    {item.body}
                                  </p>
                                ) : null}
                              </div>
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Quiet Footer */}
            <Link
              to={to}
              tabIndex={open ? 0 : -1}
              onClick={() => {
                setMenuOpen(false)
                setOpen(false)
              }}
              className="block w-full shrink-0 border-t border-hairline px-4 py-3 text-center text-caption font-medium text-muted transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
            >
              View all notifications
            </Link>
      </motion.div>
    </div>
  )
}

type FilterTab = 'all' | 'unread' | 'mentions' | 'tasks' | 'messages'
type DateGroup = 'Today' | 'Yesterday' | 'This week' | 'Earlier'

const ARCHIVED_KEY = 'luna.notifications.archived.v1'

function readArchivedIds(): string[] {
  try {
    const raw = localStorage.getItem(ARCHIVED_KEY)
    const parsed = raw ? (JSON.parse(raw) as unknown) : []
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

function writeArchivedIds(ids: string[]) {
  try {
    localStorage.setItem(ARCHIVED_KEY, JSON.stringify(ids))
  } catch {
    // Ignore storage quota errors.
  }
}

function getNotificationCategory(n: Notification): 'mentions' | 'tasks' | 'messages' | 'other' {
  const raw = `${n.type ?? ''} ${(n as unknown as { kind?: string }).kind ?? ''}`.toLowerCase()
  const text = `${n.title} ${n.body ?? ''}`.toLowerCase()
  if (raw.includes('mention') || text.includes('@')) return 'mentions'
  if (raw.includes('message') || raw.includes('chat') || raw.includes('comment')) return 'messages'
  if (raw.includes('task') || raw.includes('review') || raw.includes('assign')) return 'tasks'
  return 'other'
}

function getNotificationBadgeInfo(n: Notification) {
  const raw = `${n.type ?? ''} ${(n as unknown as { kind?: string }).kind ?? ''}`.toLowerCase()
  const text = `${n.title} ${n.body ?? ''}`.toLowerCase()
  if (raw.includes('mention') || text.includes('@')) {
    return {
      bg: 'bg-info',
      icon: AtSign,
      label: 'Mention',
      cta: 'Reply',
    }
  }
  if (raw.includes('message') || raw.includes('chat') || raw.includes('comment')) {
    return {
      bg: 'bg-success',
      icon: MessageSquare,
      label: 'Message',
      cta: 'Reply',
    }
  }
  if (raw.includes('task') || raw.includes('review') || raw.includes('assign')) {
    return {
      bg: 'bg-btn-primary',
      icon: CheckSquare,
      label: 'Task',
      cta: 'Review task',
    }
  }
  if (
    raw.includes('calendar') ||
    raw.includes('deadline') ||
    raw.includes('event') ||
    raw.includes('due') ||
    raw.includes('reminder')
  ) {
    return {
      bg: 'bg-danger',
      icon: Calendar,
      label: 'Calendar',
      cta: 'Open',
    }
  }
  return {
    bg: 'bg-surface-hover',
    icon: Bell,
    label: 'Update',
    cta: 'Open',
  }
}

function formatRelativeTime(iso: string | null | undefined, timeZone?: string): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const now = new Date()
  const diffMs = now.getTime() - d.getTime()

  if (diffMs < 60 * 1000) return 'Just now'

  const diffMins = Math.floor(diffMs / (60 * 1000))
  if (diffMins < 60) return `${diffMins}m ago`

  const diffHours = Math.floor(diffMs / (60 * 60 * 1000))
  const formatter = new Intl.DateTimeFormat('en-CA', { timeZone })
  if (diffHours < 24 && formatter.format(d) === formatter.format(now)) {
    return `${diffHours}h ago`
  }

  const yesterday = new Date(now)
  yesterday.setDate(yesterday.getDate() - 1)
  if (formatter.format(d) === formatter.format(yesterday)) {
    return 'Yesterday'
  }

  const diffDays = Math.floor(diffMs / 86_400_000)
  if (diffDays >= 2 && diffDays < 7) {
    return `${diffDays}d ago`
  }

  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    timeZone,
  }).format(d)
}

function getNotificationGroup(iso: string, timeZone?: string): DateGroup {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return 'Earlier'
  const now = new Date()

  const formatter = new Intl.DateTimeFormat('en-CA', { timeZone })
  const itemDate = formatter.format(d)
  const todayDate = formatter.format(now)

  const yesterday = new Date(now)
  yesterday.setDate(yesterday.getDate() - 1)
  const yesterdayDate = formatter.format(yesterday)

  if (itemDate === todayDate) return 'Today'
  if (itemDate === yesterdayDate) return 'Yesterday'

  const diffDays = (now.getTime() - d.getTime()) / 86_400_000
  if (diffDays <= 7) return 'This week'
  return 'Earlier'
}

function resolveActor(n: Notification, members: Member[]): Member | undefined {
  const haystack = `${n.title} ${n.body ?? ''}`.toLowerCase()
  return members.find((m) => haystack.includes(m.displayName.toLowerCase()))
}

/**
 * Desktop Notification Center & Mobile Notification Feed (/notifications).
 */
export function NotificationsPage() {
  const list = useNotifications()
  const markRead = useMarkRead()
  const markUnread = useMarkUnread()
  const markAll = useMarkAllRead()
  const navigate = useNavigate()
  const tz = useViewerTimeZone()
  const { workspaceId, workspaceName } = useCurrentWorkspace()
  const members = useMembers(workspaceId)

  const [filter, setFilter] = useState<FilterTab>('all')
  const [search, setSearch] = useState('')
  const [archivedIds, setArchivedIds] = useState<string[]>(readArchivedIds)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const rowRefs = useRef<Map<string, HTMLDivElement>>(new Map())

  const current = useMembership().data
  const workspaces = useMyWorkspaces()
  const switchTo = useSwitchWorkspace()

  const otherWorkspace = (n: Notification) =>
    current && n.workspace_id !== current.workspaceId
      ? workspaces.data?.find((w) => w.workspaceId === n.workspace_id)
      : undefined

  const workspaceChipLabel = (n: Notification) => {
    const other = otherWorkspace(n)
    if (other) return `${other.emoji ?? ''} ${other.workspaceName}`.trim()
    const path = n.link_path ?? (n as unknown as { path?: string }).path ?? ''
    if (path.startsWith('/projects/')) return `${workspaceName} · Project`
    if (path.startsWith('/chat')) return `${workspaceName} · Chat`
    if (path.startsWith('/calendar')) return `${workspaceName} · Calendar`
    return workspaceName
  }

  const activeNotifications = useMemo(() => {
    const archivedSet = new Set(archivedIds)
    return (list.data ?? []).filter((n) => !archivedSet.has(n.id))
  }, [list.data, archivedIds])

  const unreadCounts = useMemo(() => {
    let total = 0
    let mentions = 0
    let tasks = 0
    let messages = 0
    for (const n of activeNotifications) {
      if (!n.read_at) {
        total += 1
        const cat = getNotificationCategory(n)
        if (cat === 'mentions') mentions += 1
        else if (cat === 'tasks') tasks += 1
        else if (cat === 'messages') messages += 1
      }
    }
    return { total, unread: total, mentions, tasks, messages }
  }, [activeNotifications])

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase()
    return activeNotifications.filter((n) => {
      if (filter === 'unread' && n.read_at) return false
      if (filter === 'mentions' && getNotificationCategory(n) !== 'mentions') return false
      if (filter === 'tasks' && getNotificationCategory(n) !== 'tasks') return false
      if (filter === 'messages' && getNotificationCategory(n) !== 'messages') return false
      if (needle) {
        const hay = `${n.title} ${n.body ?? ''} ${workspaceChipLabel(n)}`.toLowerCase()
        if (!hay.includes(needle)) return false
      }
      return true
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeNotifications, filter, search, workspaceName])

  const groups = useMemo(() => {
    const order: DateGroup[] = ['Today', 'Yesterday', 'This week', 'Earlier']
    const map = new Map<DateGroup, Notification[]>()
    for (const g of order) map.set(g, [])
    for (const n of filtered) {
      const g = getNotificationGroup(n.created_at, tz)
      map.get(g)?.push(n)
    }
    return order
      .map((label) => ({ label, items: map.get(label) ?? [] }))
      .filter((g) => g.items.length > 0)
  }, [filtered, tz])

  const orderedIds = useMemo(() => groups.flatMap((g) => g.items.map((n) => n.id)), [groups])

  const effectiveSelectedId = useMemo(() => {
    if (selectedId && filtered.some((n) => n.id === selectedId)) return selectedId
    return orderedIds[0] ?? null
  }, [selectedId, filtered, orderedIds])

  const selectedNotification = useMemo(
    () => filtered.find((n) => n.id === effectiveSelectedId) ?? null,
    [filtered, effectiveSelectedId],
  )

  const openNotification = (n: Notification) => {
    setSelectedId(n.id)
    if (!n.read_at) markRead.mutate(n.id)
    const targetPath = n.link_path ?? (n as unknown as { path?: string }).path
    const other = otherWorkspace(n)
    if (other) void switchTo(other.workspaceId, targetPath ?? '/')
    else if (targetPath) void navigate(targetPath)
  }

  const toggleRead = (n: Notification) => {
    if (n.read_at) markUnread.mutate(n.id)
    else markRead.mutate(n.id)
  }

  const archiveNotification = (id: string) => {
    setArchivedIds((prev) => {
      if (prev.includes(id)) return prev
      const next = [...prev, id]
      writeArchivedIds(next)
      return next
    })
  }

  const handleListKeyDown = (e: React.KeyboardEvent, currentId: string) => {
    const idx = orderedIds.indexOf(currentId)
    if (idx === -1) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      const nextId = orderedIds[Math.min(orderedIds.length - 1, idx + 1)]
      if (nextId) {
        setSelectedId(nextId)
        rowRefs.current.get(nextId)?.focus()
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      const prevId = orderedIds[Math.max(0, idx - 1)]
      if (prevId) {
        setSelectedId(prevId)
        rowRefs.current.get(prevId)?.focus()
      }
    } else if (e.key === 'Enter') {
      const target = filtered.find((n) => n.id === currentId)
      if (target) {
        e.preventDefault()
        openNotification(target)
      }
    } else if (e.key === 'e' || e.key === 'E') {
      e.preventDefault()
      archiveNotification(currentId)
    }
  }

  const filterTabs: { id: FilterTab; label: string; unreadCount: number }[] = [
    { id: 'all', label: 'All', unreadCount: unreadCounts.total },
    { id: 'unread', label: 'Unread', unreadCount: unreadCounts.unread },
    { id: 'mentions', label: 'Mentions', unreadCount: unreadCounts.mentions },
    { id: 'tasks', label: 'Tasks', unreadCount: unreadCounts.tasks },
    { id: 'messages', label: 'Messages', unreadCount: unreadCounts.messages },
  ]

  return (
    <section
      aria-labelledby="notifications-title"
      className="mx-auto w-full max-w-[920px] xl:max-w-[1060px] space-y-5 pb-[calc(var(--nav-h)+1.5rem)] lg:pb-10"
    >
      {/* Header Row: ~28px title + unread count pill on left; Mark all as read + gear on right */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <h1
            id="notifications-title"
            className="font-sans text-[24px] sm:text-[28px] font-semibold tracking-tight text-text leading-tight"
          >
            Notifications
          </h1>
          <span
            className="inline-flex items-center rounded-full border border-border bg-surface-raised px-2.5 py-0.5 text-caption font-semibold text-text"
            data-testid="notifications-unread-pill"
          >
            {unreadCounts.total} unread
          </span>
        </div>

        <div className="flex items-center gap-2">
          {unreadCounts.total > 0 ? (
            <button
              type="button"
              disabled={markAll.isPending}
              onClick={() => markAll.mutate()}
              className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-body-sm font-medium text-muted transition-colors hover:bg-surface-raised hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50 cursor-pointer"
            >
              <Check className="size-3.5" aria-hidden />
              <span>Mark all as read</span>
            </button>
          ) : null}

          <Link
            to="/more/notifications"
            aria-label="Notification settings"
            title="Notification settings"
            className="inline-flex size-9 min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface-raised hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <Settings className="size-4" strokeWidth={1.75} aria-hidden />
          </Link>
        </div>
      </header>

      {/* Segmented Filter Bar + Search */}
      <div className="flex flex-col gap-3 border-b border-hairline pb-4 md:flex-row md:items-center md:justify-between">
        <div
          role="tablist"
          aria-label="Filter notifications"
          className="flex items-center gap-1 overflow-x-auto rounded-full border border-border bg-surface-raised p-[3px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {filterTabs.map((t) => {
            const active = filter === t.id
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(t.id)}
                className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-caption sm:text-body-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer ${
                  active
                    ? 'bg-btn-primary text-on-btn-primary font-semibold shadow-xs'
                    : 'text-muted hover:text-text'
                }`}
              >
                <span>{t.label}</span>
                {t.unreadCount > 0 ? (
                  <span
                    className={`rounded-full px-1.5 py-0.2 text-[10px] font-semibold ${
                      active ? 'bg-black/15 text-on-btn-primary' : 'bg-surface text-text-secondary'
                    }`}
                  >
                    {t.unreadCount}
                  </span>
                ) : null}
              </button>
            )
          })}
        </div>

        <div className="relative w-full md:w-56 shrink-0">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-muted"
            aria-hidden
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search notifications..."
            aria-label="Search notifications"
            className="h-9 w-full rounded-full border border-border bg-surface pl-8 pr-3 text-body-sm text-text placeholder:text-muted focus:border-border-strong focus:outline-none focus:ring-2 focus:ring-primary/30 transition-colors"
          />
        </div>
      </div>

      {/* Main Content */}
      {list.isPending ? (
        <div className="overflow-hidden rounded-2xl border border-border bg-surface divide-y divide-hairline">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="flex items-center gap-3 px-4 py-3.5 animate-pulse">
              <div className="size-9 rounded-full bg-surface-raised shrink-0" />
              <div className="flex-1 min-w-0 space-y-2">
                <div className="h-4 w-2/5 rounded bg-surface-raised" />
                <div className="h-3.5 w-3/4 rounded bg-surface-raised/70" />
              </div>
              <div className="h-3 w-10 rounded bg-surface-raised/70 shrink-0" />
            </div>
          ))}
        </div>
      ) : list.error ? (
        <Alert tone="danger">
          Couldn&apos;t load notifications.{' '}
          <button type="button" className="underline" onClick={() => list.refetch()}>
            Retry
          </button>
        </Alert>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-border bg-surface py-16 px-6 text-center shadow-card">
          <div className="mb-3 flex size-14 items-center justify-center rounded-full border border-border bg-surface-raised">
            <MoonLogo className="size-8" />
          </div>
          <p className="text-[16px] font-semibold text-text">You&apos;re all caught up</p>
          <p className="mt-1 max-w-sm text-body-sm text-muted">
            {search || filter !== 'all'
              ? 'No notifications match this filter right now.'
              : 'New updates from your team, tasks, and deadlines will show up here.'}
          </p>
          {archivedIds.length > 0 ? (
            <button
              type="button"
              onClick={() => {
                setArchivedIds([])
                writeArchivedIds([])
              }}
              className="mt-4 rounded-full border border-border bg-surface-raised px-3.5 py-1.5 text-caption font-medium text-text hover:border-border-hover cursor-pointer"
            >
              Restore archived ({archivedIds.length})
            </button>
          ) : null}
        </div>
      ) : (
        <div className="xl:grid xl:grid-cols-[420px_1fr] xl:items-start xl:gap-5">
          {/* Left Pane (or Single Column below 1280px) */}
          <div className="min-w-0 space-y-5" data-testid="notification-list">
            {groups.map((group) => (
              <div key={group.label} className="space-y-1.5">
                <div className="sticky top-14 lg:top-0 z-10 bg-bg/90 px-1 py-1 backdrop-blur-sm">
                  <p className="text-[11px] font-semibold tracking-wider text-muted uppercase">
                    {group.label}
                  </p>
                </div>

                <div className="overflow-hidden rounded-2xl border border-border bg-surface divide-y divide-hairline shadow-card">
                  {group.items.map((n) => (
                    <NotificationRow
                      key={n.id}
                      notification={n}
                      actor={resolveActor(n, members.data ?? [])}
                      chipLabel={workspaceChipLabel(n)}
                      timeZone={tz}
                      isSelected={effectiveSelectedId === n.id}
                      onFocusSelect={() => setSelectedId(n.id)}
                      onOpen={() => openNotification(n)}
                      onToggleRead={() => toggleRead(n)}
                      onArchive={() => archiveNotification(n.id)}
                      onKeyDown={(e) => handleListKeyDown(e, n.id)}
                      setRowRef={(el) => {
                        if (el) rowRefs.current.set(n.id, el)
                        else rowRefs.current.delete(n.id)
                      }}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>

          {/* Right Preview Pane (>= 1280px only) */}
          <aside
            aria-label="Notification preview"
            className="hidden xl:flex xl:flex-col xl:sticky xl:top-6 rounded-2xl border border-border bg-surface p-6 shadow-card"
          >
            {selectedNotification ? (
              <NotificationPreviewPanel
                notification={selectedNotification}
                actor={resolveActor(selectedNotification, members.data ?? [])}
                chipLabel={workspaceChipLabel(selectedNotification)}
                timeZone={tz}
                onOpen={() => openNotification(selectedNotification)}
                onToggleRead={() => toggleRead(selectedNotification)}
                onArchive={() => archiveNotification(selectedNotification.id)}
              />
            ) : null}
          </aside>
        </div>
      )}
    </section>
  )
}

function NotificationRow({
  notification: n,
  actor,
  chipLabel,
  timeZone,
  isSelected,
  onFocusSelect,
  onOpen,
  onToggleRead,
  onArchive,
  onKeyDown,
  setRowRef,
}: {
  notification: Notification
  actor?: Member
  chipLabel: string
  timeZone: string
  isSelected: boolean
  onFocusSelect: () => void
  onOpen: () => void
  onToggleRead: () => void
  onArchive: () => void
  onKeyDown: (e: React.KeyboardEvent) => void
  setRowRef: (el: HTMLDivElement | null) => void
}) {
  const reducedMotion = useReducedMotion()
  const isUnread = !n.read_at
  const badge = getNotificationBadgeInfo(n)
  const BadgeIcon = badge.icon

  return (
    <div className="relative overflow-hidden">
      {/* Mobile Swipe Reveal Background */}
      <div
        className="pointer-events-none absolute inset-0 flex items-center justify-between px-4 md:hidden"
        aria-hidden="true"
      >
        <span className="inline-flex items-center gap-1.5 text-caption font-semibold text-primary">
          {isUnread ? <MailOpen className="size-4" /> : <Mail className="size-4" />}
          {isUnread ? 'Read' : 'Unread'}
        </span>
        <span className="inline-flex items-center gap-1.5 text-caption font-semibold text-danger">
          <Archive className="size-4" />
          Archive
        </span>
      </div>

      <motion.div
        ref={setRowRef}
        drag={reducedMotion ? false : 'x'}
        dragConstraints={{ left: -88, right: 88 }}
        dragElastic={0.2}
        dragSnapToOrigin
        onDragEnd={(_e, info) => {
          if (info.offset.x > 64) onToggleRead()
          else if (info.offset.x < -64) onArchive()
        }}
        onMouseEnter={onFocusSelect}
        onFocus={onFocusSelect}
        className={`group relative flex w-full items-start gap-3 px-4 py-3.5 text-left transition-colors duration-120 hover:bg-surface-raised focus-within:bg-surface-raised ${
          isUnread ? 'bg-surface-raised/65' : 'bg-surface'
        } ${isSelected ? 'xl:bg-surface-raised' : ''}`}
      >
        <button
          type="button"
          onClick={onOpen}
          onKeyDown={onKeyDown}
          aria-label={`${isUnread ? 'Unread: ' : ''}${n.title}`}
          className="absolute inset-0 z-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary cursor-pointer"
        />
        {/* Left Unread Amber Dot */}
        <div className="pointer-events-none relative z-10 flex items-center pt-3 shrink-0">
          {isUnread ? (
            <span role="img" className="size-1.5 rounded-full bg-btn-primary" aria-label="Unread" />
          ) : (
            <span className="size-1.5 opacity-0" aria-hidden />
          )}
        </div>

        {/* Actor Avatar + Corner Type Badge */}
        <div className="pointer-events-none relative z-10 shrink-0">
          <Avatar
            src={actor?.avatarPath}
            name={actor?.displayName ?? chipLabel}
            size="sm"
            variant="soft"
          />
          <span
            role="img"
            className={`absolute -right-1 -bottom-1 flex size-4 items-center justify-center rounded-full ring-2 ring-surface ${badge.bg}`}
            aria-label={badge.label}
          >
            <BadgeIcon className="size-2.5 text-white" strokeWidth={2.4} aria-hidden />
          </span>
        </div>

        {/* Middle: Title, 1-line preview, Workspace/Project chip */}
        <div className="relative z-10 min-w-0 flex-1 space-y-1 pointer-events-none">
          <div className="flex items-baseline justify-between gap-2">
            <p
              className={`truncate text-body-sm leading-snug text-text ${
                isUnread ? 'font-semibold' : 'font-medium'
              }`}
            >
              {n.title}
            </p>
            <span
              title={formatDateTime(n.created_at, timeZone)}
              className="shrink-0 text-caption text-muted"
            >
              {formatRelativeTime(n.created_at, timeZone)}
            </span>
          </div>

          {n.body ? (
            <p className="line-clamp-1 text-caption text-text-secondary leading-snug">{n.body}</p>
          ) : null}

          <div className="flex items-center justify-between gap-2 pt-0.5">
            <span className="inline-flex max-w-[200px] truncate rounded-full border border-border bg-surface-raised/80 px-2 py-0.5 text-[11px] font-medium text-muted">
              {chipLabel}
            </span>

            {/* Right Action Buttons (hover on desktop, always visible on touch) */}
            <div
              className="pointer-events-auto relative z-20 flex items-center gap-1 shrink-0 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 [@media(hover:none)]:opacity-100 transition-opacity duration-120"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                aria-label={isUnread ? 'Mark as read' : 'Mark as unread'}
                title={isUnread ? 'Mark as read' : 'Mark as unread'}
                onClick={onToggleRead}
                className="inline-flex size-7 items-center justify-center rounded-full border border-border bg-surface text-muted transition-colors hover:border-border-hover hover:text-text cursor-pointer"
              >
                {isUnread ? (
                  <MailOpen className="size-3.5" aria-hidden />
                ) : (
                  <Mail className="size-3.5" aria-hidden />
                )}
              </button>

              <button
                type="button"
                aria-label="Archive notification"
                title="Archive (E)"
                onClick={onArchive}
                className="inline-flex size-7 items-center justify-center rounded-full border border-border bg-surface text-muted transition-colors hover:border-border-hover hover:text-text cursor-pointer"
              >
                <Archive className="size-3.5" aria-hidden />
              </button>

              <button
                type="button"
                onClick={onOpen}
                className="inline-flex h-7 items-center gap-1 rounded-full bg-btn-primary px-2.5 text-[11px] font-semibold text-on-btn-primary transition-colors hover:bg-btn-primary-hover cursor-pointer"
              >
                <span>{badge.cta}</span>
              </button>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  )
}

function NotificationPreviewPanel({
  notification: n,
  actor,
  chipLabel,
  timeZone,
  onOpen,
  onToggleRead,
  onArchive,
}: {
  notification: Notification
  actor?: Member
  chipLabel: string
  timeZone: string
  onOpen: () => void
  onToggleRead: () => void
  onArchive: () => void
}) {
  const isUnread = !n.read_at
  const badge = getNotificationBadgeInfo(n)
  const BadgeIcon = badge.icon

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="relative shrink-0">
            <Avatar
              src={actor?.avatarPath}
              name={actor?.displayName ?? chipLabel}
              size="md"
              variant="soft"
            />
            <span
              className={`absolute -right-1 -bottom-1 flex size-5 items-center justify-center rounded-full ring-2 ring-surface ${badge.bg}`}
            >
              <BadgeIcon className="size-3 text-white" strokeWidth={2.3} aria-hidden />
            </span>
          </div>
          <div className="min-w-0">
            <p className="truncate text-body-sm font-semibold text-text">
              {actor?.displayName ?? 'Workspace update'}
            </p>
            <p className="text-caption text-muted">
              {badge.label} · {formatDateTime(n.created_at, timeZone)}
            </p>
          </div>
        </div>

        <span
          className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
            isUnread
              ? 'bg-btn-primary text-on-btn-primary'
              : 'border border-border bg-surface-raised text-muted'
          }`}
        >
          {isUnread ? 'Unread' : 'Read'}
        </span>
      </div>

      <div className="space-y-2 border-t border-hairline pt-4">
        <h2 className="text-h3 font-semibold text-text leading-snug">{n.title}</h2>
        {n.body ? (
          <p className="text-body-sm text-text-secondary leading-relaxed">{n.body}</p>
        ) : (
          <p className="text-body-sm text-muted italic">No additional message details.</p>
        )}
        <div className="pt-1">
          <span className="inline-flex rounded-full border border-border bg-surface-raised px-2.5 py-0.5 text-caption text-muted">
            {chipLabel}
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleRead}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-surface-raised px-3.5 text-caption font-medium text-text transition-colors hover:border-border-hover cursor-pointer"
          >
            {isUnread ? (
              <MailOpen className="size-3.5" aria-hidden />
            ) : (
              <Mail className="size-3.5" aria-hidden />
            )}
            <span>{isUnread ? 'Mark as read' : 'Mark unread'}</span>
          </button>

          <button
            type="button"
            onClick={onArchive}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-transparent px-3.5 text-caption font-medium text-muted transition-colors hover:border-border-hover hover:text-text cursor-pointer"
          >
            <Archive className="size-3.5" aria-hidden />
            <span>Archive</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onOpen}
          className="inline-flex h-9 items-center gap-1.5 rounded-full bg-btn-primary px-4 text-body-sm font-semibold text-on-btn-primary transition-colors hover:bg-btn-primary-hover cursor-pointer"
        >
          <span>{badge.cta === 'Open' ? 'Open' : `${badge.cta} · Open`}</span>
          <ExternalLink className="size-3.5" aria-hidden />
        </button>
      </div>
    </div>
  )
}

import { Check, ChevronsUpDown, Link2, Plus, Settings2 } from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLocation, useNavigate } from 'react-router'
import {
  DROPDOWN_CLOSE_DURATION,
  DROPDOWN_EASE,
  DROPDOWN_OPEN_DURATION,
  useMenuMotion,
} from '@/components/ui/staggered-variants'
import type { Membership } from '../api'
import { useCurrentWorkspace, useMyWorkspaces, useSwitchWorkspace } from '../hooks'

/** A workspace's badge: its emoji, or its initial on a neutral tile. */
export function WorkspaceBadge({ ws, size = 'md' }: { ws: Membership; size?: 'sm' | 'md' }) {
  const box = size === 'sm' ? 'size-7 text-[13px]' : 'size-9 text-[15px]'
  return (
    <span
      aria-hidden
      className={`inline-flex items-center justify-center ${box} shrink-0 rounded-lg border border-border bg-surface-raised font-semibold text-text select-none text-center leading-none`}
    >
      <span className="flex items-center justify-center">
        {ws.emoji || ws.workspaceName.slice(0, 1).toUpperCase()}
      </span>
    </span>
  )
}

interface AnchorPosition {
  top?: number
  bottom?: number
  left: number
  width: number
  flipped: boolean
}

const GAP = 6
const VIEWPORT_PAD = 8
const MOBILE_BREAKPOINT = 768

/** Lists every workspace I belong to in a portaled, viewport-clamped menu (bottom sheet on phones). */
export function WorkspaceSwitcher() {
  const current = useCurrentWorkspace()
  const list = useMyWorkspaces()
  const switchTo = useSwitchWorkspace()
  const navigate = useNavigate()
  const location = useLocation()
  const reducedMotion = useReducedMotion()

  const routeKey = `${location.pathname}${location.search}`
  const [openAtRoute, setOpenAtRoute] = useState<string | null>(null)
  const open = openAtRoute === routeKey

  const setOpen = useCallback(
    (next: boolean | ((prev: boolean) => boolean)) => {
      setOpenAtRoute((prev) => {
        const wasOpen = prev === routeKey
        const nextOpen = typeof next === 'function' ? next(wasOpen) : next
        return nextOpen ? routeKey : null
      })
    },
    [routeKey],
  )

  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < MOBILE_BREAKPOINT : false,
  )
  const [pos, setPos] = useState<AnchorPosition | null>(null)

  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  const workspaces = list.data ?? [current]

  const closeMenu = useCallback(
    (restoreFocus = false) => {
      setOpenAtRoute(null)
      if (restoreFocus) {
        requestAnimationFrame(() => triggerRef.current?.focus())
      }
    },
    [],
  )

  // Track mobile breakpoint and compute anchored position
  const updatePosition = useCallback(() => {
    if (typeof window === 'undefined') return
    const mobile = window.innerWidth < MOBILE_BREAKPOINT
    setIsMobile(mobile)
    if (mobile || !triggerRef.current) return

    const rect = triggerRef.current.getBoundingClientRect()
    const vw = window.innerWidth
    const vh = window.innerHeight
    const width = Math.min(rect.width, vw - VIEWPORT_PAD * 2)
    const left = Math.max(VIEWPORT_PAD, Math.min(rect.left, vw - width - VIEWPORT_PAD))
    const spaceBelow = vh - rect.bottom - GAP - VIEWPORT_PAD
    const spaceAbove = rect.top - GAP - VIEWPORT_PAD
    const flipped = spaceBelow < 240 && spaceAbove > spaceBelow

    if (flipped) {
      setPos({
        bottom: Math.max(VIEWPORT_PAD, vh - rect.top + GAP),
        left,
        width,
        flipped: true,
      })
    } else {
      setPos({
        top: Math.max(VIEWPORT_PAD, rect.bottom + GAP),
        left,
        width,
        flipped: false,
      })
    }
  }, [])

  useEffect(() => {
    if (!open) return
    window.addEventListener('resize', updatePosition)
    window.addEventListener('scroll', updatePosition, true)
    return () => {
      window.removeEventListener('resize', updatePosition)
      window.removeEventListener('scroll', updatePosition, true)
    }
  }, [open, updatePosition])

  // Move focus into menu on open
  useEffect(() => {
    if (!open) return
    requestAnimationFrame(() => {
      const items = menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')
      const activeItem =
        Array.from(items ?? []).find((el) => el.dataset.current === 'true') ?? items?.[0]
      activeItem?.focus()
    })
  }, [open])

  // Outside click, Escape, focus trap, and arrow-key navigation
  useEffect(() => {
    if (!open) return

    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as Node
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return
      closeMenu(false)
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        closeMenu(true)
        return
      }

      const menuEl = menuRef.current
      if (!menuEl) return
      const focusables = Array.from(
        menuEl.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)'),
      )
      if (focusables.length === 0) return

      const currentIndex = focusables.indexOf(document.activeElement as HTMLButtonElement)

      if (e.key === 'ArrowDown') {
        e.preventDefault()
        const next = focusables[(currentIndex + 1 + focusables.length) % focusables.length]
        next?.focus()
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        const prev = focusables[(currentIndex - 1 + focusables.length) % focusables.length]
        prev?.focus()
      } else if (e.key === 'Home') {
        e.preventDefault()
        focusables[0]?.focus()
      } else if (e.key === 'End') {
        e.preventDefault()
        focusables[focusables.length - 1]?.focus()
      } else if (e.key === 'Tab') {
        e.preventDefault()
        if (e.shiftKey) {
          const prev = focusables[(currentIndex - 1 + focusables.length) % focusables.length]
          prev?.focus()
        } else {
          const next = focusables[(currentIndex + 1) % focusables.length]
          next?.focus()
        }
      }
    }

    document.addEventListener('mousedown', handleMouseDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleMouseDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open, closeMenu])

  const menuMotion = useMenuMotion(open, { originY: pos?.flipped ? 1 : 0 })
  const activeItemVariants = menuMotion.itemVariants

  const menuContent = (
    <>
      <motion.div
        variants={activeItemVariants}
        className="shrink-0 px-3 pt-2.5 pb-1.5 text-[11px] font-semibold tracking-wider text-muted uppercase"
      >
        Your teams &amp; workspaces
      </motion.div>

      {/* Scrollable workspace list */}
      <motion.div
        variants={activeItemVariants}
        className="min-h-0 flex-1 overflow-y-auto px-1.5 pb-1.5"
      >
        <div className="flex flex-col gap-0.5">
          {workspaces.map((ws) => {
            const isCurrent = ws.workspaceId === current.workspaceId
            return (
              <button
                key={ws.workspaceId}
                type="button"
                role="menuitem"
                data-current={isCurrent ? 'true' : undefined}
                title={ws.workspaceName}
                tabIndex={open ? 0 : -1}
                onClick={() => {
                  if (!isCurrent) void switchTo(ws.workspaceId)
                  closeMenu(true)
                }}
                className={`flex min-h-[44px] w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-body-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer ${
                  isCurrent ? 'bg-surface-raised text-text' : 'text-text hover:bg-surface-raised'
                }`}
              >
                <WorkspaceBadge ws={ws} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-text">{ws.workspaceName}</span>
                  <span className="block truncate text-caption text-muted">
                    {ws.memberCount} member{ws.memberCount === 1 ? '' : 's'}
                    {ws.role === 'owner' ? ' · owner' : ''}
                  </span>
                </span>
                {isCurrent ? (
                  <Check className="size-4 shrink-0 text-primary" aria-label="Current" />
                ) : null}
              </button>
            )
          })}
        </div>
      </motion.div>

      {/* Pinned action footer */}
      <motion.div
        variants={activeItemVariants}
        className="shrink-0 border-t border-border bg-surface p-1.5"
      >
        <button
          type="button"
          role="menuitem"
          tabIndex={open ? 0 : -1}
          onClick={() => {
            closeMenu(false)
            void navigate('/workspaces/new')
          }}
          className="flex min-h-[40px] w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-body-sm text-muted transition-colors hover:bg-surface-raised hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
        >
          <Plus className="size-4 shrink-0 text-muted" aria-hidden />
          <span className="truncate">New team workspace</span>
        </button>
        <button
          type="button"
          role="menuitem"
          tabIndex={open ? 0 : -1}
          onClick={() => {
            closeMenu(false)
            void navigate('/workspaces/join')
          }}
          className="flex min-h-[40px] w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-body-sm text-muted transition-colors hover:bg-surface-raised hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
        >
          <Link2 className="size-4 shrink-0 text-muted" aria-hidden />
          <span className="truncate">Join with an invite link</span>
        </button>
        <button
          type="button"
          role="menuitem"
          tabIndex={open ? 0 : -1}
          onClick={() => {
            closeMenu(false)
            void navigate('/settings/workspace')
          }}
          className="flex min-h-[40px] w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-body-sm text-muted transition-colors hover:bg-surface-raised hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
        >
          <Settings2 className="size-4 shrink-0 text-muted" aria-hidden />
          <span className="truncate">Team settings</span>
        </button>
      </motion.div>
    </>
  )

  const sheetOpenDuration = reducedMotion ? 0 : DROPDOWN_OPEN_DURATION
  const sheetCloseDuration = reducedMotion ? 0 : DROPDOWN_CLOSE_DURATION

  return (
    <div className="relative w-full">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => {
          if (!open) updatePosition()
          setOpen((v) => !v)
        }}
        aria-expanded={open}
        aria-haspopup="menu"
        title={current.workspaceName}
        className="lift flex w-full items-center gap-2.5 rounded-xl border border-border bg-surface p-2 text-left transition-colors hover:border-border-hover hover:bg-surface-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
        data-testid="workspace-switcher"
      >
        <span className="sr-only">Switch workspace, current: </span>
        <WorkspaceBadge ws={current} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-body-sm font-medium text-text">
            {current.workspaceName}
          </span>
          <span className="block truncate text-caption text-muted">
            {current.memberCount} member{current.memberCount === 1 ? '' : 's'}
          </span>
        </span>
        <ChevronsUpDown className="size-4 shrink-0 text-muted" aria-hidden />
      </button>

      {typeof document !== 'undefined'
        ? createPortal(
            isMobile ? (
              <AnimatePresence>
                {open ? (
                  <>
                    <motion.div
                      key="ws-backdrop"
                      initial={{ opacity: 0 }}
                      animate={{
                        opacity: 1,
                        transition: { duration: sheetOpenDuration, ease: DROPDOWN_EASE },
                      }}
                      exit={{
                        opacity: 0,
                        transition: { duration: sheetCloseDuration, ease: DROPDOWN_EASE },
                      }}
                      onClick={() => closeMenu(true)}
                      aria-hidden="true"
                      className="fixed inset-0 z-[69] bg-black/55"
                    />
                    <motion.div
                      key="ws-sheet"
                      ref={menuRef}
                      role="menu"
                      aria-label="Your teams and workspaces"
                      data-testid="workspace-switcher-menu"
                      initial={{ opacity: 0, y: reducedMotion ? 0 : 16 }}
                      animate={{
                        opacity: 1,
                        y: 0,
                        transition: { duration: sheetOpenDuration, ease: DROPDOWN_EASE },
                      }}
                      exit={{
                        opacity: 0,
                        y: reducedMotion ? 0 : 16,
                        transition: { duration: sheetCloseDuration, ease: DROPDOWN_EASE },
                      }}
                      className="fixed inset-x-0 bottom-0 z-[70] flex max-h-[75vh] flex-col overflow-hidden rounded-t-[20px] border-t border-border bg-surface shadow-2xl pb-[env(safe-area-inset-bottom,0px)]"
                    >
                      <div className="mx-auto mt-2 h-1 w-9 shrink-0 rounded-full bg-border-strong" />
                      {menuContent}
                    </motion.div>
                  </>
                ) : null}
              </AnimatePresence>
            ) : pos ? (
              <motion.div
                ref={menuRef}
                role="menu"
                aria-label="Your teams and workspaces"
                aria-hidden={menuMotion['aria-hidden']}
                inert={menuMotion.inert}
                data-testid="workspace-switcher-menu"
                initial={menuMotion.initial}
                animate={menuMotion.animate}
                variants={menuMotion.wrapperVariants}
                style={{
                  position: 'fixed',
                  top: pos.top,
                  bottom: pos.bottom,
                  left: pos.left,
                  width: pos.width,
                  ...menuMotion.style,
                }}
                className="z-[70] flex max-h-[70vh] flex-col overflow-hidden rounded-[16px] border border-border bg-surface shadow-2xl"
              >
                {menuContent}
              </motion.div>
            ) : null,
            document.body,
          )
        : null}
    </div>
  )
}

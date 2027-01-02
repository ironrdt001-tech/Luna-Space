import { Check, ChevronDown } from 'lucide-react'
import { motion } from 'motion/react'
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { iconVariants, useMenuMotion } from './staggered-variants'

export interface SelectOption {
  value: string
  label: string
  icon?: React.ComponentType<{ className?: string }>
}

export interface SelectGroup {
  label: string
  options: SelectOption[]
}

interface MenuCoords {
  top?: number
  bottom?: number
  left: number
  minWidth: number
  maxWidth: number
  maxHeight: number
  flipped: boolean
}

const VIEWPORT_PAD = 12
const GAP = 6

export function CustomSelect({
  id,
  value,
  onChange,
  options,
  groups,
  placeholder = 'Select an option',
  ariaLabel,
  className = '',
  buttonClassName,
  align = 'left',
  disabled = false,
}: {
  id?: string
  value: string
  onChange: (value: string) => void
  options?: SelectOption[]
  groups?: SelectGroup[]
  placeholder?: string
  ariaLabel?: string
  className?: string
  buttonClassName?: string
  align?: 'left' | 'right'
  disabled?: boolean
}) {
  const listboxId = useId()
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  const [coords, setCoords] = useState<MenuCoords | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLUListElement>(null)

  const allOptions: SelectOption[] = useMemo(
    () => options ?? groups?.flatMap((g) => g.options) ?? [],
    [options, groups],
  )
  const selectedIndex = useMemo(
    () => allOptions.findIndex((o) => o.value === value),
    [allOptions, value],
  )
  const currentOption = selectedIndex >= 0 ? allOptions[selectedIndex] : undefined
  const displayLabel = currentOption ? currentOption.label : placeholder

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current
    if (!trigger) return
    const rect = trigger.getBoundingClientRect()
    const vw = window.innerWidth
    const vh = window.innerHeight
    const spaceBelow = vh - rect.bottom - VIEWPORT_PAD - GAP
    const spaceAbove = rect.top - VIEWPORT_PAD - GAP
    const flipped = spaceBelow < 220 && spaceAbove > spaceBelow
    const available = flipped ? spaceAbove : spaceBelow
    const maxHeight = Math.min(320, Math.max(120, Math.floor(available)))
    const maxWidth = Math.max(160, Math.min(448, vw - VIEWPORT_PAD * 2))
    const minWidth = Math.min(Math.max(rect.width, 160), maxWidth)

    let left = align === 'right' ? rect.right - minWidth : rect.left
    left = Math.max(VIEWPORT_PAD, Math.min(left, vw - minWidth - VIEWPORT_PAD))

    setCoords(
      flipped
        ? {
            bottom: Math.max(VIEWPORT_PAD, vh - rect.top + GAP),
            left,
            minWidth,
            maxWidth,
            maxHeight,
            flipped: true,
          }
        : {
            top: Math.max(VIEWPORT_PAD, rect.bottom + GAP),
            left,
            minWidth,
            maxWidth,
            maxHeight,
            flipped: false,
          },
    )
  }, [align])

  const openMenu = useCallback(() => {
    updatePosition()
    setActiveIndex(selectedIndex >= 0 ? selectedIndex : allOptions.length > 0 ? 0 : -1)
    setOpen(true)
  }, [allOptions.length, selectedIndex, updatePosition])

  const closeMenu = useCallback((restoreFocus = false) => {
    setOpen(false)
    if (restoreFocus) {
      requestAnimationFrame(() => triggerRef.current?.focus())
    }
  }, [])

  const selectIndex = useCallback(
    (idx: number) => {
      const opt = allOptions[idx]
      if (!opt) return
      onChange(opt.value)
      closeMenu(true)
    },
    [allOptions, closeMenu, onChange],
  )

  const handleToggle = () => {
    if (open) closeMenu(false)
    else openMenu()
  }

  // Keep menu anchored on scroll / resize and clamp width after content mounts
  useLayoutEffect(() => {
    if (!open) return
    updatePosition()
    const onReflow = () => updatePosition()
    window.addEventListener('resize', onReflow)
    window.addEventListener('scroll', onReflow, true)
    return () => {
      window.removeEventListener('resize', onReflow)
      window.removeEventListener('scroll', onReflow, true)
    }
  }, [open, updatePosition])

  // Move focus into listbox and scroll the selected/active option into view
  useEffect(() => {
    if (!open) return
    const raf = requestAnimationFrame(() => {
      listRef.current?.focus({ preventScroll: true })
      const target = listRef.current?.querySelector<HTMLElement>(
        `[data-opt-index="${activeIndex}"]`,
      )
      target?.scrollIntoView({ block: 'nearest' })
    })
    return () => cancelAnimationFrame(raf)
  }, [open, activeIndex])

  // Outside click and capture-phase Escape/keyboard navigation (prevents closing parent Dialog!)
  useEffect(() => {
    if (!open) return

    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node
      if (containerRef.current?.contains(target) || menuRef.current?.contains(target)) return
      closeMenu(false)
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        e.stopImmediatePropagation()
        closeMenu(true)
        return
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        e.stopPropagation()
        setActiveIndex((prev) =>
          allOptions.length === 0 ? -1 : prev < allOptions.length - 1 ? prev + 1 : 0,
        )
        return
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault()
        e.stopPropagation()
        setActiveIndex((prev) =>
          allOptions.length === 0 ? -1 : prev > 0 ? prev - 1 : allOptions.length - 1,
        )
        return
      }
      if (e.key === 'Home') {
        e.preventDefault()
        e.stopPropagation()
        if (allOptions.length > 0) setActiveIndex(0)
        return
      }
      if (e.key === 'End') {
        e.preventDefault()
        e.stopPropagation()
        if (allOptions.length > 0) setActiveIndex(allOptions.length - 1)
        return
      }
      if (e.key === 'Enter' || e.key === ' ') {
        if (activeIndex >= 0 && activeIndex < allOptions.length) {
          e.preventDefault()
          e.stopPropagation()
          selectIndex(activeIndex)
        }
        return
      }
      if (e.key === 'Tab') {
        closeMenu(false)
        return
      }
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const ch = e.key.toLowerCase()
        const start = activeIndex >= 0 ? activeIndex + 1 : 0
        const foundAfter = allOptions.findIndex(
          (o, i) => i >= start && o.label.toLowerCase().startsWith(ch),
        )
        const foundAny =
          foundAfter >= 0
            ? foundAfter
            : allOptions.findIndex((o) => o.label.toLowerCase().startsWith(ch))
        if (foundAny >= 0) setActiveIndex(foundAny)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    window.addEventListener('keydown', handleKeyDown, true)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      window.removeEventListener('keydown', handleKeyDown, true)
    }
  }, [open, allOptions, activeIndex, closeMenu, selectIndex])

  const menuMotion = useMenuMotion(open, { originY: coords?.flipped ? 1 : 0 })

  const renderOption = (opt: SelectOption, flatIndex: number) => {
    const isSelected = opt.value === value
    const isActive = flatIndex === activeIndex
    return (
      <li
        key={opt.value}
        id={`${listboxId}-opt-${flatIndex}`}
        data-opt-index={flatIndex}
        role="option"
        aria-selected={isSelected}
        onMouseEnter={() => setActiveIndex(flatIndex)}
        onClick={() => selectIndex(flatIndex)}
        className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-body-sm transition-colors list-none ${
          isSelected
            ? 'bg-primary-subtle font-medium text-primary'
            : isActive
              ? 'bg-surface-raised text-text'
              : 'text-text hover:bg-surface-raised hover:text-text'
        }`}
      >
        <span className="truncate">{opt.label}</span>
        {isSelected ? <Check className="size-4 shrink-0 text-primary" aria-hidden /> : null}
      </li>
    )
  }

  let runningIndex = 0

  return (
    <div ref={containerRef} className={`relative text-left ${open ? 'z-50' : 'z-10'} ${className}`}>
      <motion.div animate={open ? 'open' : 'closed'} className="relative w-full">
        <button
          id={id}
          ref={triggerRef}
          type="button"
          disabled={disabled}
          onClick={handleToggle}
          onKeyDown={(e) => {
            if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
              e.preventDefault()
              openMenu()
            }
          }}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={open ? listboxId : undefined}
          aria-label={id ? undefined : ariaLabel ? `${ariaLabel}: ${displayLabel}` : undefined}
          className={
            buttonClassName ??
            'flex w-full items-center justify-between gap-2 rounded-xl border border-border bg-surface px-3.5 py-2 text-body-sm text-text transition-all hover:bg-surface-raised focus:border-primary focus:ring-2 focus:ring-primary/25 outline-none disabled:opacity-50'
          }
        >
          <span className="truncate">{displayLabel}</span>
          <motion.span variants={iconVariants} className="inline-flex shrink-0">
            <ChevronDown className="size-4 text-muted" aria-hidden />
          </motion.span>
        </button>
      </motion.div>

      {typeof document !== 'undefined' && open && coords
        ? createPortal(
            <motion.div
              ref={menuRef}
              initial={menuMotion.initial}
              animate={menuMotion.animate}
              variants={menuMotion.wrapperVariants}
              style={{
                position: 'fixed',
                top: coords.top,
                bottom: coords.bottom,
                left: coords.left,
                minWidth: coords.minWidth,
                maxWidth: coords.maxWidth,
                ...menuMotion.style,
              }}
              className="z-[70] w-max overflow-hidden rounded-2xl border border-border bg-surface p-1.5 shadow-2xl"
            >
              <ul
                ref={listRef}
                id={listboxId}
                role="listbox"
                tabIndex={-1}
                aria-label={ariaLabel}
                aria-activedescendant={
                  activeIndex >= 0 ? `${listboxId}-opt-${activeIndex}` : undefined
                }
                style={{ maxHeight: `${coords.maxHeight}px` }}
                className="flex flex-col gap-0.5 overflow-y-auto overflow-x-hidden pr-0.5 overscroll-contain outline-none"
              >
                {groups
                  ? groups.map((group) => (
                      <li
                        key={group.label}
                        role="presentation"
                        className="flex flex-col gap-0.5 list-none"
                      >
                        <span className="px-2.5 py-1 text-[11px] font-semibold tracking-wider text-muted uppercase select-none">
                          {group.label}
                        </span>
                        <ul role="group" aria-label={group.label} className="flex flex-col gap-0.5">
                          {group.options.map((opt) => renderOption(opt, runningIndex++))}
                        </ul>
                      </li>
                    ))
                  : options?.map((opt) => renderOption(opt, runningIndex++))}
              </ul>
            </motion.div>,
            document.body,
          )
        : null}
    </div>
  )
}

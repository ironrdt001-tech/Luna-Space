import { Check, ChevronDown } from 'lucide-react'
import { motion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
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

export function CustomSelect({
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
  const [open, setOpen] = useState(false)
  const [openUpward, setOpenUpward] = useState(false)
  const [maxMenuHeight, setMaxMenuHeight] = useState(300)
  const containerRef = useRef<HTMLDivElement>(null)

  // Flatten options for value lookup
  const allOptions: SelectOption[] = options ?? groups?.flatMap((g) => g.options) ?? []
  const currentOption = allOptions.find((o) => o.value === value)
  const displayLabel = currentOption ? currentOption.label : placeholder

  const handleToggle = () => {
    if (!open && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect()
      const spaceBelow = window.innerHeight - rect.bottom - 16
      const spaceAbove = rect.top - 16
      const shouldOpenUp = spaceBelow < 260 && spaceAbove > spaceBelow
      setOpenUpward(shouldOpenUp)
      const available = shouldOpenUp ? spaceAbove : spaceBelow
      setMaxMenuHeight(Math.min(320, Math.max(160, Math.floor(available))))
    }
    setOpen((prev) => !prev)
  }

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }

    if (open) {
      document.addEventListener('mousedown', handleClickOutside)
      document.addEventListener('keydown', handleKeyDown)
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  const menuMotion = useMenuMotion(open, { originY: openUpward ? 1 : 0 })
  const alignmentClass = align === 'right' ? 'right-0' : 'left-0'
  const positionClass = openUpward ? 'bottom-full mb-1.5' : 'top-full mt-1.5'

  return (
    <div ref={containerRef} className={`relative text-left ${open ? 'z-50' : 'z-10'} ${className}`}>
      <motion.div animate={open ? 'open' : 'closed'} className="relative w-full">
        <button
          type="button"
          disabled={disabled}
          onClick={handleToggle}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-label={ariaLabel}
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

        {/* Dropdown Popover Container with Strict Overflow Clipping */}
        <motion.div
          initial={menuMotion.initial}
          animate={menuMotion.animate}
          variants={menuMotion.wrapperVariants}
          aria-hidden={menuMotion['aria-hidden']}
          style={menuMotion.style}
          className={`absolute ${positionClass} z-50 min-w-full w-max max-w-md overflow-hidden rounded-2xl border border-border bg-surface/98 p-1.5 shadow-2xl backdrop-blur-2xl ${alignmentClass}`}
        >
          <ul
            role="listbox"
            aria-label={ariaLabel}
            style={{ maxHeight: `${maxMenuHeight}px` }}
            className="flex flex-col gap-0.5 overflow-y-auto overflow-x-hidden pr-0.5 overscroll-contain"
          >
            {groups
              ? groups.map((group) => (
                  <li key={group.label} className="flex flex-col gap-0.5 list-none">
                    <span className="px-2.5 py-1 text-[11px] font-semibold tracking-wider text-muted uppercase select-none">
                      {group.label}
                    </span>
                    {group.options.map((opt) => {
                      const isSelected = opt.value === value
                      return (
                        <div
                          key={opt.value}
                          role="option"
                          aria-selected={isSelected}
                          onClick={() => {
                            onChange(opt.value)
                            setOpen(false)
                          }}
                          className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-body-sm transition-colors ${
                            isSelected
                              ? 'bg-primary-subtle font-medium text-primary'
                              : 'text-text hover:bg-surface-raised hover:text-text'
                          }`}
                        >
                          <span className="truncate">{opt.label}</span>
                          {isSelected ? (
                            <Check className="size-4 shrink-0 text-primary" aria-hidden />
                          ) : null}
                        </div>
                      )
                    })}
                  </li>
                ))
              : options?.map((opt) => {
                  const isSelected = opt.value === value
                  return (
                    <li
                      key={opt.value}
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => {
                        onChange(opt.value)
                        setOpen(false)
                      }}
                      className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-body-sm transition-colors list-none ${
                        isSelected
                          ? 'bg-primary-subtle font-medium text-primary'
                          : 'text-text hover:bg-surface-raised hover:text-text'
                      }`}
                    >
                      <span className="truncate">{opt.label}</span>
                      {isSelected ? (
                        <Check className="size-4 shrink-0 text-primary" aria-hidden />
                      ) : null}
                    </li>
                  )
                })}
          </ul>
        </motion.div>
      </motion.div>
    </div>
  )
}

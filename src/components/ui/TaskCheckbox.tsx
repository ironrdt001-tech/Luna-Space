import { useRef } from 'react'

export interface TaskCheckboxProps {
  checked: boolean
  taskTitle: string
  onToggle: (nextChecked: boolean, originEl: HTMLButtonElement | null) => void
  disabled?: boolean
  className?: string
}

/**
 * Shared accessible circular task checkbox (22px visual circle inside a 44px touch target).
 * Used on My tasks (/tasks), Home's My tasks card, and shared task lists.
 */
export function TaskCheckbox({
  checked,
  taskTitle,
  onToggle,
  disabled = false,
  className = '',
}: TaskCheckboxProps) {
  const btnRef = useRef<HTMLButtonElement>(null)

  const handleToggle = () => {
    if (disabled) return
    onToggle(!checked, btnRef.current)
  }

  return (
    <button
      ref={btnRef}
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={checked ? `Mark "${taskTitle}" as incomplete` : `Mark "${taskTitle}" as done`}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation()
        handleToggle()
      }}
      onKeyDown={(e) => {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault()
          e.stopPropagation()
          handleToggle()
        }
      }}
      className={`group -ml-2 inline-flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-btn-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer ${className}`}
    >
      <span
        aria-hidden="true"
        className={`inline-flex size-[22px] items-center justify-center rounded-full border-[1.75px] transition-colors duration-150 ${
          checked
            ? 'task-check-pop border-btn-primary bg-btn-primary text-on-btn-primary'
            : 'border-border-strong bg-transparent group-hover:border-btn-primary'
        }`}
      >
        {checked ? (
          <svg
            viewBox="0 0 14 14"
            className="size-3.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M2.75 7.25L5.6 10.1L11.25 4.1" className="task-check-stroke" />
          </svg>
        ) : null}
      </span>
    </button>
  )
}

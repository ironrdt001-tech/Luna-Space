import { Plus } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from '@/components/ui/Button'

export interface HeaderCreateAction {
  label: string
  onClick: () => void
  loading?: boolean
  icon?: ReactNode
}

export interface PageHeaderProps {
  id?: string
  eyebrow?: string
  title: ReactNode
  titleTestId?: string
  /**
   * Primary create button shown at the far right of the header.
   * When `isEmpty` is true, it automatically switches to the outlined secondary style
   * so the empty state's CTA remains the single amber primary action on the page.
   */
  createAction?: HeaderCreateAction
  isEmpty?: boolean
  /** Optional extra actions rendered to the left of the create button (e.g. Calendar Sync). */
  secondaryActions?: ReactNode
  /** Optional custom action slot when not using `createAction`. */
  action?: ReactNode
  className?: string
}

/** Shared top-of-page header with a consistent top-right action slot and empty-state demotion. */
export function PageHeader({
  id,
  eyebrow,
  title,
  titleTestId,
  createAction,
  isEmpty = false,
  secondaryActions,
  action,
  className = '',
}: PageHeaderProps) {
  return (
    <div className={`flex flex-wrap items-center gap-3 ${className}`}>
      <div className="min-w-[12rem] flex-1">
        {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
        <h1 id={id} className="font-sans text-h1" data-testid={titleTestId}>
          {title}
        </h1>
      </div>
      {secondaryActions || createAction || action ? (
        <div className="flex shrink-0 items-center gap-2">
          {secondaryActions}
          {createAction ? (
            <Button
              variant={isEmpty ? 'secondary' : 'primary'}
              icon={createAction.icon ?? <Plus className="size-4" aria-hidden />}
              loading={createAction.loading}
              onClick={createAction.onClick}
              className="transition-[background-color,border-color,color,box-shadow,transform] duration-150"
            >
              {createAction.label}
            </Button>
          ) : (
            action
          )}
        </div>
      ) : null}
    </div>
  )
}

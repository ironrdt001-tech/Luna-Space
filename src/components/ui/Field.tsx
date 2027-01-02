import {
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
  type Ref,
} from 'react'
import { CustomSelect } from './CustomSelect'

const control =
  'w-full h-11 min-h-[44px] rounded-xl border border-border bg-surface px-3 text-body text-text placeholder:text-muted transition-colors outline-none hover:border-border-hover focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 aria-[invalid=true]:border-danger'

interface FieldShellProps {
  label: string
  error?: string | undefined
  hint?: ReactNode
  children: (ids: { id: string; describedBy: string | undefined }) => ReactNode
}

/** Label, control, hint and error wired together for screen readers (UI spec §7, §23). */
export function FieldShell({ label, error, hint, children }: FieldShellProps) {
  const id = useId()
  const hintId = hint ? `${id}-hint` : undefined
  const errorId = error ? `${id}-error` : undefined
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined
  return (
    <div>
      <label htmlFor={id} className="mb-2 block text-body-sm font-medium text-muted">
        {label}
      </label>
      {children({ id, describedBy })}
      {hint ? (
        <p id={hintId} className="mt-1.5 text-caption text-muted">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="mt-1.5 text-caption text-danger">
          {error}
        </p>
      ) : null}
    </div>
  )
}

interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'prefix'> {
  label: string
  error?: string | undefined
  hint?: ReactNode
  prefix?: ReactNode
  ref?: Ref<HTMLInputElement>
}

export function TextField({
  label,
  error,
  hint,
  prefix,
  className = '',
  ref,
  ...rest
}: TextFieldProps) {
  return (
    <FieldShell label={label} error={error} hint={hint}>
      {({ id, describedBy }) =>
        prefix ? (
          <div
            className={`flex h-11 min-h-[44px] w-full items-center rounded-xl border border-border bg-surface px-3 text-body text-text transition-colors hover:border-border-hover focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20 ${
              error ? 'border-danger' : ''
            } ${className}`}
          >
            <span aria-hidden="true" className="mr-1 select-none text-body text-muted">
              {prefix}
            </span>
            <input
              id={id}
              ref={ref}
              aria-invalid={error ? true : undefined}
              aria-describedby={describedBy}
              className="h-full min-w-0 flex-1 bg-transparent text-body text-text placeholder:text-muted outline-none"
              {...rest}
            />
          </div>
        ) : (
          <input
            id={id}
            ref={ref}
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy}
            className={`${control} ${className}`}
            {...rest}
          />
        )
      }
    </FieldShell>
  )
}

export interface TextAreaFieldProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: string
  error?: string | undefined
  hint?: ReactNode
  ref?: Ref<HTMLTextAreaElement>
}

export function TextAreaField({
  label,
  error,
  hint,
  className = '',
  ref,
  ...rest
}: TextAreaFieldProps) {
  return (
    <FieldShell label={label} error={error} hint={hint}>
      {({ id, describedBy }) => (
        <textarea
          id={id}
          ref={ref}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={`w-full min-h-[96px] rounded-xl border border-border bg-surface px-3 py-2 text-body text-text placeholder:text-muted transition-colors outline-none hover:border-border-hover focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 aria-[invalid=true]:border-danger resize-y ${className}`}
          {...rest}
        />
      )}
    </FieldShell>
  )
}

interface SelectFieldProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'onChange'> {
  label: string
  error?: string | undefined
  hint?: ReactNode
  ref?: Ref<HTMLSelectElement>
  options: { value: string; label: string }[]
  align?: 'left' | 'right'
  onChange?: (e: React.ChangeEvent<HTMLSelectElement>) => void
}

export function SelectField({
  label,
  error,
  hint,
  options,
  className = '',
  align = 'left',
  value,
  onChange,
  disabled,
  name,
}: SelectFieldProps) {
  const strValue = String(value ?? options[0]?.value ?? '')
  return (
    <FieldShell label={label} error={error} hint={hint}>
      {({ id }) => (
        <div className={`relative ${className}`}>
          <CustomSelect
            id={id}
            ariaLabel={label}
            value={strValue}
            disabled={disabled}
            align={align}
            options={options}
            onChange={(val) => {
              if (onChange) {
                const syntheticEvent = {
                  target: { value: val, name },
                  currentTarget: { value: val, name },
                  preventDefault: () => {},
                  stopPropagation: () => {},
                } as unknown as React.ChangeEvent<HTMLSelectElement>
                onChange(syntheticEvent)
              }
            }}
            buttonClassName="w-full min-w-0 h-11 min-h-[44px] flex items-center justify-between gap-2 rounded-xl border border-border bg-surface px-3 text-body text-text transition-colors outline-none hover:border-border-hover focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 disabled:opacity-50"
          />
        </div>
      )}
    </FieldShell>
  )
}

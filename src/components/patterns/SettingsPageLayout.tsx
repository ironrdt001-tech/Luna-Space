import type { ReactNode } from 'react'

interface SettingsPageLayoutProps {
  id: string
  title: string
  headerExtra?: ReactNode
  children: ReactNode
}

/** Shared centered container and header spacing across all Settings pages. */
export function SettingsPageLayout({ id, title, headerExtra, children }: SettingsPageLayoutProps) {
  return (
    <section aria-labelledby={id} className="mx-auto w-full max-w-[720px]">
      <div className="mb-8 flex items-center justify-between gap-4">
        <h1 id={id} className="font-sans text-h1 text-text">
          {title}
        </h1>
        {headerExtra}
      </div>
      <div className="space-y-6">{children}</div>
    </section>
  )
}

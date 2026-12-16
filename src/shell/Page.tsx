import type { ReactNode } from 'react'
import { SidebarTrigger } from '@/components/ui/sidebar'
import { cn } from '@/lib/utils'

type PageProps = {
  /** Text or a breadcrumb; rendered as the page's h1. */
  title: ReactNode
  /** Page controls, right-aligned in the header. */
  actions?: ReactNode
  /** Classes for the content area under the header. */
  className?: string
  children: ReactNode
}

/** Frame for every screen in the shell: a header with the sidebar toggle, title and actions, then content filling the height. */
export function Page({ title, actions, className, children }: PageProps) {
  return (
    <div className="flex h-dvh min-w-0 flex-col px-4 pt-3 pb-4 lg:px-6">
      <header className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-2">
        <SidebarTrigger className="-ml-2 size-9 text-muted" />
        <h1 className="mr-auto flex min-w-0 items-center max-sm:max-w-[calc(100%-2.5rem)] gap-2 text-lg font-semibold tracking-tight">{title}</h1>
        {actions}
      </header>
      <div className={cn('mt-3 flex min-h-0 flex-1 flex-col', className)}>{children}</div>
    </div>
  )
}

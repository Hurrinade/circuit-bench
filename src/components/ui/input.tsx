import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

// shadcn/ui Input.
export function Input({ className, ...props }: ComponentProps<'input'>) {
  return (
    <input
      className={cn('min-h-10 w-full rounded-md border border-border bg-background px-3 text-sm text-foreground placeholder:text-muted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent disabled:opacity-45', className)}
      {...props}
    />
  )
}

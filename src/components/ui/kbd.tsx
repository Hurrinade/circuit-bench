import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

// shadcn/ui Kbd, styled as a raised key on this app's palette.

export function Kbd({ className, ...props }: ComponentProps<'kbd'>) {
  return (
    <kbd
      className={cn('inline-flex h-5.5 w-fit items-center rounded-[5px] border border-b-2 border-border bg-raised px-1.5 font-mono text-[11.5px] font-medium whitespace-nowrap text-foreground select-none', className)}
      {...props}
    />
  )
}

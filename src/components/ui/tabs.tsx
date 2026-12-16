import * as TabsPrimitive from '@radix-ui/react-tabs'
import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

// shadcn/ui Tabs, styled as underlined text. Trimmed to the parts this app uses.

export const Tabs = TabsPrimitive.Root
export const TabsContent = TabsPrimitive.Content

export function TabsList({ className, ...props }: ComponentProps<typeof TabsPrimitive.List>) {
  return <TabsPrimitive.List className={cn('flex items-center gap-3.5', className)} {...props} />
}

export function TabsTrigger({ className, ...props }: ComponentProps<typeof TabsPrimitive.Trigger>) {
  return (
    <TabsPrimitive.Trigger
      className={cn('-my-2 inline-flex min-h-8 items-center gap-1.5 border-b-[1.5px] border-transparent text-muted transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent data-[state=active]:border-accent data-[state=active]:text-foreground', className)}
      {...props}
    />
  )
}

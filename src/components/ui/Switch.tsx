import * as SwitchPrimitive from '@radix-ui/react-switch'
import { clsx } from 'clsx'
import type { ComponentProps } from 'react'
import { twMerge } from 'tailwind-merge'

// shadcn/ui Switch.

export function Switch({ className, ...props }: ComponentProps<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root
      className={twMerge(clsx('peer inline-flex h-5 w-9 shrink-0 items-center rounded-full border border-transparent bg-border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-45 data-[state=checked]:bg-warning', className))}
      {...props}
    >
      <SwitchPrimitive.Thumb className="pointer-events-none block size-4 rounded-full bg-foreground shadow-sm transition-transform data-[state=checked]:translate-x-4 data-[state=checked]:bg-background data-[state=unchecked]:translate-x-0.5" />
    </SwitchPrimitive.Root>
  )
}

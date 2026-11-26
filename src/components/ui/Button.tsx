import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import { clsx } from 'clsx'
import type { ComponentProps } from 'react'
import { twMerge } from 'tailwind-merge'

const buttonVariants = cva(
  'inline-flex min-h-10 items-center justify-center gap-2 rounded-md px-3.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:pointer-events-none disabled:opacity-45',
  {
    variants: {
      variant: {
        default: 'bg-accent text-accent-foreground hover:bg-accent/85',
        outline: 'border border-border hover:border-muted/70 hover:bg-raised',
        ghost: 'text-muted hover:bg-raised hover:text-foreground',
      },
    },
    defaultVariants: { variant: 'default' },
  },
)

export function Button({
  asChild,
  className,
  variant,
  type = 'button',
  ...props
}: ComponentProps<'button'> & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Component = asChild ? Slot : 'button'

  return <Component type={asChild ? undefined : type} className={twMerge(clsx(buttonVariants({ variant }), className))} {...props} />
}

import { BookOpen, Minus } from 'lucide-react'
import { useId, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { handleClasses } from './BoardFront'
import { coreLook, gridCores, type Core, type Phases } from './model'

type Part = { key: string; swatch: ReactNode; name: string; mark?: string; text: string }

const handle = (kind: keyof typeof handleClasses) => (
  <span className="flex h-5 w-3 items-start justify-center rounded-xs bg-plastic pt-1"><span className={cn('h-1.5 w-2 rounded-xs', handleClasses[kind])} /></span>
)

/** A dot in a conductor's insulation colour; colours come from `coreLook`, so they stay inline. */
const dot = (core: Core) => {
  const { color, stripe } = coreLook[core]
  return <span key={core} className="size-2.5 rounded-full" style={{ background: stripe ? `linear-gradient(90deg, ${color} 50%, ${stripe} 50%)` : color }} />
}

const bar = (core: 'N' | 'PE') => <span className="h-2 w-5 rounded-xs" style={{ background: coreLook[core].color }} />

function partsFor(phases: Phases): Part[] {
  const three = phases === 3
  return [
    {
      key: 'main',
      swatch: handle('main'),
      name: 'Main switch',
      mark: 'Q',
      text: `Cuts the whole board off the grid, ${three ? 'L1, L2, L3 and N' : 'L and N'} at once. Switch it off before touching the wiring. It protects nothing; it only isolates.`,
    },
    {
      key: 'rcd',
      swatch: handle('rcd'),
      name: 'RCD, 30 mA',
      mark: 'FI',
      text: 'Compares the current going out on the lines with what comes back on N. If 30 mA goes missing, through a person or to earth, it trips in a fraction of a second. It saves people, not cables: overloads and L to N shorts do not trip it. Every N behind it must come from its output. T tests it.',
    },
    {
      key: 'breaker',
      swatch: handle('breaker'),
      name: 'Breaker',
      mark: 'F',
      text: 'Protects one circuit\'s cable from overload and short circuit. The number is the current it carries: 10 A for lights, 16 A for sockets. B trips at once on 3 to 5 times that, C on 5 to 10 times, so motors and stoves can start without tripping it. Only the line goes through it.',
    },
    ...three ? [{
      key: 'breaker3',
      swatch: <span className="flex gap-px">{handle('breaker')}{handle('breaker')}{handle('breaker')}</span>,
      name: '3-pole breaker',
      mark: 'F',
      text: 'Three breakers with one handle, for a 3-phase load such as a stove: a fault on any phase switches all three off.',
    }] : [],
    {
      key: 'comb',
      swatch: <span className="h-1.5 w-5 rounded-xs bg-copper" />,
      name: 'Comb bar',
      text: 'A copper bar with pins that feeds the inputs of a row of single-pole breakers from one wire, instead of a jumper to each.',
    },
    {
      key: 'n',
      swatch: bar('N'),
      name: 'N bar',
      text: 'Joins the neutrals. Feed it from the RCD\'s N output and bring every circuit\'s N back here.',
    },
    {
      key: 'pe',
      swatch: bar('PE'),
      name: 'PE bar',
      text: 'Earth. The grid PE comes in here and every circuit\'s PE goes out. It is never switched and never goes through the RCD.',
    },
    {
      key: 'colours',
      swatch: <span className="flex gap-0.5">{gridCores[phases].map(dot)}</span>,
      name: 'Wire colours',
      text: three ? 'L1 brown, L2 black, L3 grey, N blue, PE green-yellow.' : 'L brown, N blue, PE green-yellow.',
    },
  ]
}

type PartsCardProps = {
  phases: Phases
  open: boolean
  onOpenChange: (open: boolean) => void
}

/** What each part of a distribution board is for. Minimized it is a small Parts button. */
export function PartsCard({ phases, open, onOpenChange: setOpen }: PartsCardProps) {
  const listId = useId()

  if (!open) {
    return (
      <Button variant="outline" className="w-fit bg-surface/95" aria-expanded={false} aria-controls={listId} onClick={() => setOpen(true)}>
        <BookOpen className="size-4 text-muted" aria-hidden="true" /> Parts
      </Button>
    )
  }

  return (
    <div className="rounded-lg border border-border bg-surface/95 px-4 pt-2.5 pb-4 text-sm">
      <div className="mb-1.5 flex items-center justify-between">
        <h2 className="font-semibold">Parts</h2>
        <Button variant="ghost" className="-mr-2 min-h-9 px-2" aria-label="Minimize parts" aria-expanded aria-controls={listId} onClick={() => setOpen(false)}>
          <Minus className="size-4" aria-hidden="true" />
        </Button>
      </div>
      <dl id={listId} className="grid gap-3">
        {partsFor(phases).map((part) => (
          <div key={part.key} className="grid grid-cols-[2.25rem_1fr] gap-x-2">
            <dt className="col-start-2 flex items-baseline gap-1.5 font-medium">
              {part.name}
              {part.mark && <span className="font-mono text-xs font-normal text-muted">{part.mark}1</span>}
            </dt>
            <span aria-hidden="true" className="col-start-1 row-span-2 row-start-1 flex h-5 items-center">{part.swatch}</span>
            <dd className="col-start-2 text-muted">{part.text}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

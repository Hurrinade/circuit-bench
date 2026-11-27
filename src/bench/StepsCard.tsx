import { ListOrdered, Minus } from 'lucide-react'
import { useId, type ReactNode } from 'react'
import { Button } from '../components/ui/Button'
import type { Board, Conductor, WiringLesson } from './wiring'

const closeStep = {
  screw: (count: string) => `Tighten ${count} screw clamps`,
  lever: (count: string) => `Close ${count} terminal levers`,
}

/** A board heading (only when a lesson has several) or a numbered step. */
type Item = { key: string; heading: string } | { key: string; number: number; body: ReactNode }

function lessonSteps<W extends string, T extends string, B extends string>(lesson: WiringLesson<W, T, B>) {
  const boards = Object.values<Board & { id: B }>(lesson.boards)
  const conductors = Object.values<Conductor<T, B> & { id: W }>(lesson.conductors)
  const items: Item[] = []
  let count = 0
  const step = (key: string, body: ReactNode) => items.push({ key, number: ++count, body })

  for (const board of boards) {
    if (boards.length > 1) items.push({ key: board.id, heading: board.label })
    const wires = conductors.filter((conductor) => conductor.board === board.id)
    for (const wire of wires) {
      step(wire.id, (
        <>
          <span
            className="mr-1.5 inline-block size-2.5 rounded-full align-[-1px]"
            style={{ background: wire.stripe ? `linear-gradient(90deg, ${wire.color} 50%, ${wire.stripe} 50%)` : wire.color }}
            aria-hidden="true"
          />
          {wire.name} into {wire.terminals.map((id, index) => (
            <span key={id}>
              {index > 0 && ' or '}
              <kbd className="rounded bg-raised px-1.5 font-mono text-xs">{lesson.terminals[id].label}</kbd>
            </span>
          ))}
        </>
      ))
    }
    step(`${board.id}-close`, closeStep[board.clamp](wires.length === 2 ? 'both' : `all ${wires.length}`))
  }
  step('finish', lesson.finish)
  return items
}

type StepsCardProps<W extends string, T extends string, B extends string> = {
  lesson: WiringLesson<W, T, B>
  open: boolean
  onOpenChange: (open: boolean) => void
}

/**
 * Floating instructions for a lesson, built from its boards, wires and terminals.
 * Static on purpose: it never reveals whether the current wiring is right.
 * Minimized it is a small Steps button.
 */
export function StepsCard<W extends string, T extends string, B extends string>({ lesson, open, onOpenChange: setOpen }: StepsCardProps<W, T, B>) {
  const listId = useId()

  if (!open) {
    return (
      <Button variant="outline" className="bg-surface/95" aria-expanded={false} aria-controls={listId} onClick={() => setOpen(true)}>
        <ListOrdered className="size-4 text-muted" aria-hidden="true" /> Steps
      </Button>
    )
  }

  return (
    <div className="w-80 max-w-full rounded-lg border border-border bg-surface/95 px-4 pt-2.5 pb-4 text-sm">
      <div className="mb-1.5 flex items-center justify-between">
        <h2 className="font-semibold">Steps</h2>
        <Button variant="ghost" className="-mr-2 min-h-9 px-2" aria-label="Minimize steps" aria-expanded aria-controls={listId} onClick={() => setOpen(false)}>
          <Minus className="size-4" aria-hidden="true" />
        </Button>
      </div>
      <ol id={listId} className="grid gap-2">
        {lessonSteps(lesson).map((item) => 'heading' in item ? (
          <li key={item.key} className="mt-1 text-xs font-medium">{item.heading}</li>
        ) : (
          <li key={item.key} className="grid grid-cols-[1.25rem_1fr] gap-2">
            <span className="pt-px font-mono text-xs text-muted">{item.number}</span>
            <span>{item.body}</span>
          </li>
        ))}
      </ol>
    </div>
  )
}

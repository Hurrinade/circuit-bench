import { cn } from '@/lib/utils'
import { poleCount, specOf, type Board, type RailModule } from './model'

const widths = { 1: 'w-6', 2: 'w-12', 3: 'w-18', 4: 'w-24' } as const
/** Handle colour of each kind of module. */
export const handleClasses = { main: 'bg-handle-main', rcd: 'bg-handle-rcd', breaker: 'bg-handle-breaker' } as const

type BoardFrontProps = {
  board: Board
  isOn: (module: RailModule) => boolean
  onToggle: (module: RailModule) => void
  /** The RCD's T button. */
  onTest: (module: RailModule) => void
}

const widthOf = (module: RailModule) => widths[poleCount(module.type)]

/** The board with its cover on: only the handles show. Click a module to flip it; RCDs have a T button. */
export function BoardFront({ board, isOn, onToggle, onTest }: BoardFrontProps) {
  if (board.modules.length === 0) return <p className="text-sm text-muted">The rail is empty.</p>

  return (
    <div className="mx-auto w-fit max-w-full rounded-xl bg-plastic p-3 shadow-lg shadow-black/40">
      <div className="overflow-x-auto rounded-md bg-cabinet p-1.5">
        <div className="flex w-max gap-px">
          {board.modules.map((module) => {
            const spec = specOf(module)
            const on = isOn(module)
            return (
              <div key={module.id} className={cn('relative flex h-20 flex-col items-center justify-center rounded-sm bg-plastic', widthOf(module))}>
                <button
                  type="button"
                  aria-pressed={on}
                  aria-label={`${module.label} ${spec.name.toLowerCase()} ${spec.rating}`}
                  className="flex h-12 w-full items-center justify-center rounded-sm focus-visible:outline-2 focus-visible:outline-accent"
                  onClick={() => onToggle(module)}
                >
                  <span className={cn('flex h-11 w-4/5 max-w-14 flex-col rounded-sm bg-plastic-edge/60 p-0.5', on ? 'justify-start' : 'justify-end')}>
                    <span className={cn('h-4 rounded-xs', handleClasses[spec.kind])} />
                  </span>
                </button>
                <span className="font-mono text-[9px] leading-none font-semibold text-cabinet">{spec.rating}</span>
                {spec.kind === 'rcd' && (
                  <button
                    type="button"
                    aria-label={`Test ${module.label}`}
                    className="absolute top-0.5 right-0.5 flex size-5 items-center justify-center rounded-sm focus-visible:outline-2 focus-visible:outline-accent"
                    onClick={() => onTest(module)}
                  >
                    <span className="flex size-3 items-center justify-center rounded-xs bg-test-button text-[7px] font-bold text-cabinet">T</span>
                  </button>
                )}
              </div>
            )
          })}
        </div>
        <div className="mt-1 flex w-max gap-px">
          {board.modules.map((module) => (
            <span key={module.id} className={cn('truncate rounded-xs bg-foreground text-center font-mono text-[9px] text-cabinet', widthOf(module))}>{module.label}</span>
          ))}
        </div>
      </div>
    </div>
  )
}

import { RotateCcw, Trash2 } from 'lucide-react'
import { useState, type KeyboardEvent, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'
import { Page } from '@/shell/Page'
import { NoticeLine, type Notice } from '../bench/Notice'
import { StepsCard, type Step } from '../bench/StepsCard'
import { BoardFront } from './BoardFront'
import { BoardView, type Selection, type Tool } from './BoardView'
import { PartsCard } from './PartsCard'
import { coreLook, gridCores, jumperOf, pullWire, removeComb, removeModule, type Board, type BoardCable, type RailModule } from './model'

type BoardBenchProps = {
  title: ReactNode
  /** Header items before Reset. */
  actions?: ReactNode
  board: Board
  /** Circuit cables entering from below. */
  cables: readonly BoardCable[]
  onChange: (board: Board) => void
  onReset: () => void
  /** Whether modules can be added, moved and removed. */
  editableRail?: boolean
  /** Removes a circuit cable; circuits are fixed without it. */
  onRemoveCable?: (id: string) => void
  /** Wiring toolbar items before the wire colours, such as adding circuits. */
  tools?: ReactNode
  /** Why the wiring cannot change right now, if it cannot. */
  locked?: string | null
  isOn: (module: RailModule) => boolean
  onToggle: (module: RailModule) => void
  onTest: (module: RailModule) => void
  /** Under the front: what each circuit is doing. */
  status?: ReactNode
  steps?: readonly Step[]
  notice: Notice | null
  notify: (message: string) => void
}

/**
 * A distribution board screen: the closed front to switch modules and test the RCD, steps if any,
 * what each part is for, and the open board to wire. Phones show one at a time under tabs. Render with a `key` per board.
 */
export function BoardBench({ title, actions, board, cables, onChange, onReset, editableRail = false, onRemoveCable, tools, locked = null, isOn, onToggle, onTest, status, steps, notice, notify }: BoardBenchProps) {
  const [tool, setTool] = useState<Tool>({ kind: 'jumper', core: gridCores[board.phases][0] })
  const [selected, setSelected] = useState<Selection | null>(null)
  const [panel, setPanel] = useState(locked ? 'front' : 'wiring')
  const [stepsOpen, setStepsOpen] = useState(true)
  const [partsOpen, setPartsOpen] = useState(true)
  const removable = selected && removal(selected)

  function edit(result: Board | string) {
    if (locked) return notify(locked)
    if (typeof result === 'string') notify(result)
    else onChange(result)
  }

  /** What Remove does for a selection, or null when it does nothing. `run` gives the next board, why not, or null once done itself. */
  function removal({ kind, id }: Selection): { label: string; run: () => Board | string | null } | null {
    if (kind === 'module') return editableRail && board.modules.some((module) => module.id === id) ? { label: 'Remove module', run: () => removeModule(board, id) } : null
    if (kind === 'comb') return board.combs.some((comb) => comb.id === id) ? { label: 'Remove comb', run: () => removeComb(board, id) } : null
    if (kind === 'cable') {
      return onRemoveCable && cables.some((cable) => cable.id === id) ? { label: 'Remove circuit', run: () => {
        onRemoveCable(id)
        return null
      } } : null
    }
    if (!board.seats[id]) return null
    return { label: jumperOf(board, id) ? 'Remove wire' : 'Pull out', run: () => pullWire(board, id) }
  }

  function remove() {
    if (!removable) return
    if (locked) {
      notify(locked)
      return
    }
    const result = removable.run()
    if (result !== null) edit(result)
    if (typeof result !== 'string') setSelected(null)
  }

  function handleKey(event: KeyboardEvent) {
    if (event.key === 'Delete' || event.key === 'Backspace') remove()
    if (event.key === 'Escape') setSelected(null)
  }

  return (
    <Page
      title={title}
      actions={<>
        {actions}
        <Button variant="ghost" disabled={!!locked} onClick={() => {
          setSelected(null)
          onReset()
        }}><RotateCcw className="size-4" aria-hidden="true" /> Reset</Button>
      </>}
    >
      <Tabs value={panel} onValueChange={setPanel} className="mb-3 lg:hidden">
        <TabsList aria-label="View">
          <TabsTrigger value="front">Front</TabsTrigger>
          <TabsTrigger value="wiring">Wiring</TabsTrigger>
        </TabsList>
      </Tabs>

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-2 lg:grid-cols-[22rem_minmax(0,1fr)]">
        <aside aria-label="Front" className={cn('min-h-0 flex-col gap-2 overflow-y-auto lg:flex', panel === 'front' ? 'flex' : 'hidden')}>
          <section aria-labelledby="board-front" className="grid gap-4 rounded-lg bg-viewport p-3.5">
            <h2 id="board-front" className="text-xs font-medium">Front</h2>
            <BoardFront board={board} isOn={isOn} onToggle={onToggle} onTest={onTest} />
            {status}
          </section>
          {steps && <StepsCard steps={steps} open={stepsOpen} onOpenChange={setStepsOpen} />}
          <PartsCard phases={board.phases} open={partsOpen} onOpenChange={setPartsOpen} />
        </aside>

        <section
          aria-labelledby="board-wiring"
          tabIndex={-1}
          onKeyDown={handleKey}
          className={cn('min-h-0 flex-col rounded-lg bg-viewport outline-none lg:flex', panel === 'wiring' ? 'flex' : 'hidden')}
        >
          <div className="flex flex-wrap items-center gap-1 px-2.5 pt-2">
            <h2 id="board-wiring" className="mr-2 text-xs font-medium">Wiring</h2>
            {tools}
            {gridCores[board.phases].map((core) => {
              const look = coreLook[core]
              const active = tool.kind === 'jumper' && tool.core === core
              return (
                <Button
                  key={core}
                  variant="ghost"
                  aria-pressed={active}
                  className={cn('min-h-8 gap-1.5 px-2 text-xs', active && 'bg-raised text-foreground')}
                  onClick={() => setTool({ kind: 'jumper', core })}
                >
                  <span
                    aria-hidden="true"
                    className="size-2.5 rounded-full"
                    style={{ background: look.stripe ? `linear-gradient(90deg, ${look.color} 50%, ${look.stripe} 50%)` : look.color }}
                  />
                  {core}
                </Button>
              )
            })}
            <Button
              variant="ghost"
              aria-pressed={tool.kind === 'comb'}
              className={cn('min-h-8 gap-1.5 px-2 text-xs', tool.kind === 'comb' && 'bg-raised text-foreground')}
              onClick={() => setTool({ kind: 'comb' })}
            >
              <span aria-hidden="true" className="h-1.5 w-3.5 rounded-xs bg-copper" />Comb
            </Button>
            {removable && (
              <Button variant="ghost" className="ml-auto min-h-8 px-2 text-xs" onClick={remove}>
                <Trash2 className="size-3.5" aria-hidden="true" />{removable.label}
              </Button>
            )}
          </div>
          <div className="min-h-0 flex-1">
            <BoardView
              board={board}
              cables={cables}
              tool={tool}
              selected={selected}
              onSelect={setSelected}
              onEdit={edit}
              locked={locked}
              editableRail={editableRail && !locked}
              editableCables={onRemoveCable !== undefined}
              isOn={isOn}
            />
          </div>
        </section>
      </div>
      <NoticeLine notice={notice} className="mt-2 min-h-5" />
    </Page>
  )
}

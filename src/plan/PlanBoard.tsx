import { ChevronLeft } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import type { Notice } from '../bench/Notice'
import { BoardBench } from '../board/BoardBench'
import { boardProgress, clearWiring, forCables, type Board, type BoardCable, type Phases, type RailModule } from '../board/model'
import { cablesOf, otherEnd, type Device, type Layout } from './model'

type PlanBoardProps = {
  fed?: string[]
  status?: ReactNode
  backLabel?: string
  supply: Device
  layout: Layout
  board: Board
  power: boolean
  /** The plan's Power switch, repeated in the header. */
  powerSwitch: ReactNode
  /** Module positions; a module is on until set. */
  on: Partial<Record<string, boolean>>
  /** New positions, which the plan runs through protection while the power is on. */
  onPositions: (next: Partial<Record<string, boolean>>) => void
  onChange: (board: Board) => void
  onBack: () => void
  notice: Notice | null
  notify: (message: string, tone?: Notice['tone']) => void
}

/** The cables drawn to the supply, as the board sees them: entering from below, named after their far end. */
export function supplyCables(layout: Layout, supply: Device): BoardCable[] {
  return cablesOf(layout, supply.id).map((cable) => ({ id: cable.id, label: `To ${otherEnd(layout, cable, supply.id)?.label ?? '?'}`, cores: ['L', 'N', 'PE'] }))
}

/** The flat's main board: wire it with the power off, switch and test its modules with it on. Render with a `key`. */
export function PlanBoard({ fed, status, backLabel = 'Plan', supply, layout, board: saved, power, powerSwitch, on, onPositions, onChange, onBack, notice, notify }: PlanBoardProps) {
  const cables = supplyCables(layout, supply)
  // Older plans may still have seats for deleted cables.
  const board = forCables(saved, cables)
  const isOn = (module: RailModule) => on[module.id] ?? true
  const { done, total } = boardProgress(board, cables)

  function test(rcd: RailModule) {
    if (!power) notify('Turn the power on to test the RCD.')
    else if (!isOn(rcd)) notify(`Switch ${rcd.label} on first.`)
    else if (fed && !fed.includes(rcd.id)) notify(rcd.label + ' has no power at its input.')
    else {
      onPositions({ ...on, [rcd.id]: false })
      notify(`${rcd.label} tripped on test, as it should. Switch it back on.`, 'success')
    }
  }

  return (
    <BoardBench
      title={<>
        <button type="button" className="flex items-center gap-1 font-normal text-muted hover:text-foreground" onClick={onBack}>
          <ChevronLeft className="size-4.5" aria-hidden="true" />{backLabel}
        </button>
        <span aria-hidden="true" className="font-normal text-muted">/</span>
        <span className="truncate">Main board</span>
        <span className="font-mono text-xs font-normal text-muted">{board.phases === 3 ? '3~' : '1~'}</span>
      </>}
      actions={<>
        <span className={`font-mono text-xs ${done === total ? 'text-success' : 'text-warning'}`}>{done}/{total} tight</span>
        {powerSwitch}
      </>}
      board={board}
      cables={cables}
      onChange={onChange}
      onReset={() => onChange(clearWiring(board))}
      editableRail
      locked={power ? 'Turn the power off to work on the wiring.' : null}
      isOn={isOn}
      onToggle={(module) => onPositions({ ...on, [module.id]: !isOn(module) })}
      onTest={test}
      status={status ?? <p className="text-sm text-muted">{power ? 'Grid live. Breakers and RCDs trip on faults; switch them back on here.' : 'Power off. Wire the board, then turn the power on to test.'}</p>}
      notice={notice}
      notify={notify}
    />
  )
}

/** First open of the supply: pick the board that goes in. */
export function BoardPicker({ open, onOpenChange, onPick }: { open: boolean; onOpenChange: (open: boolean) => void; onPick: (phases: Phases) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogTitle>Main board</DialogTitle>
        <DialogDescription>Which supply should this floor simulate? It starts with a main switch, an RCD and a few breakers; add or remove modules on the board.</DialogDescription>
        <div className="mt-5 grid grid-cols-2 gap-2">
          <Button variant="outline" onClick={() => onPick(1)}>1-phase</Button>
          <Button variant="outline" onClick={() => onPick(3)}>3-phase</Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

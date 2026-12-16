import { Plus } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Kbd } from '@/components/ui/kbd'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useNotice } from '../bench/Notice'
import type { Step } from '../bench/StepsCard'
import { BoardBench } from './BoardBench'
import { boardNetwork, isFed, readOutlet, seatNode, settle, sideOf, type Link, type Load } from './circuit'
import { boardProgress, coreId, newBoard, removeCable, specOf, type Board, type BoardCable, type Core, type ModuleType, type Phases, type RailModule } from './model'

/** A circuit leaving the board, ending in something the front can show working. */
type Circuit = BoardCable & { kind: 'lamp' | 'socket' | 'stove' }
type Variant = { label: string; types: readonly ModuleType[]; circuits: readonly Circuit[]; kinds: readonly Circuit['kind'][]; steps: readonly ReactNode[] }
/** One variant's board and the circuits leaving it. */
type Bench = { board: Board; circuits: readonly Circuit[] }

const circuitKinds = {
  lamp: { name: 'Lights', cores: ['L', 'N', 'PE'] },
  socket: { name: 'Sockets', cores: ['L', 'N', 'PE'] },
  stove: { name: 'Stove', cores: ['L1', 'L2', 'L3', 'N', 'PE'] },
} as const satisfies Record<Circuit['kind'], { name: string; cores: readonly Core[] }>

const lights: Circuit = { id: 'lights', label: 'Lights', kind: 'lamp', cores: circuitKinds.lamp.cores }
const kitchen: Circuit = { id: 'kitchen', label: 'Kitchen sockets', kind: 'socket', cores: circuitKinds.socket.cores }
const rooms: Circuit = { id: 'rooms', label: 'Room sockets', kind: 'socket', cores: circuitKinds.socket.cores }
const stove: Circuit = { id: 'stove', label: 'Stove', kind: 'stove', cores: circuitKinds.stove.cores }
const maxCircuits = 8

const finish = <>Switch <Kbd>Q1</Kbd>, <Kbd>FI1</Kbd> and the breakers on, then press <Kbd>T</Kbd> on <Kbd>FI1</Kbd></>

// Module labels in the steps follow the order newBoard numbers them in.
const variants: Record<Phases, Variant> = {
  1: {
    label: '1-phase',
    types: ['main2', 'rcd2', 'b10', 'b16', 'b16'],
    circuits: [lights, kitchen, rooms],
    kinds: ['lamp', 'socket'],
    steps: [
      <>Grid L and N into the top of <Kbd>Q1</Kbd></>,
      <>Bottom of <Kbd>Q1</Kbd> into the top of <Kbd>FI1</Kbd>, L to L and N to N</>,
      <>L out of <Kbd>FI1</Kbd> into <Kbd>F1</Kbd>, then drag a comb across <Kbd>F1</Kbd> to <Kbd>F3</Kbd></>,
      <>N out of <Kbd>FI1</Kbd> into the N bar, grid PE into the PE bar</>,
      <>Lights to <Kbd>F1</Kbd>, kitchen to <Kbd>F2</Kbd>, rooms to <Kbd>F3</Kbd>: L into the breaker's bottom, N and PE into the bars</>,
      'Tap each terminal you used to tighten its screw',
      finish,
    ],
  },
  3: {
    label: '3-phase',
    types: ['main4', 'rcd4', 'b10', 'b16', 'b16', 'c16x3'],
    circuits: [lights, kitchen, rooms, stove],
    kinds: ['lamp', 'socket', 'stove'],
    steps: [
      <>Grid L1, L2, L3 and N into the top of <Kbd>Q1</Kbd></>,
      <>Bottom of <Kbd>Q1</Kbd> into the top of <Kbd>FI1</Kbd>, pole to pole</>,
      <>Out of <Kbd>FI1</Kbd>: L1 into <Kbd>F1</Kbd>, L2 into <Kbd>F2</Kbd>, L3 into <Kbd>F3</Kbd>, one phase per breaker</>,
      <>L1, L2 and L3 out of <Kbd>FI1</Kbd> also into <Kbd>F4</Kbd>'s 1, 3 and 5</>,
      <>N out of <Kbd>FI1</Kbd> into the N bar, grid PE into the PE bar</>,
      <>Lights to <Kbd>F1</Kbd>, kitchen to <Kbd>F2</Kbd>, rooms to <Kbd>F3</Kbd>, stove L1 L2 L3 to <Kbd>F4</Kbd>'s 2, 4 and 6; every N and PE into the bars</>,
      'Tap each terminal you used to tighten its screw',
      finish,
    ],
  },
}

const startingBench = (phases: Phases): Bench => ({ board: newBoard(phases, variants[phases].types), circuits: variants[phases].circuits })

/** Modules in rail order and circuits: the steps only fit the bench they were written for. */
const layoutKey = ({ board, circuits }: Bench) => [...board.modules.map((module) => `${module.label}:${module.type}`), ...circuits.map((circuit) => circuit.id)].join()
const startingKeys = { 1: layoutKey(startingBench(1)), 3: layoutKey(startingBench(3)) } satisfies Record<Phases, string>

/** A new circuit of a kind, named after the first free "Lights", "Lights 2", ... */
function newCircuit(circuits: readonly Circuit[], kind: Circuit['kind']): Circuit {
  const { name, cores } = circuitKinds[kind]
  const taken = new Set(circuits.map((circuit) => circuit.label))
  const label = [name, ...circuits.map((_, index) => `${name} ${index + 2}`)].find((option) => !taken.has(option)) ?? `${name} ${circuits.length + 2}`
  return { id: crypto.randomUUID(), label, kind, cores }
}

const loadNode = (circuit: Circuit, core: Core) => `load/${circuit.id}/${core}`

/** Runs the board with each circuit's far end as a fixed load, switched as `isOn` says. */
function run(board: Board, circuits: readonly Circuit[], isOn: (module: RailModule) => boolean) {
  const { links, gear, supply } = boardNetwork(board, isOn)
  const cableLinks = circuits.flatMap((circuit) => circuit.cores.flatMap((core): Link[] => {
    const at = seatNode(board, coreId(circuit.id, core))
    return at ? [[loadNode(circuit, core), at]] : []
  }))
  const loads = circuits.flatMap((circuit): Load[] => circuit.kind === 'stove'
    ? (['L1', 'L2', 'L3'] as const).map((core) => ({ label: circuit.label, a: loadNode(circuit, core), b: loadNode(circuit, 'N') }))
    : [{ label: circuit.label, a: loadNode(circuit, 'L'), b: loadNode(circuit, 'N') }])
  return { ...settle({ links: [...links, ...cableLinks], gear, supply, loads }), supply }
}

/** What a circuit's far end is doing, and whether that is all right. */
function circuitState(circuit: Circuit, { net, supply }: Pick<ReturnType<typeof run>, 'net' | 'supply'>) {
  const at = (core: Core) => sideOf(net, supply, loadNode(circuit, core))
  if (circuit.kind === 'socket') {
    const readout = readOutlet(net, supply, loadNode(circuit, 'L'), loadNode(circuit, 'N'), loadNode(circuit, 'PE'))
    return { text: `tester ${readout.text}`, ok: readout.ok }
  }
  const earthed = at('PE') === 'earth'
  if (circuit.kind === 'lamp') {
    const lit = at('L') === 'line' && at('N') === 'neutral'
    return { text: !lit ? 'off' : earthed ? 'on' : 'on · NO PE', ok: lit && earthed }
  }
  // Each phase of the stove on a different line.
  const live = supply.lines.filter((line) => (['L1', 'L2', 'L3'] as const).some((core) => net.same(loadNode(circuit, core), line))).length
  const ok = live === 3 && at('N') === 'neutral' && earthed
  return { text: `${live}/3 phases${at('N') === 'neutral' ? '' : ' · NO N'}${earthed ? '' : ' · NO PE'}`, ok }
}

/**
 * Wire a main distribution board, 1-phase or 3-phase, then switch it on from the front and test the RCD.
 * Modules and circuits can be added, moved and removed; the steps show while the starting layout is kept.
 */
export function BoardLesson() {
  const [phases, setPhases] = useState<Phases>(1)
  const [benches, setBenches] = useState<Record<Phases, Bench>>(() => ({ 1: startingBench(1), 3: startingBench(3) }))
  // Module positions by id; everything starts off.
  const [positions, setPositions] = useState<Partial<Record<string, boolean>>>({})
  const { notice, notify, clearNotice } = useNotice()
  const bench = benches[phases]
  const { board, circuits } = bench
  const variant = variants[phases]
  const custom = layoutKey(bench) !== startingKeys[phases]
  const isOn = (module: RailModule) => positions[module.id] ?? false
  const live = run(board, circuits, isOn)
  const main = board.modules.find((module) => specOf(module).kind === 'main')
  const rcd = board.modules.find((module) => specOf(module).kind === 'rcd')
  const locked = main && isOn(main) ? `Switch ${main.label} off to work on the wiring.` : null

  const save = (next: Partial<Bench>) => setBenches({ ...benches, [phases]: { ...bench, ...next } })
  const { done, total } = boardProgress(board, circuits)

  /** Applies new positions: a fault trips what it trips, and a switch-on only the main fuse could stop is refused. */
  function switchTo(next: Partial<Record<string, boolean>>) {
    const result = run(board, circuits, (module) => next[module.id] ?? false)
    if (result.blown) {
      notify(result.blown)
      return
    }
    setPositions({ ...next, ...Object.fromEntries(result.tripped.map(({ id }) => [id, false])) })
    if (result.tripped.length > 0) notify(result.tripped.map(({ message }) => message).join(' '))
    else if (circuits.length > 0 && board.modules.every((module) => next[module.id]) && circuits.every((circuit) => circuitState(circuit, result).ok)) {
      notify(rcd ? `Every circuit works. Now press T on ${rcd.label}.` : 'Every circuit works.', 'success')
    }
  }

  function test(rcd: RailModule) {
    if (!isOn(rcd)) {
      notify(`Switch ${rcd.label} on first.`)
      return
    }
    if (!isFed(live.net, live.supply, rcd)) {
      notify(`${rcd.label} has no power on its inputs, so the test does nothing.`)
      return
    }
    setPositions({ ...positions, [rcd.id]: false })
    notify(`${rcd.label} tripped on test, as it should. Switch it back on.`, 'success')
  }

  function addCircuit(kind: Circuit['kind']) {
    if (circuits.length >= maxCircuits) notify(`This board takes ${maxCircuits} circuits.`)
    else save({ circuits: [...circuits, newCircuit(circuits, kind)] })
  }

  function removeCircuit(id: string) {
    const circuit = circuits.find((item) => item.id === id)
    if (circuit) save({ board: removeCable(board, circuit), circuits: circuits.filter((item) => item !== circuit) })
  }

  /** Back to the lesson's modules and circuits, every wire out and everything off. */
  function reset() {
    setBenches({ ...benches, [phases]: startingBench(phases) })
    setPositions({})
    clearNotice()
  }

  const stepItems = variant.steps.map((body, index): Step => ({ key: String(index), number: index + 1, body }))

  return (
    <BoardBench
      key={phases}
      title="Wire a distribution board"
      actions={<>
        <Tabs value={String(phases)} onValueChange={(value) => setPhases(value === '3' ? 3 : 1)}>
          <TabsList aria-label="Board">
            {([1, 3] as const).map((option) => <TabsTrigger key={option} value={String(option)}>{variants[option].label}</TabsTrigger>)}
          </TabsList>
        </Tabs>
        <span className={`font-mono text-xs ${done === total ? 'text-success' : 'text-warning'}`}>{done}/{total} tight</span>
      </>}
      board={board}
      cables={circuits}
      onChange={(next) => save({ board: next })}
      onReset={reset}
      editableRail
      onRemoveCable={removeCircuit}
      tools={(
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" className="min-h-8 px-2 text-xs" disabled={locked !== null}><Plus className="size-3.5" aria-hidden="true" />Circuit</Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {variant.kinds.map((kind) => (
              <DropdownMenuItem key={kind} onSelect={() => addCircuit(kind)}>
                {circuitKinds[kind].name}
                <span className="ml-auto font-mono text-xs text-muted">{circuitKinds[kind].cores.length} cores</span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      locked={locked}
      isOn={isOn}
      onToggle={(module) => switchTo({ ...positions, [module.id]: !isOn(module) })}
      onTest={test}
      status={(
        <>
          {circuits.length === 0 && <p className="text-sm text-muted">No circuits. Add one from the wiring toolbar.</p>}
          <ul className="grid gap-1 text-sm">
            {circuits.map((circuit) => {
              const { text, ok } = circuitState(circuit, live)
              return (
                <li key={circuit.id} className="flex items-center gap-2">
                  <span aria-hidden="true" className={`size-2 rounded-full ${ok ? 'bg-success' : 'border border-muted'}`} />
                  <span className="flex-1 truncate">{circuit.label}</span>
                  <span className={`font-mono text-xs ${ok ? 'text-success' : 'text-muted'}`}>{text}</span>
                </li>
              )
            })}
          </ul>
          {custom && <p className="text-xs text-muted">Your own layout, so the steps are hidden. Reset brings back the lesson board.</p>}
        </>
      )}
      steps={custom ? undefined : stepItems}
      notice={notice}
      notify={notify}
    />
  )
}

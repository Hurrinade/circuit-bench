import { useMutation, useQuery } from 'convex/react'
import { ChevronRight, CircuitBoard, FolderTree, Network, Redo2, Undo2 } from 'lucide-react'
import { useId, useState } from 'react'
import { api } from '../../convex/_generated/api'
import { emptyPlan } from '../../convex/schema'
import { useSidebar } from '@/components/ui/sidebar'
import { usePlanHistory } from './usePlanHistory'
import { FloorMenu, Materials, initialProposal, previewRoutes, RoutePreview, type Proposal } from './PlanControls'
import { circuits, metres } from './routes'
import { NoticeLine, useNotice } from '../bench/Notice'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'
import { Page } from '@/shell/Page'
import { BuildView } from '../sim/BuildView'
import { hasBox } from './box'
import { BoxBench } from './BoxBench'
import { forCables, newBoard, starterTypes } from '../board/model'
import { BoardPicker, PlanBoard, supplyCables } from './PlanBoard'
import { runCircuit } from './circuit'
import { DeviceList } from './DeviceList'
import type { Flat } from './flats'
import { loadPlan, toSaved, type Floor, type Device, type Layout, type Plan } from './model'
import { PlanCanvas, type Tool } from './PlanCanvas'
import { PlanHelp } from './PlanHelp'

export function PlanPage({ place }: { place: Flat | null | undefined }) {
  const { toggleSidebar } = useSidebar()
  const saved = useQuery(api.plans.get, place && !place.local ? { id: place._id } : 'skip')
  const save = useMutation(api.plans.save)
  const [local] = useState(() => {
    try { return place?.local ? loadPlan(place._id) : null } catch { return null }
  })
  if (!place) return <Page title="Places"><div className="m-auto text-sm text-muted">
    {place === null ? 'Could not read the local place list.' : <Button variant="outline" onClick={toggleSidebar}>Open Places to add a plan</Button>}
  </div></Page>

  const initial = place.local ? local : saved
  if (!initial) return <Page title={place.name}><p className="m-auto text-sm text-muted">{initial === undefined ? 'Loading plan' : 'Could not read this plan. Saved data has been left intact.'}</p></Page>

  return <PlanEditor place={place} initial={initial} onSave={async plan => {
    if (place.local) localStorage.setItem(place._id, JSON.stringify(plan))
    else await save({ id: place._id, plan: toSaved(plan) })
  }} />
}

/** Build draws walls in 2D and 3D. Plan is the older device and cable planner on the same floors. */
type Mode = 'build' | 'plan'
const modes = ['build', 'plan'] as const satisfies readonly Mode[]

function PlanEditor({ place, initial, onSave }: { place: Flat; initial: Plan; onSave: (plan: Plan) => Promise<void> }) {
  const history = usePlanHistory(initial, onSave)
  // Kept above the floor editor so switching floors keeps the mode.
  const [mode, setMode] = useState<Mode>('build')
  return <FloorEditor key={history.active} place={place} history={history} mode={mode} onMode={setMode} />
}

type FloorEditorProps = { place: Flat; history: ReturnType<typeof usePlanHistory>; mode: Mode; onMode: (mode: Mode) => void }

function FloorEditor({ place, history, mode, onMode }: FloorEditorProps) {
  const { active, floors, commit, status } = history
  const plan = floors.find(f => f.id === active) ?? floors[0]
  const [tool, setTool] = useState<Tool>('select')
  const [openId, setOpenId] = useState<string | null>(null)
  const [power, setPower] = useState(false)
  // Switch positions by device id; off until flipped.
  const [on, setOn] = useState<Partial<Record<string, boolean>>>({})
  const [hovered, setHovered] = useState<string | null>(null)
  const [picking, setPicking] = useState(false)
  const [reset, setReset] = useState(0)
  const [explorer, setExplorer] = useState(() => window.matchMedia('(min-width: 1024px)').matches)
  const [tracing, setTracing] = useState<string | null>(null)
  const [choice, setChoice] = useState<Proposal | null>(null)
  const { notice, notify } = useNotice()
  const powerId = useId()
  const { layout, boxes } = plan
  // Power only stays on while nothing blows, and trips are applied to `on` as they happen.
  const live = power ? runCircuit(plan, on).states : null
  const supply = layout.devices.find(d => d.kind === 'supply')
  const groups = circuits(layout)
  const trace = groups.find(c => c.id === tracing)
  const preview = choice ? previewRoutes(layout, choice) : undefined

  function save(next: Floor) {
    setChoice(null)
    commit({ active, floors: floors.map(f => f === plan ? next : f) })
  }

  function edit(next: Layout) {
    if (next.cables.length >= layout.cables.length && next.devices.length >= layout.devices.length) {
      save({ ...plan, layout: next })
      return
    }
    const ids = new Set(next.cables.map(c => c.id))
    const removed = layout.cables.filter(c => !ids.has(c.id))
    const wires = new Set(removed.flatMap(c => ['L', 'N', 'PE'].map(core => c.id + ':' + core)))
    const kept = Object.fromEntries(next.devices.flatMap(d => {
      const connections = boxes[d.id]
      return connections ? [[d.id, Object.fromEntries(Object.entries(connections).filter(([id]) => !wires.has(id)))]] : []
    }))
    const board = plan.board && supply && removed.length ? forCables(plan.board, supplyCables(next, supply)) : plan.board
    save({ ...plan, layout: next, boxes: kept, board })
  }

  function travel(undo: boolean) {
    setChoice(null)
    setTool('select')
    setReset(reset + 1)
    history.travel(undo)
  }

  const edits = <>
    <Button size="icon" variant="ghost" aria-label="Undo" disabled={power || !history.canUndo} onClick={() => { travel(true) }}><Undo2 className="size-4" /></Button>
    <Button size="icon" variant="ghost" aria-label="Redo" disabled={power || !history.canRedo} onClick={() => { travel(false) }}><Redo2 className="size-4" /></Button>
    {status === 'failed' ? <Button variant="ghost" className="text-warning max-sm:min-w-28" onClick={history.retry}>Unsaved · Retry</Button>
      : <span role="status" className="mx-1 hidden text-xs text-muted sm:inline">{status === 'saving' ? 'Saving…' : place.local ? 'Saved locally' : 'Saved to account'}</span>}
  </>

  function press(device: Device) {
    setChoice(null)
    if (power) {
      // The board opens with the power on, to switch and test its modules.
      if (device.kind === 'supply' && plan.board) {
        setOpenId(device.id)
        return
      }
      if (device.kind !== 'switch') {
        notify('Turn the power off to work on a box.')
        return
      }
      flip({ ...on, [device.id]: !on[device.id] })
      return
    }
    setHovered(null)
    if (device.kind === 'supply' && !plan.board) setPicking(true)
    else setOpenId(device.id)
  }

  /** New switch and module positions. With the power on, faults trip modules off or blow the supply. */
  function flip(next: Partial<Record<string, boolean>>, powered = power) {
    if (!powered) {
      setOn(next)
      return
    }
    const { blown, tripped } = runCircuit(plan, next)
    if (blown) {
      setOn(next)
      setPower(false)
      notify(blown)
      return
    }
    setOn({ ...next, ...Object.fromEntries(tripped.map(({ id }) => [id, false])) })
    if (tripped.length > 0) notify(tripped.map(({ message }) => message).join(' '))
  }

  function switchPower(next: boolean) {
    setChoice(null)
    setTool('select')
    if (!next) {
      setPower(false)
      return
    }
    const { blown } = runCircuit(plan, on)
    if (blown) {
      notify(blown)
      return
    }
    setPower(true)
    flip(on, true)
  }

  function remove(device: Device) {
    setHovered(null)
    edit({
      ...layout,
      devices: layout.devices.filter((item) => item.id !== device.id),
      cables: layout.cables.filter((cable) => cable.from !== device.id && cable.to !== device.id),
    })
  }

  const powerSwitch = (
    <div className="flex items-center gap-2">
      <label htmlFor={powerId} className="text-sm text-muted">Simulate</label>
      <Switch id={powerId} checked={power} onCheckedChange={switchPower} />
    </div>
  )

  const title = <>
    <span className="max-w-40 truncate text-base max-sm:max-w-20">{place.name}</span>
    <ChevronRight className="size-4 shrink-0 text-muted" />
    <FloorMenu floor={plan} floors={floors} onSelect={history.select}
      onAdd={name => {
        const id = crypto.randomUUID()
        commit({ floors: [...floors, { ...emptyPlan(), id, name }], active: id })
      }}
      onRename={name => save({ ...plan, name })}
      onDelete={() => {
        const remaining = floors.filter(f => f !== plan)
        commit({ floors: remaining, active: remaining[0].id })
      }} />
    <span className="ml-auto shrink-0 text-[11px] max-[360px]:hidden font-normal text-muted sm:hidden">{status === 'saved' ? place.local ? 'Local' : 'Saved' : status === 'saving' ? 'Saving…' : 'Unsaved'}</span>
  </>

  const modeTabs = (
    <Tabs value={mode} onValueChange={value => onMode(modes.find(m => m === value) ?? mode)} className="mr-2">
      <TabsList>
        <TabsTrigger value="build">Build</TabsTrigger>
        <TabsTrigger value="plan">Plan</TabsTrigger>
      </TabsList>
    </Tabs>
  )

  if (mode === 'build') {
    return (
      <Page title={title} actions={<div className="flex items-center gap-x-1">{modeTabs}{edits}</div>}>
        <section aria-label="Build" className="min-h-0 flex-1 overflow-hidden rounded-lg border border-border bg-viewport">
          <BuildView walls={plan.walls ?? []} onChange={walls => save({ ...plan, walls })} />
        </section>
      </Page>
    )
  }

  const open = layout.devices.find((device) => device.id === openId)
  if (open?.kind === 'supply' && plan.board) {
    return (
      <PlanBoard
        key={open.id}
        supply={open}
        layout={layout}
        board={plan.board}
        power={power}
        powerSwitch={<>{edits}{powerSwitch}</>}
        on={on}
        onPositions={flip}
        onChange={(board) => save({ ...plan, board })}
        onBack={() => setOpenId(null)}
        notice={notice}
        notify={notify}
      />
    )
  }
  if (open && hasBox(open)) {
    return (
      <BoxBench
        key={open.id}
        actions={edits}
        device={open}
        layout={layout}
        boxes={boxes}
        onChange={(connections) => save({ ...plan, boxes: { ...boxes, [open.id]: connections } })}
        onBack={() => setOpenId(null)}
      />
    )
  }

  return (
    <Page title={title} actions={<div className="flex flex-wrap items-center gap-x-1 max-sm:w-full max-sm:justify-between max-sm:gap-0 max-sm:[&_button]:max-w-9">
      {modeTabs}
      <Button aria-pressed={explorer} aria-label="Explorer" variant="ghost" className={cn('px-2', explorer && 'text-accent')} onClick={() => setExplorer(!explorer)}>
        <FolderTree className="size-4" /><span className="hidden xl:inline">Explorer</span>
      </Button>
      {edits}
      <Materials floors={floors} />
      {powerSwitch}
      <PlanHelp />
    </div>}>
      <div className="flex min-h-0 flex-1 overflow-hidden rounded-lg border border-border">
        {explorer && <aside aria-label="Explorer" className="w-full shrink-0 overflow-y-auto border-r border-border bg-surface px-4 py-3 lg:w-60">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold">Explorer</h2>
            <Button className="min-h-8 px-2 text-xs lg:hidden" variant="outline" onClick={() => setExplorer(false)}>Canvas</Button>
          </div>
          {supply && <Button variant="ghost" className="w-full justify-start px-0 text-foreground" onClick={() => press(supply)}><CircuitBoard className="size-4 text-accent" />Main board</Button>}
          <div className="my-3 grid gap-1 border-y border-border py-3">
            <h3 className="mb-1 text-xs font-semibold">Circuits</h3>
            {!groups.length && <p className="text-xs leading-relaxed text-muted">Draw a cable to trace its path here.</p>}
            {groups.map((group, i) => <Button key={group.id} variant="ghost" aria-pressed={trace === group}
              className={cn('min-h-9 justify-start gap-2 px-1 text-xs', trace === group && 'bg-raised text-lit')}
              onClick={() => { setTracing(trace === group ? null : group.id); if (window.innerWidth < 1024) setExplorer(false) }}>
              <Network className="size-4" />C{i+1} · {group.name}<span className="ml-auto font-mono">{metres(layout, group.cables)} m</span>
            </Button>)}
            {trace && <div className="grid gap-1 px-1 text-xs text-muted">
              <p>{trace.fed ? 'Reaches board' : 'No board route'} · Cable paths only</p>
              {trace.cables.map(c => <p key={c.id}>{trace.devices.find(d => d.id === c.from)?.label} ↔ {trace.devices.find(d => d.id === c.to)?.label}</p>)}
            </div>}
          </div>
          <DeviceList layout={layout} boxes={boxes} live={live} onPress={press} onHover={setHovered} onRemove={remove}
            onRename={(room, name) => edit({ ...layout, rooms: layout.rooms.map(item => item === room ? { ...room, name } : item) })} />
        </aside>}
        <section aria-label="Plan" className={cn('relative flex min-w-0 flex-1 flex-col bg-viewport', explorer && 'hidden lg:flex')}>
          {choice && preview && <RoutePreview layout={layout} choice={choice} preview={preview} onChange={setChoice} onCancel={() => setChoice(null)}
            onApply={() => edit({ ...layout, cables: [...layout.cables, ...preview.map(c => ({ ...c, id: crypto.randomUUID() }))] })} />}
          <div className="min-h-0 flex-1">
            <PlanCanvas key={active + reset + String(power) + String(!!choice)} layout={layout} boxes={boxes} tool={tool} onTool={setTool} trace={trace}
              live={live} highlighted={hovered} preview={preview} onChange={edit} onPress={press}
              hint={preview && (preview.length ? 'Dashed paths · Only unused devices. Terminal wiring stays unchanged.' : 'No available routes. Check room, device group and junction capacity.')}
              onBoard={supply && (() => press(supply))}
              onConnect={() => {
                if (!layout.rooms.length) return notify('Draw a room before connecting a group.')
                setChoice(initialProposal(layout))
              }} />
          </div>
        </section>
      </div>
      <NoticeLine notice={notice} className="mt-1 min-h-5" />
      <BoardPicker open={picking} onOpenChange={setPicking} onPick={phases => {
        save({ ...plan, board: newBoard(phases, starterTypes[phases]) })
        setPicking(false)
        setOpenId(supply?.id ?? null)
      }} />
    </Page>
  )
}

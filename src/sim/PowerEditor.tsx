import { ArrowLeft, ChevronDown, Gauge, Undo2 } from 'lucide-react'
import { lazy, useMemo, useState, type ComponentProps, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'
import { newBoard, starterTypes } from '../board/model'
import { BoardPicker } from '../plan/PlanBoard'
import { cores } from '../plan/box'
import type { CircuitResult } from '../plan/circuit'
import { kindName, nextLabel } from '../plan/model'
import { CableBench } from './CableBench'
import { ends, endSeat, runLength, terminalLabel, type End } from './cables'
import type { Channel } from './cuts'
import type { Fixture, Installation, Route, installationWiring } from './installation'
import { project } from './joins'
import { distance, formatLength, type Point, type Wall } from './model'
import { PowerScene } from './PowerScene'
import { PowerTools, type PowerTool } from './PowerTools'
import { detectRooms } from './rooms'
import { bendAt, installationError, measureRoute } from './routes'
import { RouteCable } from './RouteCable'
import { nearestWall } from './snap'

const Multimeter = lazy(() => import('./Multimeter'))

type Props = {
  meter: Pick<ComponentProps<typeof Multimeter>, 'circuit' | 'result' | 'on' | 'flip' | 'fault'>
  tool: PowerTool
  choose: (tool?: PowerTool) => void
  walls: Wall[]
  installation: Installation
  wiring: ReturnType<typeof installationWiring>
  save: (next: Installation) => void
  power: boolean
  states: CircuitResult['states']
  readings: ReactNode
  fault?: string
  operate: (device: Fixture) => void
  trace?: string
  traced: { id: string }[]
}

export default function PowerEditor({ meter, tool, choose, walls, installation, wiring, save, power, states, readings, fault, operate, trace, traced }: Props) {
  const { lamps, routes, supply } = installation
  const { devices, channels } = wiring
  const floor = useMemo(() => detectRooms(walls), [walls])
  const [measuring, setMeasuring] = useState(false)
  const [picked, setPicked] = useState<string>()
  const [to, setTo] = useState<string>()
  const [via, setVia] = useState<Point[]>([])
  const [ceiling, setCeiling] = useState(false)
  const [message, setMessage] = useState('')
  const [pending, setPending] = useState<Omit<NonNullable<Installation['supply']>, 'hardware'>>()
  const [bench, setBench] = useState<{ id: string; end: End }>()
  if (measuring) return <Multimeter {...meter} walls={walls} installation={installation} devices={devices}
    power={power} onClose={() => setMeasuring(false)} />

  const device = (id?: string) => devices.find(d => d.id === id)
  const from = device(picked)
  const end = device(to)
  const board = device(supply?.id)
  const test = tool === 'test'
  const drawing = tool === 'route'
  const runs = channels.filter(c => c.cable || routes.some(r => r.id === c.id))
  const active = runs.find(r => r.id === picked) ?? runs.at(-1)
  const current = bench && channels.find(c => c.id === bench.id && c.cable)
  if (bench && (!current || power)) setBench(undefined)
  const saved = routes.find(r => r.id === (current?.id ?? active?.id))
  const draft: Route | undefined = drawing && from && end ? {
    id: 'draft', from: from.id, to: end.id, via, width: 0.025, depth: 0.02, ceiling: ceiling || !from.host || !end.host,
  } : undefined
  const route = drawing ? draft : (tool === 'cable' || current) ? saved : undefined
  const measured = route && measureRoute(route, devices, walls, floor.rooms)
  const error = draft && installationError(walls, { ...installation, routes: [...routes, draft] })
  const title = (c: Channel) => device(c.from)?.label + ' → ' + device(c.to)?.label
  const selected = tool === 'board' ? board : from
  const reading = from && states[from.id]
  if (bench && current?.cable && !power) {
    const host = walls.find(w => w.channels?.some(c => c.id === current.id))
    const length = host ? runLength(host, current, current.cable)
      : measured && typeof measured !== 'string' ? measured.length + current.cable.from.tail + current.cable.to.tail : 0
    return <CableBench channel={current} cable={current.cable} length={length} initial={bench.end} onBack={() => setBench(undefined)} />
  }

  function apply(next: Installation) {
    const error = installationError(walls, next)
    if (error) { setMessage(error); return false }
    setMessage('')
    save(next)
    return true
  }

  function select(id: string) {
    const item = device(id)
    if (!item) return
    setMessage('')
    if (test) {
      setPicked(id)
      if (power || item.kind === 'supply') operate(item)
    } else if (drawing) {
      if (!from) { setPicked(id); setTo(undefined); setVia([]) }
      else if (id !== from.id) setTo(id)
    } else if (tool === 'board' && item === board) operate(item)
    else if (tool === 'lamp' && item.kind === 'lamp') setPicked(id)
    else if (tool === 'cable') {
      const match = runs.find(c => c.from === id || c.to === id)
      if (match) setPicked(match.id)
    }
  }

  function tap(p: Point, reach: number) {
    if (test || power) return
    setMessage('')
    if (tool === 'board') {
      const wall = nearestWall(p, walls, Math.max(reach, 0.2))
      if (!wall) return setMessage('Tap the room side of a wall.')
      const foot = project(p, wall)
      const side = (wall.b.x - wall.a.x) * (p.y - foot.y) - (wall.b.y - wall.a.y) * (p.x - foot.x)
      const spot = { id: supply?.id ?? crypto.randomUUID(), wallId: wall.id, offset: Math.round(distance(wall.a, foot) * 100) / 100, face: side < 0 ? -1 as const : 1 as const }
      if (!supply) return setPending(spot)
      if (routes.some(r => r.from === supply.id || r.to === supply.id)) return setMessage('Remove the connected channels before moving DB1.')
      apply({ ...installation, supply: { ...spot, hardware: supply.hardware } })
      return
    }
    const point = { x: Math.round(p.x * 20) / 20, y: Math.round(p.y * 20) / 20 }
    if (tool === 'lamp') {
      const lamp = { ...point, id: crypto.randomUUID(), label: nextLabel(devices, 'lamp') }
      if (apply({ ...installation, lamps: [...lamps, lamp] })) setPicked(lamp.id)
    } else if (drawing && from) {
      const corner = !ceiling && from.host ? bendAt(p, floor.rooms, Math.max(0.3, reach)) : undefined
      setVia([...via, corner ?? point])
    }
  }

  const hint = trace ? power ? 'Switch Power off to work on the traced ends.' : 'Open an end to check its connections.'
    : test ? power ? 'Simulation on · Tap a switch, socket or DB1.' : board ? 'Turn on Power to test this floor.' : 'Place a distribution board first.'
    : tool === 'board' ? board ? 'Open DB1 to wire it. Tap a wall to move it.' : 'Tap the room side of a wall to place DB1.'
    : tool === 'lamp' ? 'Tap inside a closed room to place a ceiling lamp.'
    : draft ? 'Review the lengths before cutting. Tap a device to change the destination.'
    : drawing ? !from ? 'Choose the first device.' : 'Tap bends in order, then choose the other device.'
    : 'Choose a channel to install or inspect a cable.'

  const list = (items: Fixture[]) => <div className="flex flex-wrap gap-1">{items.map(d =>
    <Button key={d.id} variant="outline" aria-pressed={d === from || d === end} onClick={() => select(d.id)}
      className="min-h-9 max-w-full px-2 text-xs aria-pressed:border-accent aria-pressed:text-accent">
      <span className="truncate">{d.label} · {kindName[d.kind]}</span>
    </Button>)}</div>

  return <div className="flex h-full flex-col text-xs">
    <div className="flex shrink-0 flex-wrap items-center justify-between gap-1 border-b bg-surface p-1">
      {power ? <strong className="px-2 text-success">Simulation on</strong> : <>
        <Button variant="ghost" className="gap-1 px-2 text-xs" onClick={() => choose()}><ArrowLeft className="size-4" />Build</Button>
        <PowerTools tool={tool} choose={choose} />
      </>}
      {test && <Button className="gap-1.5 px-2 text-xs" variant="outline" onClick={() => setMeasuring(true)}><Gauge className="size-4" />Meter</Button>}
      {board && test && <Button variant="outline" className="px-2 text-xs" onClick={() => operate(board)}>Open board</Button>}
    </div>
    <p role="status" className={cn('px-3 py-2 text-muted', (fault || message || error) && 'text-warning')}>{fault || message || error || hint}</p>
    <div className="flex min-h-0 flex-1 flex-col @min-[42rem]:flex-row">
      <PowerScene walls={walls} installation={installation} floor={floor} devices={devices} states={states} live={power} plan={!test || !!trace}
        select={select} tap={tap} selected={selected?.id} draft={drawing && from ? [from, ...via, ...(end ? [end] : [])] : []}
        highlighted={trace ? traced.map(c => c.id) : tool === 'cable' && active ? [active.id] : []} />
      <aside className="grid max-h-[49%] shrink-0 grid-cols-1 content-start gap-2 @min-[42rem]:gap-3 overflow-y-auto border-t bg-surface p-3 @min-[42rem]:max-h-full @min-[42rem]:w-64 @min-[42rem]:border-t-0 @min-[42rem]:border-l">
        {tool === 'board' && (supply && board ? <>
          <strong>DB1 · {supply.hardware.phases}-phase · 1.5 m</strong>
          <Button onClick={() => operate(board)}>Open board</Button>
          <Button variant="ghost" className="text-xs text-warning" onClick={() => {
            if (routes.some(r => r.from === supply.id || r.to === supply.id)) return setMessage('Remove the connected channels first.')
            if (Object.keys(supply.hardware.seats).length || supply.hardware.jumpers.length || supply.hardware.combs.length)
              return setMessage('Disconnect the board wiring first.')
            apply({ lamps, routes })
          }}>Remove DB1</Button>
        </> : <strong>Distribution board · 40 × 50 cm</strong>)}
        {tool === 'lamp' && <>
          <strong>Ceiling lamps · 2.6 m</strong>
          {list(devices.filter(d => d.kind === 'lamp'))}
          {from && <Button variant="ghost" className="text-xs text-warning" onClick={() => {
            if (routes.some(r => r.from === from.id || r.to === from.id)) return setMessage('Remove the connected channels first.')
            apply({ ...installation, lamps: lamps.filter(l => l.id !== from.id) })
          }}>Remove {from.label}</Button>}
        </>}
        {drawing && <>
          <strong>{from ? from.label + ' → ' + (end?.label ?? '…') : 'New route'}</strong>
          {(!draft || error) && from?.host && (!end || end.host) && <Tabs value={ceiling ? 'ceiling' : 'walls'} onValueChange={v => { setCeiling(v === 'ceiling'); setVia([]) }}>
            <TabsList className="py-2"><TabsTrigger value="walls">Walls</TabsTrigger><TabsTrigger value="ceiling">Ceiling</TabsTrigger></TabsList>
          </Tabs>}
          {!draft && list(devices)}
          {devices.length < 2 && <p className="text-muted">Place at least two devices to start.</p>}
          {from && <div className="flex items-center justify-between">
            <Button className="min-h-8 px-1 text-xs" variant="ghost" disabled={!via.length && !end} onClick={() => end ? setTo(undefined) : setVia(via.slice(0, -1))}><Undo2 className="size-4" />{end ? 'Change end' : 'Bend (' + via.length + ')'}</Button>
            <Button className="min-h-8 px-1 text-xs" variant="ghost" onClick={() => { setPicked(undefined); setTo(undefined); setVia([]) }}>Start over</Button>
          </div>}
        </>}
        {tool === 'cable' && <>
          {runs.length === 0 && <Button onClick={() => choose('route')}>Plan a route</Button>}
          {active && <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" aria-label="Choose channel" className="min-w-0 justify-between px-2 text-xs">
                <span className="truncate">{title(active)}</span><ChevronDown className="size-4 shrink-0" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              {runs.map(c => <DropdownMenuItem key={c.id} onSelect={() => setPicked(c.id)}>
                <span className="max-w-40 truncate">{title(c)}</span><span className="ml-auto text-xs text-muted">{c.cable ? 'Installed' : 'Empty'}</span>
              </DropdownMenuItem>)}
            </DropdownMenuContent>
          </DropdownMenu>}
          {active && !saved && ends.map(end => <Button key={end} onClick={() => setBench({ id: active.id, end })}>Open {device(active[end])?.label}</Button>)}
        </>}
        {route && measured && typeof measured !== 'string' && <>
          {drawing && measured.sections.map((s, i) => <div key={i} className="flex justify-between gap-2 text-muted">
            <span>{s.label}</span><span className="font-mono">{formatLength(s.length)}</span>
          </div>)}
          <div className="flex justify-between gap-2 border-t pt-2"><strong>Channel</strong><strong className="font-mono">{formatLength(measured.length)}</strong></div>
          {drawing ? <Button disabled={!!error} onClick={() => {
            const cut = { ...route, id: crypto.randomUUID() }
            if (apply({ ...installation, routes: [...routes, cut] })) choose('cable')
          }}>Cut channel · 25 × 20 mm</Button> : <RouteCable key={route.id + (route.cable ? '-installed' : '')} route={route} wiring={wiring} length={measured.length}
            save={cable => apply({ ...installation, routes: routes.map(r => r === route ? { ...route, cable } : r) })}
            remove={() => { apply({ ...installation, routes: routes.filter(r => r !== route) }); choose('cable') }}
            open={end => setBench({ id: route.id, end })} />}
        </>}
        {test && <>
          {trace && <>
            <strong>Trace {trace} · {traced.length} {traced.length === 1 ? 'cable' : 'cables'}</strong>
            {channels.filter(c => traced.some(t => t.id === c.id)).map(c => <div key={c.id} className="grid gap-1 border-b pb-2">
              <strong>{title(c)}</strong>
              {cores.map(({ core }) => <div key={core} className="flex justify-between gap-2 font-mono">
                <span>{core}</span>
                {ends.map(end => {
                  const seat = endSeat(wiring, c, end, core)
                  return <span key={end} className={seat?.clamped ? '' : 'text-warning'}>{seat ? terminalLabel(wiring, seat.terminal) : 'Loose'}</span>
                })}
              </div>)}
              {!power && <div className="flex gap-2">
                {ends.map(end => <Button key={end} className="min-w-0 flex-1 px-2 text-xs" onClick={() => setBench({ id: c.id, end })}>
                  <span className="truncate">Open {device(c[end])?.label}</span>
                </Button>)}
              </div>}
            </div>)}
            <Button variant="outline" onClick={() => choose('test')}>Back to room</Button>
          </>}
          {from && reading?.kind === 'outlet' && <strong className={reading.readout.ok ? 'text-success' : 'text-warning'}>
            Socket tester · {from.label} · {reading.readout.text}
          </strong>}
          {!trace && readings}
          {!trace && !power && <p className="text-muted">Power off · Use Cable to wire each end.</p>}
        </>}
      </aside>
    </div>
    <BoardPicker open={!!pending} onOpenChange={open => { if (!open) setPending(undefined) }} onPick={phases => {
      if (pending) apply({ ...installation, supply: { ...pending, hardware: newBoard(phases, starterTypes[phases]) } })
      setPending(undefined)
    }} />
  </div>
}

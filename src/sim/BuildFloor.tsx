import { lazy, Suspense, useMemo, useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { cn } from '@/lib/utils'
import { Page } from '@/shell/Page'
import { useNotice } from '../bench/Notice'
import { PlanBoard } from '../plan/PlanBoard'
import { runCircuit, traceModule, type CircuitResult } from '../plan/circuit'
import { kindName, type Floor } from '../plan/model'
import { BuildView } from './BuildView'
import { circuitPlan, emptyInstallation, installationWiring, saveWiring, type Fixture } from './installation'
import type { PowerTool } from './PowerTools'
import { WiringContext } from './WiringContext'

const PowerEditor = lazy(() => import('./PowerEditor'))

type Props = { plan: Floor; save: (next: Floor) => void; title: ReactNode; actions: ReactNode }

export function BuildFloor({ plan, save, title, actions }: Props) {
  const { walls = [], installation = emptyInstallation } = plan
  const { supply } = installation
  const wiring = useMemo(() => installationWiring(walls, installation), [walls, installation])
  const board = wiring.devices.find(d => d.kind === 'supply')
  const [tool, setTool] = useState<PowerTool>()
  const [inside, setInside] = useState(false)
  const [power, setPower] = useState(false)
  const [on, setOn] = useState<Partial<Record<string, boolean>>>({})
  const [trips, setTrips] = useState<CircuitResult['tripped']>([])
  const [trace, setTrace] = useState<string>()
  const { notice, notify, clearNotice } = useNotice()
  const circuit = useMemo(() => circuitPlan(wiring), [wiring])
  const result = power ? runCircuit(circuit, on) : undefined
  const states = result?.states ?? {}
  const module = supply?.hardware.modules.find(m => m.id === trace)
  const traced = module ? traceModule(circuit, on, module.id) : []

  function flip(positions: typeof on, enabled = power) {
    clearNotice()
    if (!enabled) {
      setTrips(trips.filter(t => positions[t.id] === false))
      return setOn(positions)
    }
    const result = runCircuit(circuit, positions)
    setPower(!result.blown)
    if (result.blown) notify(result.blown)
    const next = { ...positions }
    for (const trip of result.tripped) next[trip.id] = false
    setOn(next)
    setTrips([...trips.filter(t => positions[t.id] === false), ...result.tripped])
  }

  function choose(next?: PowerTool) {
    setTool(next)
    setTrace(undefined)
    clearNotice()
  }

  const toggle = <label className="flex items-center gap-2 text-sm">Power
    <Switch checked={power} disabled={!board} onCheckedChange={enabled => {
      if (enabled) {
        choose('test')
        flip(on, true)
      } else setPower(false)
    }} />
  </label>

  const faults = trips.map(trip => {
    const item = supply?.hardware.modules.find(m => m.id === trip.id)
    return item && <div key={item.id} className="flex items-center justify-between gap-2 text-xs text-warning">
      <span>{trip.message}</span>
      <Button variant="outline" className="shrink-0 px-2 text-xs" onClick={() => {
        setTrace(item.id)
        setInside(false)
        setTool('test')
      }}>Trace {item.label}</Button>
    </div>
  })

  function operate(d: Fixture) {
    if (d.kind === 'supply') setInside(true)
    if (d.kind === 'switch') flip({ ...on, [d.id]: !on[d.id] })
  }

  const readings = <div className="grid gap-1 text-xs">
    {faults}
    {wiring.devices.map(d => {
      const state = states[d.id]
      if (!state) return null
      const value = state.kind === 'lamp' ? state.lit ? 'Lit' : 'Off'
        : state.kind === 'switch' ? state.on ? 'On' : 'Off' : state.readout.text
      const content = <>
        <span className="truncate">{d.label} · {kindName[d.kind]}</span>
        <span className={cn('shrink-0 font-mono', state.kind === 'lamp' && state.lit && 'text-lit',
          state.kind === 'outlet' && (state.readout.ok ? 'text-success' : 'text-warning'))}>{value}</span>
      </>
      return state.kind === 'switch'
        ? <Button key={d.id} variant="ghost" className="min-h-8 justify-between gap-2 px-1 text-xs text-foreground" onClick={() => operate(d)}>{content}</Button>
        : <div key={d.id} className="flex min-h-8 items-center justify-between gap-2 px-1">{content}</div>
    })}
  </div>

  if (inside && supply && board) return <PlanBoard supply={board} layout={circuit.layout} board={supply.hardware}
    power={power} powerSwitch={toggle} on={on} onPositions={next => flip(next)}
    onChange={hardware => {
      if (!power) save({ ...plan, installation: { ...installation, supply: { ...supply, hardware } } })
    }} backLabel="Build" onBack={() => setInside(false)} notice={notice} notify={notify}
    fed={result?.fed} status={power ? readings : undefined} />

  return <Page title={power ? plan.name + ' · Test' : title} actions={<div className="flex flex-wrap items-center gap-3">
    {!power && actions}
    {(tool || board) && toggle}
  </div>}>
    <section aria-label="Build" className="@container min-h-0 flex-1 overflow-hidden rounded-lg border border-border bg-viewport">
      <WiringContext value={{ wiring, save: next => save({ ...plan, ...saveWiring(walls, installation, next) }), openBoard: () => { choose('cable'); setInside(true) } }}>
        {tool ? <Suspense fallback={<p className="p-3 text-sm text-muted">Loading tools…</p>}>
          <PowerEditor meter={{ circuit, result, on, flip, fault: notice?.message ?? trips.map(t => t.message).join(' ') }}
            key={tool} tool={tool} choose={choose} walls={walls} installation={installation} wiring={wiring}
            save={next => save({ ...plan, walls, installation: next })} power={power} states={states} readings={readings}
            fault={notice?.message} operate={operate} trace={module?.label} traced={traced} />
        </Suspense> : <BuildView walls={walls} installation={installation} onPower={choose} onChange={walls => save({ ...plan, walls })} />}
      </WiringContext>
    </section>
  </Page>
}

import { Undo2 } from 'lucide-react'
import { useId, useState, type ReactNode } from 'react'
import { NoticeLine, useNotice } from '../bench/Notice'
import { Button } from '../components/ui/Button'
import { Switch } from '../components/ui/Switch'
import { Tabs, TabsList, TabsTrigger } from '../components/ui/Tabs'
import { boxProgress, hasBox } from './box'
import { BoxBench } from './BoxBench'
import { runCircuit } from './circuit'
import { DeviceList } from './DeviceList'
import { loadPlan, savePlan, type Device, type Layout, type Plan } from './model'
import { PlanCanvas, type Tool } from './PlanCanvas'

const hints: Record<Tool, string> = {
  select: 'Click a device to wire it · drag to select · middle-drag to pan · scroll to zoom',
  room: 'Drag on the grid to draw a room',
  cable: 'Drag from one device to another',
  lamp: 'Click the plan to place a lamp',
  switch: 'Click the plan to place a switch',
  outlet: 'Click the plan to place an outlet',
}

/**
 * Plan your own flat: draw rooms, place lamps, switches and outlets, cable them, then wire
 * each box from the back. With the power on the plan runs the real circuit: switches flip,
 * lamps light and outlets read like a plug-in tester. A fault trips the power off.
 * The plan is saved in this browser; undo covers layout edits, not box wiring.
 */
export function PlanPage({ heading }: { heading: ReactNode }) {
  const [plan, setPlan] = useState<Plan>(loadPlan)
  const [history, setHistory] = useState<Layout[]>([])
  const [tool, setTool] = useState<Tool>('select')
  const [openId, setOpenId] = useState<string | null>(null)
  const [power, setPower] = useState(false)
  // Switch positions by device id; off until flipped.
  const [on, setOn] = useState<Partial<Record<string, boolean>>>({})
  const [hovered, setHovered] = useState<string | null>(null)
  const [panel, setPanel] = useState('plan')
  const { notice, notify } = useNotice()
  const powerId = useId()
  const { layout, boxes } = plan
  // Power only stays on while the circuit has no fault, so `trip` is always null here.
  const live = power ? runCircuit(plan, on).states : null
  const boxed = layout.devices.filter(hasBox)
  const wired = boxed.filter((device) => {
    const { done, total } = boxProgress(device, layout, boxes)
    return total > 0 && done === total
  }).length

  function save(next: Plan) {
    setPlan(next)
    savePlan(next)
  }

  function edit(next: Layout) {
    setHistory([...history.slice(-49), layout])
    save({ ...plan, layout: next })
  }

  function undo() {
    const previous = history.at(-1)
    if (!previous) return
    setHistory(history.slice(0, -1))
    save({ ...plan, layout: previous })
  }

  function press(device: Device) {
    if (power) {
      if (device.kind !== 'switch') {
        notify('Turn the power off to work on a box.')
        return
      }
      const next = { ...on, [device.id]: !on[device.id] }
      setOn(next)
      const { trip } = runCircuit(plan, next)
      if (trip) {
        setPower(false)
        notify(trip)
      }
      return
    }
    if (!hasBox(device)) {
      notify('Supply cables come connected. The main cupboard comes later.')
      return
    }
    setHovered(null)
    setOpenId(device.id)
  }

  function switchPower(next: boolean) {
    const { trip } = runCircuit(plan, on)
    if (next && trip) {
      notify(trip)
      return
    }
    setPower(next)
  }

  function remove(device: Device) {
    setHovered(null)
    edit({
      ...layout,
      devices: layout.devices.filter((item) => item.id !== device.id),
      cables: layout.cables.filter((cable) => cable.from !== device.id && cable.to !== device.id),
    })
  }

  const open = layout.devices.find((device) => device.id === openId)
  if (open && hasBox(open)) {
    return (
      <BoxBench
        key={open.id}
        device={open}
        layout={layout}
        boxes={boxes}
        onChange={(connections) => save({ ...plan, boxes: { ...boxes, [open.id]: connections } })}
        onBack={() => setOpenId(null)}
      />
    )
  }

  return (
    <main className="mx-auto flex h-dvh max-w-[1480px] flex-col px-5 pt-5 pb-4 lg:px-9">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-3">
        <div className="mr-auto">{heading}</div>
        <span className="hidden font-mono text-xs text-muted xl:inline">{power ? 'Click a switch to flip it · turn the power off to edit' : hints[tool]}</span>
        {boxed.length > 0 && <span className="font-mono text-xs">{wired}/{boxed.length} wired</span>}
        <Button variant="ghost" className="px-2.5" aria-label="Undo" disabled={power || history.length === 0} onClick={undo}>
          <Undo2 className="size-4" aria-hidden="true" />
        </Button>
        <div className="flex items-center gap-2">
          <label htmlFor={powerId} className="text-sm text-muted">Power</label>
          <Switch id={powerId} checked={power} onCheckedChange={switchPower} />
        </div>
      </header>

      <Tabs value={panel} onValueChange={setPanel} className="mt-4 lg:hidden">
        <TabsList aria-label="View">
          <TabsTrigger value="plan">Plan</TabsTrigger>
          <TabsTrigger value="devices">Devices</TabsTrigger>
        </TabsList>
      </Tabs>

      <div className="mt-3 grid min-h-0 flex-1 lg:grid-cols-[13rem_1fr] lg:gap-6">
        <aside aria-label="Devices" className={`min-h-0 overflow-y-auto lg:block ${panel === 'devices' ? '' : 'hidden'}`}>
          <DeviceList
            layout={layout}
            boxes={boxes}
            live={live}
            onPress={press}
            onHover={setHovered}
            onRemove={remove}
            onRename={(room, name) => edit({ ...layout, rooms: layout.rooms.map((item) => item.id === room.id ? { ...item, name } : item) })}
          />
        </aside>
        <section aria-label="Plan" className={`relative min-h-0 overflow-hidden rounded-lg bg-viewport lg:block ${panel === 'plan' ? '' : 'hidden'}`}>
          <PlanCanvas
            layout={layout}
            boxes={boxes}
            tool={tool}
            onTool={setTool}
            live={live}
            highlighted={hovered}
            onChange={edit}
            onPress={press}
          />
        </section>
      </div>
      <NoticeLine notice={notice} className="mt-2 min-h-5" />
    </main>
  )
}

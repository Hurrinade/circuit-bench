import { useMutation, useQuery } from 'convex/react'
import { CircleQuestionMark, Undo2 } from 'lucide-react'
import { useId, useState } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { NoticeLine, useNotice } from '../bench/Notice'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { Page } from '@/shell/Page'
import { boxProgress, hasBox } from './box'
import { BoxBench } from './BoxBench'
import { runCircuit } from './circuit'
import { DeviceList } from './DeviceList'
import { firstFlatName, openFlat, useFlats } from './flats'
import { loadPlan, savePlan, toSaved, type Device, type Layout, type Plan } from './model'
import { PlanCanvas, type Tool } from './PlanCanvas'

// How each dock tool and the power switch work, listed in the help dialog.
const controls = [
  { name: 'Select', how: 'Click a device to wire its box. Drag to select, middle-drag to pan, scroll or pinch to zoom, double click to fit.' },
  { name: 'Room', how: 'Drag on the grid to draw a room.' },
  { name: 'Lamp, Switch, Outlet', how: 'Pick one, then click the plan to place it.' },
  { name: 'Cable', how: 'Drag from one device to another.' },
  { name: 'Power', how: 'Click a switch to flip it. Turn the power off to edit.' },
]

/**
 * Plan your own flat. Signed in, the account holds several and `planId` picks one (null or a
 * deleted id shows the newest); signed out, the browser holds a single flat. A first sign-up
 * starts the account from the browser's flat, so nothing drawn is lost.
 */
export function PlanPage({ planId }: { planId: Id<'plans'> | null }) {
  const flats = useFlats()
  const flat = flats ? openFlat(flats, planId) : undefined
  const saved = useQuery(api.plans.get, flat ? { id: flat._id } : 'skip')
  const save = useMutation(api.plans.save)
  const create = useMutation(api.plans.create)

  if (flats === null) {
    return <PlanEditor key="browser" title={firstFlatName} savesTo="browser" initial={loadPlan()} onSave={async (plan) => savePlan(plan)} />
  }
  // Only accounts from before multiple flats get here; the sidebar keeps at least one otherwise.
  if (flats?.length === 0) {
    return (
      <Page title={firstFlatName}>
        <div className="m-auto grid justify-items-center gap-3 text-sm text-muted">
          <p>No flats in this account yet.</p>
          <Button onClick={() => void create({ name: firstFlatName })}>Start a flat</Button>
        </div>
      </Page>
    )
  }
  if (!flat || !saved) {
    return (
      <Page title={flat?.name ?? firstFlatName}>
        <p className="m-auto text-sm text-muted">Loading plan</p>
      </Page>
    )
  }
  // Keyed by flat, so switching flats remounts the editor with that flat's plan.
  return <PlanEditor key={flat._id} title={flat.name} savesTo="account" initial={saved} onSave={(plan) => save({ id: flat._id, plan: toSaved(plan) })} />
}

/**
 * Draw rooms, place lamps, switches and outlets, cable them, then wire each box from the back.
 * With the power on the plan runs the real circuit: switches flip, lamps light and outlets read
 * like a plug-in tester. A fault trips the power off. Every edit is saved through `onSave`, and
 * the header shows the flat's `title` and where it saves (`savesTo`). Undo covers layout edits, not box wiring.
 */
function PlanEditor({ title, savesTo, initial, onSave }: { title: string; savesTo: 'account' | 'browser'; initial: Plan; onSave: (plan: Plan) => Promise<unknown> }) {
  const [plan, setPlan] = useState(initial)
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
    onSave(next).catch(() => notify('Could not save the last change. Check your connection.'))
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
    <Page
      title={<span className="truncate">{title}</span>}
      actions={<>
        {boxed.length > 0 && <span className="font-mono text-xs">{wired}/{boxed.length} wired</span>}
        <Button variant="ghost" className="px-2.5" aria-label="Undo" disabled={power || history.length === 0} onClick={undo}>
          <Undo2 className="size-4" aria-hidden="true" />
        </Button>
        <div className="flex items-center gap-2">
          <label htmlFor={powerId} className="text-sm text-muted">Power</label>
          <Switch id={powerId} checked={power} onCheckedChange={switchPower} />
        </div>
        <SaveDot savesTo={savesTo} />
        <PlanHelp />
      </>}
    >
      <Tabs value={panel} onValueChange={setPanel} className="mb-3 lg:hidden">
        <TabsList aria-label="View">
          <TabsTrigger value="plan">Plan</TabsTrigger>
          <TabsTrigger value="devices">Devices</TabsTrigger>
        </TabsList>
      </Tabs>

      <div className="grid min-h-0 flex-1 lg:grid-cols-[13rem_1fr] lg:gap-6">
        <aside aria-label="Devices" className={`-mx-1.5 min-h-0 overflow-y-auto px-1.5 lg:block ${panel === 'devices' ? '' : 'hidden'}`}>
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
    </Page>
  )
}

/** Where edits are saved, as a coloured dot; hover or focus it for the words. */
function SaveDot({ savesTo }: { savesTo: 'account' | 'browser' }) {
  const label = savesTo === 'account' ? 'Saved to account' : 'Saved in this browser only. Sign in from the sidebar to save it to an account.'
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span role="img" aria-label={label} tabIndex={0} className="flex size-6 items-center justify-center rounded-md focus-visible:outline-2 focus-visible:outline-accent">
          <span className={cn('size-2 rounded-full', savesTo === 'account' ? 'bg-success' : 'bg-warning')} />
        </span>
      </TooltipTrigger>
      <TooltipContent className="max-w-64">{label}</TooltipContent>
    </Tooltip>
  )
}

/** The "?" button: a dialog explaining the dock tools and the power switch. */
function PlanHelp() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="ghost" className="px-2.5" aria-label="How to use the planner">
          <CircleQuestionMark className="size-4" aria-hidden="true" />
        </Button>
      </DialogTrigger>
      <DialogContent aria-describedby={undefined}>
        <DialogTitle>How to use the planner</DialogTitle>
        <dl className="mt-4 grid gap-3 text-sm">
          {controls.map(({ name, how }) => (
            <div key={name}>
              <dt className="font-medium">{name}</dt>
              <dd className="text-muted">{how}</dd>
            </div>
          ))}
        </dl>
      </DialogContent>
    </Dialog>
  )
}

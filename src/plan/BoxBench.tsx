import { ChevronLeft, RotateCcw } from 'lucide-react'
import { NoticeLine, useNotice } from '../bench/Notice'
import { useWiring } from '../bench/useWiring'
import type { Connections } from '../bench/wiring'
import { WiringView } from '../bench/WiringView'
import { Button } from '../components/ui/Button'
import { LampBlock } from '../switch/LampHardware'
import { RearSwitch } from '../switch/SwitchHardware'
import { RearOutlet } from '../outlet/OutletHardware'
import { boxLesson, boxProgress, connectorRows, connectorX, type BoxKind } from './box'
import { Connector } from './Connector'
import { kindName, type Boxes, type Device, type Layout } from './model'

type BoxBenchProps = {
  device: Device & { kind: BoxKind }
  layout: Layout
  boxes: Boxes
  onChange: (connections: Connections<string, string>) => void
  onBack: () => void
}

/**
 * Back of one box from the plan, wired like a lesson but with no right answer:
 * the plan tests it once the power is on. Render with a `key` per device.
 */
export function BoxBench({ device, layout, boxes, onChange, onBack }: BoxBenchProps) {
  const lesson = boxLesson(device, layout)
  const connections = boxes[device.id] ?? {}
  const { notice, notify } = useNotice()
  const wiring = useWiring(lesson, connections, onChange, notify)
  const { done, total } = boxProgress(device, layout, boxes)
  // Terminals and connectors holding a wire that is not locked yet.
  // Wiring kept for deleted cables stays in storage (so undo can restore it) but is ignored here.
  const open = Object.keys(lesson.conductors).flatMap((id) => {
    const connection = connections[id]
    return connection && !connection.clamped ? [connection.terminal] : []
  })

  const hardware = (
    <>
      {device.kind === 'lamp' ? <LampBlock /> : device.kind === 'switch' ? <RearSwitch open={open} /> : <RearOutlet />}
      {device.kind !== 'lamp' && Object.entries(connectorRows).map(([id, y]) => (
        <Connector key={id} x={connectorX} y={y} open={open.includes(id)} />
      ))}
    </>
  )

  return (
    <main className="mx-auto flex h-dvh max-w-[1480px] flex-col px-5 pt-5 pb-4 lg:px-9">
      <header className="flex items-center gap-2">
        <Button variant="ghost" className="-ml-2 px-2" aria-label="Back to plan" onClick={onBack}>
          <ChevronLeft className="size-4.5" aria-hidden="true" />
        </Button>
        <h1 className="mr-auto flex min-w-0 items-center gap-2 text-lg font-semibold tracking-tight sm:text-xl">
          <button type="button" className="hidden font-normal text-muted hover:text-foreground sm:inline" onClick={onBack}>My flat</button>
          <span aria-hidden="true" className="hidden font-normal text-muted sm:inline">/</span>
          <span className="truncate">{device.label} {kindName[device.kind]}</span>
        </h1>
        {total > 0 && <span className={`font-mono text-xs ${done === total ? 'text-success' : 'text-warning'}`}>{done}/{total} locked</span>}
        <Button variant="ghost" onClick={() => onChange({})}><RotateCcw className="size-4" aria-hidden="true" /> Reset</Button>
      </header>

      <section aria-label="Back of the box" className="relative mt-3 min-h-0 flex-1">
        <WiringView
          lesson={lesson}
          board="box"
          hardware={hardware}
          selected={wiring.selected}
          connections={connections}
          onSelect={wiring.select}
          onConnect={wiring.connect}
          onDisconnect={wiring.disconnect}
          onToggleClamp={wiring.toggleClamp}
        />
        {total === 0 && (
          <p className="absolute inset-x-0 top-0 text-center text-sm text-muted">Draw a cable to {device.label} on the plan to bring wires into this box.</p>
        )}
        <NoticeLine notice={notice} className="absolute inset-x-0 bottom-0" />
      </section>
    </main>
  )
}

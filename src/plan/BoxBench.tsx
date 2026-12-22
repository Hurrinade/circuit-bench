import { ChevronLeft, RotateCcw } from 'lucide-react'
import { NoticeLine, useNotice } from '../bench/Notice'
import { useWiring } from '../bench/useWiring'
import type { Connections } from '../bench/wiring'
import { WiringView } from '../bench/WiringView'
import { Button } from '@/components/ui/button'
import { Page } from '@/shell/Page'
import { LampBlock } from '../switch/LampHardware'
import { RearSwitch } from '../switch/SwitchHardware'
import { RearOutlet } from '../outlet/OutletHardware'
import { boxLesson, boxProgress, connectorRows, connectorX, type BoxKind, type BoxLesson } from './box'
import { Connector, JunctionBox } from './Connector'
import { kindName, type Boxes, type Device, type Layout } from './model'

type BoxBenchProps = {
  device: Device & { kind: BoxKind }
  layout: Layout
  boxes: Boxes
  onChange: (connections: Connections<string, string>) => void
  actions: React.ReactNode
  onBack: () => void
}

/**
 * Back of one box from the plan, wired like a lesson but with no right answer:
 * the plan tests it once the power is on. Render with a `key` per device.
 */
export function BoxBench({ device, layout, boxes, onChange, actions, onBack }: BoxBenchProps) {
  const { done, total } = boxProgress(device, layout, boxes)
  return (
    <Page
      title={<>
        <button type="button" className="flex items-center gap-1 font-normal text-muted hover:text-foreground" onClick={onBack}>
          <ChevronLeft className="size-4.5" aria-hidden="true" />Plan
        </button>
        <span aria-hidden="true" className="font-normal text-muted">/</span>
        <span className="truncate">{device.label} {kindName[device.kind]}</span>
      </>}
      actions={<>
        {actions}
        {total > 0 && <span className={`font-mono text-xs ${done === total ? 'text-success' : 'text-warning'}`}>{done}/{total} locked</span>}
        <Button variant="ghost" onClick={() => onChange({})}><RotateCcw className="size-4" aria-hidden="true" /> Reset</Button>
      </>}
    >
      <BoxWorkspace device={device} layout={layout} connections={boxes[device.id] ?? {}} onChange={onChange} />
    </Page>
  )
}

type WorkspaceProps = Pick<BoxBenchProps, 'device' | 'layout' | 'onChange'> & {
  connections: Connections<string, string>
  controls?: (lesson: BoxLesson, wiring: ReturnType<typeof useWiring<string, string, 'box'>>) => React.ReactNode
}

/** Both wall installations and the plan use the same terminals, gestures and clamps. */
export function BoxWorkspace({ device, layout, connections, onChange, controls }: WorkspaceProps) {
  const lesson = boxLesson(device, layout)
  const { notice, notify } = useNotice()
  const wiring = useWiring(lesson, connections, onChange, notify)
  // Terminals and connectors holding a wire that is not locked yet.
  const open = Object.keys(lesson.conductors).flatMap((id) => {
    const connection = connections[id]
    return connection && !connection.clamped ? [connection.terminal] : []
  })

  const hardware = (
    <>
      {device.kind === 'junction' ? <JunctionBox open={open} /> : device.kind === 'lamp' ? <LampBlock /> : device.kind === 'switch' ? <RearSwitch open={open} /> : <RearOutlet />}
      {(device.kind === 'switch' || device.kind === 'outlet') && Object.entries(connectorRows).map(([id, y]) => (
        <Connector key={id} x={connectorX} y={y} open={open.includes(id)} />
      ))}
    </>
  )

  return (
    <>
      <section aria-label="Back of the box" className="relative min-h-0 flex-1 rounded-lg bg-viewport">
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
        {wiring.selected && lesson.conductors[wiring.selected] && (
          <p className="pointer-events-none absolute inset-x-0 top-3 text-center text-sm text-accent">
            {lesson.boards.box.jackets?.[lesson.conductors[wiring.selected].jacket ?? 0]} · {lesson.conductors[wiring.selected].name}
          </p>
        )}
        {!lesson.boards.box.jackets?.length && (
          <p className="absolute inset-x-0 top-3 text-center text-sm text-muted">Draw a cable to {device.label} on the plan to bring wires into this box.</p>
        )}
        <NoticeLine notice={notice} className="absolute inset-x-0 bottom-3" />
      </section>
      {controls?.(lesson, wiring)}
    </>
  )
}

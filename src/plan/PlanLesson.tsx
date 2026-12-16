import { RotateCcw } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Page } from '@/shell/Page'
import { PlanCanvas, type Tool } from './PlanCanvas'
import { Materials, RoutePreview, previewRoutes, type Proposal } from './PlanControls'
import type { Layout } from './model'
import { circuits, hasRun, metres } from './routes'

const practice: Layout = {
  rooms: [{ id: 'room', name: 'Workshop', x: 2, y: 2, w: 18, h: 12 }],
  devices: [
    { id: 'board', kind: 'supply', label: 'DB', x: 4, y: 11 },
    { id: 'j', kind: 'junction', label: 'J1', x: 9, y: 9 },
    { id: 'a', kind: 'lamp', label: 'L1', x: 16, y: 5 },
    { id: 'b', kind: 'lamp', label: 'L2', x: 9, y: 5 },
    { id: 'socket', kind: 'outlet', label: 'O1', x: 18, y: 12 },
  ],
  cables: [
    { id: '1', from: 'board', to: 'j' },
    { id: '2', from: 'j', to: 'b' },
    { id: '3', from: 'board', to: 'socket', via: [{ x: 4, y: 12 }] },
    { id: '4', from: 'j', to: 'a' },
  ],
}

const lessons = {
  cable: { title: 'Cable routing', task: 'Choose Cable. Tap J1, add a bend on the grid, then finish at L1. Select the route to redraw it.' },
  room: { title: 'Connect a room', task: 'Choose Connect. Use J1 as the source for Lighting. Check the dashed paths and add both routes. The socket already has a cable.' },
  trace: { title: 'Trace a circuit', task: 'Choose the circuit that reaches both lamps. A trace follows cable paths, even when the terminals are loose.' },
  estimate: { title: 'Material estimates', task: 'Open Materials and find the total cable length. Draw a detour with Reroute and compare the new total.' },
}

function PlanLesson({ topic }: { topic: keyof typeof lessons }) {
  const initial = topic === 'room' ? { ...practice, cables: practice.cables.filter(c => c.from === 'board') }
    : topic === 'cable' ? { ...practice, cables: practice.cables.slice(0, -1) } : practice
  const [choice, setChoice] = useState<Proposal | null>(null)
  const [layout, setLayout] = useState(initial)
  const [tool, setTool] = useState<Tool>('select')
  const [selected, setSelected] = useState('')
  const [measured, setMeasured] = useState(false)
  const [version, setVersion] = useState(0)
  const groups = circuits(layout)
  const trace = groups.find(group => group.id === selected)
  const { title, task } = lessons[topic]
  const preview = choice ? previewRoutes(layout, choice) : undefined
  const complete = {
    room: hasRun(layout, 'j', 'a') && hasRun(layout, 'j', 'b'),
    cable: layout.cables.some(c => [c.from, c.to].includes('j') && [c.from, c.to].includes('a') && c.via?.length),
    trace: trace?.ids.has('a') && trace.ids.has('b'),
    estimate: measured && metres(layout) > metres(initial) && layout.cables.some(c =>
      c.via?.length && initial.cables.some(original => original.id === c.id && metres(layout, [c]) > metres(initial, [original]))),
  }[topic]

  function reset() {
    setChoice(null)
    setVersion(version + 1)
    setLayout(initial)
    setTool('select')
    setSelected('')
    setMeasured(false)
  }

  return <Page title={title} actions={<>
    <Materials floors={[{ id: 'sample', name: 'Practice', layout, boxes: {} }]} onOpen={() => setMeasured(true)} />
    <Button variant="ghost" onClick={reset}><RotateCcw className="size-4" />Reset</Button>
  </>}>
    <p className="mb-2 text-sm">{task}</p>
    <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
      {topic === 'trace' && groups.map((group, i) => <Button key={group.id} variant={group === trace ? 'default' : 'outline'} onClick={() => setSelected(group.id)}>Circuit {i+1}</Button>)}
      <span className={complete ? 'text-success' : 'text-muted'} role="status">{complete ? 'Complete' : trace ? 'Try another circuit.' : 'Practice only'} · {metres(layout)} m</span>
    </div>
    {choice && preview && <RoutePreview layout={layout} choice={choice} preview={preview} onChange={setChoice} onCancel={() => setChoice(null)}
      onApply={() => {
        setLayout({ ...layout, cables: [...layout.cables, ...preview] })
        setChoice(null)
      }} />}
    <div className="min-h-0 flex-1 overflow-hidden rounded-lg border border-border bg-viewport">
      <PlanCanvas key={version} layout={layout} boxes={{}} tool={tool} onTool={setTool} trace={trace} live={null} readOnly={topic === 'trace'}
        preview={preview} onConnect={topic === 'room' ? () => setChoice({ source: 'board', room: 'room', group: 'Lighting' }) : undefined}
        highlighted={null} onChange={setLayout} onPress={() => {}} hint={choice || topic === 'trace' ? 'Practice plan · Changes stay here until you reset or leave.' : undefined} />
    </div>
  </Page>
}

export function CableLesson() { return <PlanLesson topic="cable" /> }
export function RoomLesson() { return <PlanLesson topic="room" /> }
export function TraceLesson() { return <PlanLesson topic="trace" /> }
export function EstimateLesson() { return <PlanLesson topic="estimate" /> }

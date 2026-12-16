import { RotateCcw } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Page } from '@/shell/Page'
import { NoticeLine, useNotice } from '../bench/Notice'
import { StepsCard, type Step } from '../bench/StepsCard'
import { useWiring } from '../bench/useWiring'
import { getConnectionResult, jacketOffset, type Connections } from '../bench/wiring'
import { WiringView } from '../bench/WiringView'
import { LampBlock } from '../switch/LampHardware'
import { switchLesson } from '../switch/lesson'
import { Connector, JunctionBox } from './Connector'
import { connector, cores, junctionTerminals, type BoxLesson } from './box'

const { boards, terminals, conductors } = switchLesson
const lamp: BoxLesson = {
  boards: { box: { ...boards.lamp, id: 'box' } },
  terminals: Object.fromEntries([terminals['lamp-L'], terminals['lamp-N'], terminals['lamp-PE']].map(t => [t.id, { ...t, board: 'box' as const }])),
  conductors: Object.fromEntries(Object.values(conductors).filter(c => c.board === 'lamp').map(c => [c.id, { ...c, board: 'box' as const }])),
  finish: 'Check the lamp',
  success: 'All three lamp terminals match the exercise.',
}

function spliceLesson(single: boolean): BoxLesson {
  const jackets = ['Feed', 'Branch 1', 'Branch 2']
  const groups = single ? [connector('A', 0, 0.55)] : junctionTerminals
  const wires = jackets.flatMap((label, jacket) => groups.map(({ id }, index) => {
    const core = cores[index]
    const wire = jacket + '-' + id
    return [wire, {
      id: wire, board: 'box' as const, jacket, ...core, name: label + ' · ' + core.name,
      looseX: jacketOffset(jacket, 3) + (single ? 0 : (index - 1) * 0.46),
      looseY: index === 1 ? -1.9 : -1.55, terminals: [id],
    }] as const
  }))
  return {
    boards: { box: { id: 'box', label: 'Splice', clamp: 'lever', entryRotation: [0, 0, 0], markings: 'light', jackets } },
    terminals: Object.fromEntries(groups.map(group => [group.id, group])),
    conductors: Object.fromEntries(wires),
    finish: 'Check the connections',
    success: single ? 'All three ends share one connection.' : 'Both branches match the feed. A, B and C remain separate.',
  }
}

const parts = {
  junction: {
    name: 'Junction box', lesson: spliceLesson(false),
    steps: ['Branch one simulated feed to two cables. Tap a tip to identify it, then tap a free entry.', 'Group the three line ends in A, neutrals in B and protective earths in C. These letters belong to this exercise.', 'Tap the round control above each group to lock it. Check your work.'],
  },
  connector: {
    name: 'Lever connector', lesson: spliceLesson(true),
    steps: ['Practice a single connection with three matching ends. Each entry holds one wire.', 'Drag each tip into a separate ring, or tap a tip and then the ring.', 'Tap the round control to lock the group. Tap again to release it.'],
  },
  lamp: {
    name: 'Lamp terminal block', lesson: lamp,
    steps: ['Tap a wire tip to see its name. Tap an entry to seat it, or drag the tip directly.', 'Match switched line to L, neutral to N and protective earth to the earth symbol on this model.', 'Tap each screw to lock its wire, then check the lamp.'],
  },
}

function PartLesson({ kind }: { kind: keyof typeof parts }) {
  const { name, lesson, steps } = parts[kind]
  const [connections, setConnections] = useState<Connections<string, string>>({})
  const [show, setShow] = useState(true)
  const { notice, notify, clearNotice } = useNotice()
  const wiring = useWiring(lesson, connections, next => { setConnections(next); clearNotice() }, notify)
  const open = Object.values(connections).flatMap(c => c && !c.clamped ? [c.terminal] : [])
  const instructions: Step[] = steps.map((body, i) => ({ key: body, number: i + 1, body }))
  const secured = Object.values(connections).filter(c => c?.clamped).length

  function check() {
    const result = getConnectionResult(lesson, connections)
    notify(result.message, result.passed ? 'success' : 'warning')
  }

  return (
    <Page title={name} actions={<>
      <span className="text-xs text-muted">{secured}/{Object.keys(lesson.conductors).length} locked</span>
      <Button variant="ghost" onClick={() => { wiring.setSelected(null); setConnections({}); clearNotice() }}><RotateCcw className="size-4" />Reset</Button>
      <Button onClick={check}>Check</Button>
    </>}>
      <div className="flex min-h-0 flex-1 flex-col gap-3 lg:flex-row">
        <section className="relative min-h-0 flex-1 rounded-lg bg-viewport" aria-label="Practice wiring">
          {wiring.selected && <p className="pointer-events-none absolute inset-x-0 top-3 z-10 text-center text-sm text-accent">{lesson.conductors[wiring.selected].name}</p>}
          <WiringView lesson={lesson} board="box" connections={connections} selected={wiring.selected}
            hardware={kind === 'lamp' ? <LampBlock /> : kind === 'junction' ? <JunctionBox open={open} /> : <Connector x={0} y={0.55} open={open.includes('A')} />}
            onConnect={wiring.connect} onSelect={wiring.select} onDisconnect={wiring.disconnect} onToggleClamp={wiring.toggleClamp} />
        </section>
        <div className="max-h-[36%] overflow-y-auto lg:max-h-full">
          <StepsCard open={show} onOpenChange={setShow} steps={instructions} />
        </div>
      </div>
      <NoticeLine notice={notice} className="mt-2 min-h-5" />
      <p className="text-xs text-muted">Simulation only. A matching exercise does not verify a real installation.</p>
    </Page>
  )
}

export function JunctionLesson() { return <PartLesson kind="junction" /> }
export function ConnectorLesson() { return <PartLesson kind="connector" /> }
export function LampLesson() { return <PartLesson kind="lamp" /> }

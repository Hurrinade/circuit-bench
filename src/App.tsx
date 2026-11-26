import { ArrowUpRight, Check, FlaskConical, Plug, RotateCcw, Zap } from 'lucide-react'
import { useState } from 'react'
import { Button } from './components/ui/Button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './components/ui/Select'
import { FrontView, RearView } from './outlet/OutletViews'
import { conductors, getConnectionResult, isOutlet, outlets, terminalDrawing, terminalSheet, manufacturerCad, type Connections, type Entry, type Outlet, type Terminal } from './outlet/lesson'

type Notice = { message: string; tone: 'warning' | 'success' | 'neutral' }

const initialNotice: Notice = {
  message: 'Drag a wire to a terminal, then click the screw marker to close the clamp.',
  tone: 'neutral',
}
const noticeColor = { warning: 'text-warning', success: 'text-success', neutral: 'text-muted' } as const

export function App() {
  const [outlet, setOutlet] = useState<Outlet>('077213')
  const [selected, setSelected] = useState<Terminal | null>(null)
  const [connections, setConnections] = useState<Connections>({})
  const [tested, setTested] = useState(false)
  const [notice, setNotice] = useState<Notice>(initialNotice)

  const model = outlets[outlet]
  const secured = conductors.filter(({ id }) => connections[id]?.clamped).length

  function reset() {
    setSelected(null)
    setConnections({})
    setTested(false)
    setNotice(initialNotice)
  }

  function selectOutlet(value: string) {
    if (!isOutlet(value)) return
    setOutlet(value)
    reset()
  }

  function selectWire(wire: Terminal) {
    const next = selected === wire ? null : wire
    setSelected(next)
    if (!next) {
      setNotice(initialNotice)
    } else if (connections[wire]?.clamped) {
      setNotice({ message: 'Open the screw clamp to move this wire.', tone: 'neutral' })
    } else {
      setNotice({ message: 'Choose a terminal, or drag the selected wire end.', tone: 'neutral' })
    }
  }

  function connectWire(wire: Terminal, terminal: Terminal, entry: Entry = 0) {
    const current = connections[wire]
    if (current?.terminal === terminal && current.entry === entry) {
      setSelected(null)
      if (!current.clamped) setNotice({ message: 'Click the screw marker to close the clamp.', tone: 'neutral' })
      return
    }
    if (current?.clamped) {
      setNotice({ message: 'Open the screw clamp to move this wire.', tone: 'warning' })
      return
    }
    if (conductors.some(({ id }) => id !== wire && connections[id]?.terminal === terminal)) {
      setNotice({ message: 'This terminal is already occupied in the exercise.', tone: 'warning' })
      return
    }
    setConnections({ ...connections, [wire]: { terminal, entry, clamped: false } })
    setSelected(null)
    setTested(false)
    setNotice({ message: 'Wire seated. Click the screw marker to close the clamp.', tone: 'neutral' })
  }

  function toggleClamp(terminal: Terminal) {
    const wire = conductors.find(({ id }) => connections[id]?.terminal === terminal)
    const current = wire && connections[wire.id]
    if (!wire || !current) {
      setNotice({ message: 'Seat a wire before closing this clamp.', tone: 'neutral' })
      return
    }
    setConnections({ ...connections, [wire.id]: { ...current, clamped: !current.clamped } })
    setTested(false)
    setNotice({ message: current.clamped ? 'Clamp open. The wire can move again.' : 'Clamp closed.', tone: 'neutral' })
  }

  function disconnectWire(wire: Terminal) {
    if (connections[wire]?.clamped) return
    const next = { ...connections }
    delete next[wire]
    setConnections(next)
    setTested(false)
    setSelected(null)
    setNotice(initialNotice)
  }

  function test() {
    const result = getConnectionResult(connections)
    setTested(result.passed)
    setNotice({ message: result.message, tone: result.passed ? 'success' : 'warning' })
  }

  return (
    <main className="mx-auto max-w-[1480px] px-5 pt-6 pb-6 lg:px-9">
      <section aria-labelledby="lesson-title">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 id="lesson-title" className="flex items-center gap-2.5 text-xl font-semibold tracking-tight">
            <Zap aria-hidden="true" className="size-4.5 fill-accent text-accent" />
            Connect a Schuko outlet
          </h1>
          <Select value={outlet} onValueChange={selectOutlet}>
            <SelectTrigger aria-label="Outlet model"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="077213">Mosaic · White</SelectItem>
              <SelectItem value="079213">Mosaic · Aluminium</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="grid lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <section aria-labelledby="front-view" className="relative h-[26rem] min-w-0 lg:h-[clamp(26rem,58vh,38rem)]">
            <FrontView finish={model.finish} tested={tested} />
            <div className="pointer-events-none absolute top-3 left-0 flex items-center gap-2 text-xs text-muted">
              <h2 id="front-view" className="font-medium text-foreground">Front</h2>
              <Plug className={tested ? 'size-3.5 text-success' : 'size-3.5'} aria-hidden="true" />
              {tested ? <span className="text-success">Virtual tester on</span> : 'Virtual tester disconnected'}
            </div>
          </section>

          <section aria-labelledby="rear-view" className="relative mask-b-from-75% h-[26rem] min-w-0 lg:h-[clamp(26rem,58vh,38rem)]">
            <RearView
              finish={model.finish}
              selected={selected}
              connections={connections}
              onSelect={selectWire}
              onConnect={connectWire}
              onToggleClamp={toggleClamp}
            />
            <div className="pointer-events-none absolute top-3 left-0 flex items-center gap-2 text-xs text-muted">
              <h2 id="rear-view" className="font-medium text-foreground">Back</h2>
              <span className="font-mono">{secured}/3 clamps closed</span>
            </div>
          </section>
        </div>

        <div className="flex flex-wrap items-start justify-between gap-x-5 gap-y-4">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Choose a wire">
            {conductors.map(({ id, name, marker }) => {
              const connection = connections[id]
              return (
                <Button
                  key={id}
                  variant="outline"
                  aria-pressed={selected === id}
                  aria-label={`Select ${name} wire`}
                  className="aria-pressed:border-accent aria-pressed:bg-accent/10"
                  onClick={() => selectWire(id)}
                >
                  <span className={`size-2 rounded-full ${marker}`} aria-hidden="true" />
                  {name}
                  {connection?.clamped && <Check className="size-3.5 text-success" aria-label="Clamp closed" />}
                </Button>
              )
            })}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" onClick={reset}><RotateCcw className="size-4" aria-hidden="true" /> Reset</Button>
            <Button onClick={test}><FlaskConical className="size-4" aria-hidden="true" /> Run virtual test</Button>
          </div>
          {selected && (
            <div className="flex w-full flex-wrap items-center gap-2" role="group" aria-label="Terminals for the selected wire">
              <span className="mr-1 text-xs text-muted">
                {connections[selected]?.clamped ? 'Open the clamp to move the wire' : 'Connect to'}
              </span>
              {!connections[selected]?.clamped && conductors.map(({ id, name }) => (
                <Button key={id} variant="outline" onClick={() => connectWire(selected, id)} aria-label={`Connect to ${name} terminal`}>
                  {id}
                </Button>
              ))}
              {connections[selected] && (
                <Button variant="outline" onClick={() => {
                  const terminal = connections[selected]?.terminal
                  if (terminal) toggleClamp(terminal)
                }}>
                  {connections[selected].clamped ? 'Open clamp' : 'Close clamp'}
                </Button>
              )}
              {connections[selected] && !connections[selected].clamped && (
                <Button variant="ghost" onClick={() => disconnectWire(selected)}>Disconnect</Button>
              )}
            </div>
          )}
          <p role="status" className={`min-h-5 w-full text-sm ${noticeColor[notice.tone]}`}>{notice.message}</p>
        </div>

        <footer className="mt-6 flex flex-wrap items-center justify-between gap-x-5 gap-y-2 text-xs text-muted">
          <span>Legrand Mosaic · {outlet} · Manufacturer CAD</span>
          <div className="flex flex-wrap gap-4">
            <a className="inline-flex items-center gap-1.5 hover:text-foreground hover:underline" href={model.reference} target="_blank" rel="noreferrer">
              Product reference <ArrowUpRight className="size-3.5" aria-hidden="true" />
            </a>
            <a className="inline-flex items-center gap-1.5 hover:text-foreground hover:underline" href={terminalDrawing} target="_blank" rel="noreferrer">
              Terminal drawing <ArrowUpRight className="size-3.5" aria-hidden="true" />
            </a>
            <a className="inline-flex items-center gap-1.5 hover:text-foreground hover:underline" href={terminalSheet} target="_blank" rel="noreferrer">
              Technical sheet <ArrowUpRight className="size-3.5" aria-hidden="true" />
            </a>
            <a className="inline-flex items-center gap-1.5 hover:text-foreground hover:underline" href={manufacturerCad} target="_blank" rel="noreferrer">
              Source CAD <ArrowUpRight className="size-3.5" aria-hidden="true" />
            </a>
          </div>
        </footer>
      </section>
    </main>
  )
}

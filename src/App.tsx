import { FlaskConical, Plug, RotateCcw, Zap } from 'lucide-react'
import { useState } from 'react'
import { Button } from './components/ui/Button'
import { FrontView, RearView } from './outlet/OutletViews'
import { conductors, getConnectionResult, type Connections, type Entry, type Terminal } from './outlet/lesson'

// Feedback on what the user just did. `id` changes on every notice so the fade restarts.
type Notice = { message: string; tone: 'warning' | 'success'; id: number }

const noticeColor = { warning: 'text-warning', success: 'text-success' } as const

export function App() {
  const [selected, setSelected] = useState<Terminal | null>(null)
  const [connections, setConnections] = useState<Connections>({})
  const [tested, setTested] = useState(false)
  const [notice, setNotice] = useState<Notice | null>(null)

  const secured = conductors.filter(({ id }) => connections[id]?.clamped).length

  function notify(message: string, tone: Notice['tone']) {
    setNotice((previous) => ({ message, tone, id: (previous?.id ?? 0) + 1 }))
  }

  function reset() {
    setSelected(null)
    setConnections({})
    setTested(false)
    setNotice(null)
  }

  function selectWire(wire: Terminal) {
    setSelected(selected === wire ? null : wire)
  }

  function connectWire(wire: Terminal, terminal: Terminal, entry: Entry = 0) {
    const current = connections[wire]
    if (current?.terminal === terminal && current.entry === entry) {
      setSelected(null)
      return
    }
    if (current?.clamped) {
      notify('Open the screw clamp to move this wire.', 'warning')
      return
    }
    if (conductors.some(({ id }) => id !== wire && connections[id]?.terminal === terminal)) {
      notify('This terminal is already occupied.', 'warning')
      return
    }
    setConnections({ ...connections, [wire]: { terminal, entry, clamped: false } })
    setSelected(null)
    setTested(false)
  }

  function toggleClamp(terminal: Terminal) {
    const wire = conductors.find(({ id }) => connections[id]?.terminal === terminal)
    const current = wire && connections[wire.id]
    if (!wire || !current) return
    setConnections({ ...connections, [wire.id]: { ...current, clamped: !current.clamped } })
    setTested(false)
  }

  function test() {
    const result = getConnectionResult(connections)
    setTested(result.passed)
    notify(result.message, result.passed ? 'success' : 'warning')
  }

  return (
    <main className="mx-auto flex h-dvh max-w-[1480px] flex-col px-5 pt-5 pb-4 lg:px-9">
      <header className="flex flex-wrap items-center gap-x-2 gap-y-3">
        <h1 className="mr-auto flex items-center gap-2.5 text-lg font-semibold tracking-tight sm:text-xl">
          <Zap aria-hidden="true" className="size-4.5 fill-accent text-accent" />
          Connect a Schuko outlet
        </h1>
        <Button variant="ghost" onClick={reset}><RotateCcw className="size-4" aria-hidden="true" /> Reset</Button>
        <Button onClick={test}><FlaskConical className="size-4" aria-hidden="true" /> Run virtual test</Button>
      </header>

      <div className="relative mt-3 grid min-h-0 flex-1 grid-rows-[2fr_3fr] lg:grid-cols-[2fr_3fr] lg:grid-rows-1">
        <section aria-labelledby="front-view" className="relative min-h-0 min-w-0">
          <FrontView tested={tested} />
          <div className="pointer-events-none absolute top-0 left-0 flex items-center gap-2 text-xs text-muted">
            <h2 id="front-view" className="font-medium text-foreground">Front</h2>
            <Plug className={tested ? 'size-3.5 text-success' : 'size-3.5'} aria-hidden="true" />
            {tested ? <span className="text-success">Tester on</span> : 'Tester off'}
          </div>
        </section>

        <section aria-labelledby="rear-view" className="relative min-h-0 min-w-0">
          <RearView
            selected={selected}
            connections={connections}
            onSelect={selectWire}
            onConnect={connectWire}
            onToggleClamp={toggleClamp}
          />
          <div className="pointer-events-none absolute top-0 left-0 flex items-center gap-2 text-xs text-muted">
            <h2 id="rear-view" className="font-medium text-foreground">Back</h2>
            <span className="font-mono">{secured}/3 clamps</span>
          </div>
        </section>

        <p role="status" className="pointer-events-none absolute inset-x-0 bottom-0 text-center text-sm">
          {notice && <span key={notice.id} className={`animate-notice ${noticeColor[notice.tone]}`}>{notice.message}</span>}
        </p>
      </div>
    </main>
  )
}

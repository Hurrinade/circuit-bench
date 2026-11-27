import { RotateCcw } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Button } from '../components/ui/Button'
import { Tabs, TabsList, TabsTrigger } from '../components/ui/Tabs'
import { clampCopy, getConnectionResult, type Board, type Conductor, type Connections, type Entry, type WiringLesson } from './wiring'
import { StepsCard } from './StepsCard'
import { WiringView } from './WiringView'

// Feedback on what the user just did. `id` changes on every notice so the fade restarts.
type Notice = { message: string; tone: 'warning' | 'success'; id: number }

const noticeColor = { warning: 'text-warning', success: 'text-success' } as const

export type BenchState<W extends string, T extends string> = {
  connections: Connections<W, T>
  /** The last test passed and nothing changed since. */
  tested: boolean
  /** Checks the wiring and shows the result below the views. Lessons call it from their front device. */
  runTest: () => void
}

type LessonBenchProps<W extends string, T extends string, B extends string> = {
  lesson: WiringLesson<W, T, B>
  /** Top-left of the top bar: the lesson title and picker. */
  heading: ReactNode
  /** Front 3D view. */
  front: (state: BenchState<W, T>) => ReactNode
  /** Short status next to the Front label. */
  frontStatus: (state: BenchState<W, T>) => ReactNode
  /** A device seen from the back. Called only when the bench state changes, not during drags. */
  rear: (board: B, state: BenchState<W, T>) => ReactNode
  /** Clears lesson state the bench does not own, like a plugged-in tester. */
  onReset?: () => void
}

/**
 * Shared lesson screen: top bar, front and back views, wiring state and the wiring check.
 * There is no test button: each lesson tests through its front device (tester, rocker).
 * Lessons with several boards get tabs above the back view.
 * Render it with a `key` per lesson so switching lessons starts fresh.
 */
export function LessonBench<W extends string, T extends string, B extends string>({ lesson, heading, front, frontStatus, rear, onReset }: LessonBenchProps<W, T, B>) {
  const boards = Object.values<Board & { id: B }>(lesson.boards)
  const conductors = Object.values<Conductor<T, B> & { id: W }>(lesson.conductors)
  const [board, setBoard] = useState(boards[0].id)
  const [selected, setSelected] = useState<W | null>(null)
  const [connections, setConnections] = useState<Connections<W, T>>({})
  const [tested, setTested] = useState(false)
  const [notice, setNotice] = useState<Notice | null>(null)
  // Steps start open where there is room for them beside the views.
  const [stepsOpen, setStepsOpen] = useState(() => window.matchMedia('(min-width: 1024px)').matches)
  const state = { connections, tested, runTest: test }

  /** "1/2 levers" for one board. */
  function progress({ id, clamp }: Board & { id: B }) {
    const wires = conductors.filter((conductor) => conductor.board === id)
    const secured = wires.filter((wire) => connections[wire.id]?.clamped).length
    return `${secured}/${wires.length}${boards.length > 1 ? '' : ` ${clampCopy[clamp].count}`}`
  }

  function notify(message: string, tone: Notice['tone']) {
    setNotice((previous) => ({ message, tone, id: (previous?.id ?? 0) + 1 }))
  }

  function reset() {
    setSelected(null)
    setConnections({})
    setTested(false)
    setNotice(null)
    onReset?.()
  }

  function selectWire(wire: W) {
    setSelected(selected === wire ? null : wire)
  }

  function connectWire(wire: W, terminal: T, entry: Entry) {
    const current = connections[wire]
    if (current?.terminal === terminal && current.entry === entry) {
      setSelected(null)
      return
    }
    if (current?.clamped) {
      const { clamp } = lesson.boards[lesson.terminals[current.terminal].board]
      notify(clampCopy[clamp].move, 'warning')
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

  function disconnectWire(wire: W) {
    setConnections({ ...connections, [wire]: undefined })
    setTested(false)
  }

  function toggleClamp(terminal: T) {
    const wire = conductors.find(({ id }) => connections[id]?.terminal === terminal)
    const current = wire && connections[wire.id]
    if (!wire || !current) return
    setConnections({ ...connections, [wire.id]: { ...current, clamped: !current.clamped } })
    setTested(false)
  }

  function test() {
    const result = getConnectionResult(lesson, connections)
    setTested(result.passed)
    notify(result.message, result.passed ? 'success' : 'warning')
  }

  function showBoard(next: string) {
    const match = boards.find(({ id }) => id === next)
    if (!match) return
    setBoard(match.id)
    setSelected(null)
  }

  return (
    <main className="mx-auto flex h-dvh max-w-[1480px] flex-col px-5 pt-5 pb-4 lg:px-9">
      <header className="flex flex-wrap items-center gap-x-2 gap-y-3">
        <div className="mr-auto">{heading}</div>
        <Button variant="ghost" onClick={reset}><RotateCcw className="size-4" aria-hidden="true" /> Reset</Button>
      </header>

      {/* On desktop the open steps card gets its own strip, so it never covers a terminal or wire. */}
      <div className={`relative mt-3 grid min-h-0 flex-1 grid-rows-[2fr_3fr] lg:grid-cols-[2fr_3fr] lg:grid-rows-1 ${stepsOpen ? 'lg:pr-84' : ''}`}>
        <section aria-labelledby="front-view" className="relative min-h-0 min-w-0">
          {front(state)}
          <div className="pointer-events-none absolute top-0 left-0 flex items-center gap-2 text-xs text-muted">
            <h2 id="front-view" className="font-medium text-foreground">Front</h2>
            {frontStatus(state)}
          </div>
        </section>

        <section aria-labelledby="rear-view" className="relative min-h-0 min-w-0">
          <WiringView
            key={board}
            lesson={lesson}
            board={board}
            hardware={rear(board, state)}
            selected={selected}
            connections={connections}
            onSelect={selectWire}
            onConnect={connectWire}
            onDisconnect={disconnectWire}
            onToggleClamp={toggleClamp}
          />
          <div className="pointer-events-none absolute top-0 left-0 flex items-center gap-2 text-xs text-muted">
            <h2 id="rear-view" className="font-medium text-foreground">Back</h2>
            {boards.length > 1 ? (
              <Tabs value={board} onValueChange={showBoard} className="pointer-events-auto">
                <TabsList aria-label="Device">
                  {boards.map((item) => (
                    <TabsTrigger key={item.id} value={item.id}>
                      {item.label} <span className="font-mono">{progress(item)}</span>
                    </TabsTrigger>
                  ))}
                </TabsList>
              </Tabs>
            ) : (
              <span className="font-mono">{progress(boards[0])}</span>
            )}
          </div>
        </section>

        {/* Phones: over the back view, below its tabs. Desktop: top right, in the reserved strip. */}
        <div className="absolute top-[calc(40%+2.25rem)] right-0 z-10 flex max-w-full justify-end lg:top-0">
          <StepsCard lesson={lesson} open={stepsOpen} onOpenChange={setStepsOpen} />
        </div>

        <p role="status" className="pointer-events-none absolute inset-x-0 bottom-0 text-center text-sm">
          {notice && <span key={notice.id} className={`animate-notice ${noticeColor[notice.tone]}`}>{notice.message}</span>}
        </p>
      </div>
    </main>
  )
}

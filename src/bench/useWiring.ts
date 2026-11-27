import { useState } from 'react'
import { clampCopy, clampOf, type Conductor, type Connections, type Entry, type WiringLesson } from './wiring'

/**
 * Wire selection and the rules for moving wires in a WiringView: one wire per entry,
 * nothing moves in or out of a closed clamp, and a clamp closes on every wire in its terminal.
 * The caller owns `connections`; every change goes through `onChange`, problems through `notify`.
 */
export function useWiring<W extends string, T extends string, B extends string>(
  lesson: WiringLesson<W, T, B>,
  connections: Connections<W, T>,
  onChange: (next: Connections<W, T>) => void,
  notify: (message: string) => void,
) {
  const [selected, setSelected] = useState<W | null>(null)
  const conductors = Object.values<Conductor<T, B> & { id: W }>(lesson.conductors)
  const wiresAt = (terminal: T) => conductors.flatMap(({ id }) => connections[id]?.terminal === terminal ? [id] : [])

  function select(wire: W) {
    setSelected(selected === wire ? null : wire)
  }

  function connect(wire: W, terminal: T, entry: Entry) {
    const current = connections[wire]
    if (current?.terminal === terminal && current.entry === entry) {
      setSelected(null)
      return
    }
    if (current?.clamped) {
      notify(clampCopy[clampOf(lesson, current.terminal)].move)
      return
    }
    const others = wiresAt(terminal).filter((id) => id !== wire)
    if (others.some((id) => connections[id]?.entry === entry)) {
      notify('This entry already holds a wire.')
      return
    }
    if (others.some((id) => connections[id]?.clamped)) {
      notify(clampCopy[clampOf(lesson, terminal)].add)
      return
    }
    onChange({ ...connections, [wire]: { terminal, entry, clamped: false } })
    setSelected(null)
  }

  function disconnect(wire: W) {
    onChange({ ...connections, [wire]: undefined })
  }

  function toggleClamp(terminal: T) {
    const wires = wiresAt(terminal)
    if (wires.length === 0) return
    const clamped = !connections[wires[0]]?.clamped
    const next = { ...connections }
    for (const id of wires) {
      const connection = next[id]
      if (connection) next[id] = { ...connection, clamped }
    }
    onChange(next)
  }

  return { selected, setSelected, select, connect, disconnect, toggleClamp }
}

import type { Vector3 } from 'three'

/** Which of a terminal's two wire entries a conductor sits in. */
export type Entry = 0 | 1

export type ClampKind = keyof typeof clampCopy

export const clampCopy = {
  screw: { count: 'clamps', move: 'Open the screw clamp to move this wire.', close: 'Close each screw clamp before running the test.' },
  lever: { count: 'levers', move: 'Open the terminal lever to move this wire.', close: 'Close each terminal lever before running the test.' },
}

/** One device's terminals, wired in its own back view. */
export type Board = {
  label: string
  clamp: ClampKind
  /** Euler rotation that turns a flat ring so it faces out of an entry. */
  entryRotation: readonly [number, number, number]
  /** Text color of the terminal markings: light on dark housings, dark on white plastic. */
  markings: 'light' | 'dark'
}

export type Conductor<T extends string, B extends string> = {
  name: string
  color: string
  /** Second color drawn as a stripe along the insulation (green-yellow earth). */
  stripe?: string
  /** Resting tip position on the wire plane before the wire is connected. */
  looseX: number
  looseY: number
  board: B
  /** Terminals this conductor may land on. */
  terminals: readonly T[]
}

export type TerminalSpec<B extends string> = {
  label: string
  board: B
  /** Entry centers in rear-view world space. */
  entries: readonly [Vector3, Vector3]
  /** Where the terminal marking floats. */
  labelAt: Vector3
  /** Where the clamp control sits. */
  clampAt: Vector3
}

/** Record whose values repeat their key as `id`, so `Object.values` keeps the key type. */
export type Keyed<K extends string, V> = { [P in K]: V & { id: P } }

/**
 * Everything the shared wiring views and test need to know about one lesson.
 * `W` is the conductor id union, `T` the terminal id union and `B` the board id union.
 * Boards are listed in tab order; a lesson with one board shows no tabs.
 */
export type WiringLesson<W extends string, T extends string, B extends string> = {
  boards: Keyed<B, Board>
  conductors: Keyed<W, Conductor<T, B>>
  terminals: Keyed<T, TerminalSpec<B>>
  /** Last instruction in the steps card, after every wire is in and clamped. */
  finish: string
  success: string
}

export type TerminalEntry<T extends string> = { terminal: T; entry: Entry }
export type Connection<T extends string> = TerminalEntry<T> & { clamped: boolean }
export type Connections<W extends string, T extends string> = Partial<Record<W, Connection<T>>>

/** Checks every board in order and reports the first problem, prefixed with its board when there are several. */
export function getConnectionResult<W extends string, T extends string, B extends string>(
  lesson: WiringLesson<W, T, B>,
  connections: Connections<W, T>,
) {
  const boards = Object.values<Board & { id: B }>(lesson.boards)
  const conductors = Object.values<Conductor<T, B> & { id: W }>(lesson.conductors)

  for (const board of boards) {
    const prefix = boards.length > 1 ? `${board.label}: ` : ''
    const wires = conductors.filter((conductor) => conductor.board === board.id)

    const mismatch = wires.find(({ id, terminals }) => {
      const connection = connections[id]
      return connection !== undefined && !terminals.includes(connection.terminal)
    })
    if (mismatch) return { passed: false, message: `${prefix}${mismatch.name} is connected to the wrong terminal in this exercise.` }

    const missing = wires.filter(({ id }) => connections[id] === undefined)
    if (missing.length > 0) return { passed: false, message: `${prefix}Connect the remaining ${missing.length === 1 ? 'wire' : 'wires'} before running the test.` }

    if (wires.some(({ id }) => !connections[id]?.clamped)) return { passed: false, message: `${prefix}${clampCopy[board.clamp].close}` }
  }

  return { passed: true, message: lesson.success }
}

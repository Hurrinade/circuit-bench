import type { Vector3 } from 'three'

/** Which of a terminal's two wire entries a conductor sits in. */
export type Entry = 0 | 1

export type Conductor<W extends string, T extends string> = {
  id: W
  name: string
  color: string
  /** Second color drawn as a stripe along the insulation (green-yellow earth). */
  stripe?: string
  /** Resting tip position on the wire plane before the wire is connected. */
  looseX: number
  looseY: number
  /** Terminals this conductor may land on. */
  terminals: readonly T[]
}

export type TerminalSpec = {
  label: string
  /** Entry centers in rear-view world space. */
  entries: readonly [Vector3, Vector3]
  /** Where the terminal marking floats. */
  labelAt: Vector3
  /** Where the clamp control sits. */
  clampAt: Vector3
}

/**
 * Everything the shared wiring view and test need to know about one device.
 * `W` is the conductor id union and `T` the terminal id union, both inferred from the lesson object.
 */
export type WiringLesson<W extends string, T extends string> = {
  conductors: readonly Conductor<W, T>[]
  terminals: Record<T, TerminalSpec>
  /** Euler rotation that turns a flat ring so it faces out of an entry. */
  entryRotation: readonly [number, number, number]
  clamp: ClampKind
  success: string
}

export type ClampKind = keyof typeof clampCopy

export const clampCopy = {
  screw: { count: 'clamps', move: 'Open the screw clamp to move this wire.', close: 'Close each screw clamp before running the test.' },
  lever: { count: 'levers', move: 'Open the terminal lever to move this wire.', close: 'Close each terminal lever before running the test.' },
}

export type TerminalEntry<T extends string> = { terminal: T; entry: Entry }
export type Connections<W extends string, T extends string> = Partial<Record<W, TerminalEntry<T> & { clamped: boolean }>>

export function getConnectionResult<W extends string, T extends string>(
  lesson: WiringLesson<W, T>,
  connections: Connections<W, T>,
) {
  const { conductors } = lesson
  const mismatch = conductors.find(({ id, terminals }) => {
    const connection = connections[id]
    return connection !== undefined && !terminals.includes(connection.terminal)
  })
  if (mismatch) return { passed: false, message: `${mismatch.name} is connected to the wrong terminal in this exercise.` }

  const missing = conductors.filter(({ id }) => connections[id] === undefined)
  if (missing.length > 0) return { passed: false, message: `Connect the remaining ${missing.length === 1 ? 'wire' : 'wires'} before running the test.` }

  if (conductors.some(({ id }) => !connections[id]?.clamped)) {
    return { passed: false, message: clampCopy[lesson.clamp].close }
  }

  return { passed: true, message: lesson.success }
}

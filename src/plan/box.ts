import { Vector3 } from 'three'
import { jacketOffset, type Board, type Conductor, type TerminalSpec, type WiringLesson } from '../bench/wiring'
import { outletLesson } from '../outlet/lesson'
import { switchLesson } from '../switch/lesson'
import { cablesOf, otherEnd, type Boxes, type Device, type Layout } from './model'

// Turns a device on the plan into a wiring lesson for its box: the device's own terminals,
// lever connectors where joins are needed, and three conductors for every cable drawn to it.

export type BoxLesson = WiringLesson<string, string, 'box'>
export type BoxKind = Exclude<Device['kind'], 'supply'>

export const cores = [
  { core: 'L', name: 'Line', color: '#78452b' },
  { core: 'N', name: 'Neutral', color: '#1769b7' },
  { core: 'PE', name: 'Protective earth', color: '#457b44', stripe: '#c7c049' },
] as const
export type Core = (typeof cores)[number]['core']

/** Where each core's loose tip rests, relative to its jacket: line left, neutral right, earth lowest. */
const looseTips = { L: [-0.45, -1.55], N: [0.45, -1.6], PE: [0, -1.95] } satisfies Record<Core, [number, number]>

// Three-way lever connectors (Wago 221-413 style) stacked right of the plate. Entries face the viewer.
export const connectorX = 2.75
export const connectorRows = { A: 1.55, B: 0.55, C: -0.45 }
export const connectorEntries = [-0.3, 0, 0.3]

export function connector(id: keyof typeof connectorRows, x = connectorX, y = connectorRows[id]): TerminalSpec<'box'> & { id: string } {
  return {
    id,
    label: id,
    board: 'box',
    clamp: 'lever',
    entryRotation: [0, 0, 0],
    entries: connectorEntries.map((dx) => new Vector3(x + dx, y - 0.04, 0.72)),
    labelAt: new Vector3(x - 0.78, y, 0.75),
    clampAt: new Vector3(x, y + 0.37, 0.8),
  }
}

const { terminals: switchTerminals } = switchLesson
export const junctionPositions = { A: -1.85, B: 0, C: 1.85 }
export const junctionTerminals = (Object.keys(junctionPositions) as (keyof typeof junctionPositions)[])
  .map(id => connector(id, junctionPositions[id], 0.55))
export const hardware = {
  junction: {
    board: { label: 'Junction box', clamp: 'lever', entryRotation: [0, 0, 0], markings: 'light' },
    terminals: junctionTerminals,
  },
  switch: {
    board: switchLesson.boards.switch,
    terminals: [switchTerminals.N, switchTerminals[1], switchTerminals.L, switchTerminals[2], connector('A'), connector('B'), connector('C')],
  },
  outlet: {
    board: outletLesson.boards.outlet,
    terminals: [...Object.values(outletLesson.terminals), connector('A'), connector('B'), connector('C')],
  },
  lamp: {
    board: switchLesson.boards.lamp,
    terminals: [switchTerminals['lamp-L'], switchTerminals['lamp-N'], switchTerminals['lamp-PE']],
  },
} satisfies Record<BoxKind, { board: Board; terminals: TerminalSpec<string>[] }>

export const wireId = (cableId: string, core: Core) => `${cableId}:${core}`

/** The wiring lesson for one box; the jackets are named after the device at each cable's other end. */
export function boxLesson(device: Device & { kind: BoxKind }, layout: Layout): BoxLesson {
  const cables = cablesOf(layout, device.id)
  const { board, terminals } = hardware[device.kind]
  const conductors = cables.flatMap((cable, jacket) => cores.map(({ core, ...look }): Conductor<string, 'box'> & { id: string } => {
    const [dx, y] = looseTips[core]
    return { id: wireId(cable.id, core), ...look, looseX: jacketOffset(jacket, cables.length) - 0.1 + dx, looseY: y, board: 'box', terminals: [], jacket }
  }))

  return {
    boards: {
      box: {
        ...board,
        id: 'box',
        label: device.label,
        jackets: cables.map((cable) => {
          const other = otherEnd(layout, cable, device.id)
          return other?.kind === 'supply' ? 'Board' : `To ${other?.label ?? '?'}`
        }),
      },
    },
    conductors: Object.fromEntries(conductors.map((conductor) => [conductor.id, conductor])),
    terminals: Object.fromEntries(terminals.map((terminal) => [terminal.id, { ...terminal, board: 'box' as const }])),
    finish: 'Turn the power on in the plan to test',
    success: '',
  }
}

/** How many of a box's wires are seated and clamped. A box with no cables has nothing to do. */
export function boxProgress(device: Device, layout: Layout, boxes: Boxes) {
  if (device.kind === 'supply') return { done: 0, total: 0 }
  const connections = boxes[device.id] ?? {}
  const wires = cablesOf(layout, device.id).flatMap((cable) => cores.map(({ core }) => wireId(cable.id, core)))
  return { done: wires.filter((id) => connections[id]?.clamped).length, total: wires.length }
}

/** Devices with a box to wire; the board has its own view. */
export function hasBox(device: Device): device is Device & { kind: BoxKind } {
  return device.kind !== 'supply'
}

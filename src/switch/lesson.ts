import { Vector3 } from 'three'
import type { TerminalSpec, WiringLesson } from '../bench/wiring'

// Legrand Mosaic Easy-Led 077011L (white two-way switch, 2 modules). Sources: data sheet
// https://assets.legrand.com/pim/NP-FT-GT/F02937EN-01.pdf (automatic lever terminals, 2 x 2.5 mm²)
// and STEP model https://assets.legrand.com/pim/AUTRE/3D_LG-077011L.stp. The CAD has no terminal
// markings; they follow Legrand's one-way lighting diagram for this switch, seen from the back:
// N and 1 on top, L and 2 below. N only feeds the optional indicator light, and that diagram
// puts the lamp wire on 2.

export type Terminal = 'L' | '1' | '2' | 'N'
/** The terminal the rocker currently connects to L. */
export type Traveler = '1' | '2'

// Entry holes from the STEP model, in rear-view world space: rows 10.33 mm above and below
// center, holes 2.06 and 6.53 mm out from the middle, mouths at the back face.
const rows = { top: 1.208, bottom: 0.052 }
const depth = 0.7
const inner = 0.115
const outer = 0.365

/** Lever terminal with two side-by-side entries; marking toward the middle, lever on the outer edge. */
function leverTerminal(label: string, side: -1 | 1, edge: keyof typeof rows): TerminalSpec {
  const row = rows[edge]
  const up = edge === 'top' ? 1 : -1
  return {
    label,
    entries: [new Vector3(side * outer, row, depth), new Vector3(side * inner, row, depth)],
    labelAt: new Vector3(side * 0.24, row - up * 0.34, 0.75),
    clampAt: new Vector3(side * 0.263, row + up * 0.37, 0.8),
  }
}

export const switchLesson: WiringLesson<'L' | 'lamp', Terminal> = {
  conductors: [
    { id: 'L', name: 'Line', color: '#78452b', looseX: -1.78, looseY: -1.51, terminals: ['L'] },
    // Either traveler works for one-way lighting; the rocker just switches on from the other side.
    { id: 'lamp', name: 'Lamp wire', color: '#2c2f33', looseX: 1.59, looseY: -1.59, terminals: ['1', '2'] },
  ],
  terminals: {
    N: leverTerminal('N', -1, 'top'),
    1: leverTerminal('1', 1, 'top'),
    L: leverTerminal('L', -1, 'bottom'),
    2: leverTerminal('2', 1, 'bottom'),
  },
  // The entries face straight out of the back.
  entryRotation: [0, 0, 0],
  clamp: 'lever',
  success: 'Connections match. Flip the switch to light the lamp.',
}

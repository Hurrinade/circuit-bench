import { Vector3 } from 'three'
import type { TerminalSpec, WiringLesson } from '../bench/wiring'

// Legrand Mosaic Easy-Led 077011L (white two-way switch, 2 modules). Sources: data sheet
// https://assets.legrand.com/pim/NP-FT-GT/F02937EN-01.pdf (automatic lever terminals, 2 x 2.5 mm²)
// and STEP model https://assets.legrand.com/pim/AUTRE/3D_LG-077011L.stp. The CAD has no terminal
// markings; they follow Legrand's one-way lighting diagram for this switch, seen from the back:
// N and 1 on top, L and 2 below. N only feeds the optional indicator light, and that diagram
// puts the lamp wire on 2.
//
// The lamp end is a generic ceiling canopy with a 3-pole screw terminal block, not a
// manufacturer model.

export type Terminal = 'L' | '1' | '2' | 'N' | 'lamp-L' | 'lamp-N' | 'lamp-PE'
export type Wire = 'line' | 'switched' | 'lamp-switched' | 'lamp-neutral' | 'lamp-earth'
export type Device = 'switch' | 'lamp'
/** The terminal the rocker currently connects to L. */
export type Traveler = '1' | '2'

// Entry holes from the STEP model, in rear-view world space: rows 10.33 mm above and below
// center, holes 2.06 and 6.53 mm out from the middle, mouths at the back face.
const rows = { top: 1.208, bottom: 0.052 }

/** Lever terminal with two side-by-side entries; marking toward the middle, lever on the outer edge. */
function leverTerminal<K extends Terminal>(id: K, side: -1 | 1, edge: keyof typeof rows): TerminalSpec<Device> & { id: K } {
  const row = rows[edge]
  const up = edge === 'top' ? 1 : -1
  return {
    id,
    label: id,
    board: 'switch',
    entries: [new Vector3(side * 0.365, row, 0.7), new Vector3(side * 0.115, row, 0.7)],
    labelAt: new Vector3(side * 0.24, row - up * 0.34, 0.75),
    clampAt: new Vector3(side * 0.263, row + up * 0.37, 0.8),
  }
}

// Pole centers along the lamp's terminal block (see LampBlock); entries on its underside.
export const lampPoles = { 'lamp-L': -0.62, 'lamp-N': 0, 'lamp-PE': 0.62 }

/** Screw pole of the lamp block: two entries from below, screw and marking on the face. */
function lampTerminal<K extends keyof typeof lampPoles>(id: K, label: string): TerminalSpec<Device> & { id: K } {
  const x = lampPoles[id]
  return {
    id,
    label,
    board: 'lamp',
    entries: [new Vector3(x - 0.13, -0.24, 0.42), new Vector3(x + 0.13, -0.24, 0.42)],
    labelAt: new Vector3(x, -0.04, 0.6),
    clampAt: new Vector3(x, 0.2, 0.62),
  }
}

const black = '#2c2f33'

export const switchLesson: WiringLesson<Wire, Terminal, Device> = {
  boards: {
    // The switch entries face straight out of the back; the lamp's face down toward the cable.
    switch: { id: 'switch', label: 'Switch', clamp: 'lever', entryRotation: [0, 0, 0], markings: 'light' },
    lamp: { id: 'lamp', label: 'Lamp', clamp: 'screw', entryRotation: [Math.PI * 0.39, 0, 0], markings: 'dark' },
  },
  conductors: {
    line: { id: 'line', name: 'Line', color: '#78452b', looseX: -1.78, looseY: -1.51, board: 'switch', terminals: ['L'] },
    // Either traveler works for one-way lighting; the rocker just switches on from the other side.
    switched: { id: 'switched', name: 'Switched line', color: black, looseX: 1.59, looseY: -1.59, board: 'switch', terminals: ['1', '2'] },
    'lamp-switched': { id: 'lamp-switched', name: 'Switched line', color: black, looseX: -1.78, looseY: -1.51, board: 'lamp', terminals: ['lamp-L'] },
    'lamp-neutral': { id: 'lamp-neutral', name: 'Neutral', color: '#1769b7', looseX: 1.59, looseY: -1.59, board: 'lamp', terminals: ['lamp-N'] },
    'lamp-earth': { id: 'lamp-earth', name: 'Protective earth', color: '#457b44', stripe: '#c7c049', looseX: -0.22, looseY: -1.94, board: 'lamp', terminals: ['lamp-PE'] },
  },
  terminals: {
    N: leverTerminal('N', -1, 'top'),
    1: leverTerminal('1', 1, 'top'),
    L: leverTerminal('L', -1, 'bottom'),
    2: leverTerminal('2', 1, 'bottom'),
    'lamp-L': lampTerminal('lamp-L', 'L'),
    'lamp-N': lampTerminal('lamp-N', 'N'),
    'lamp-PE': lampTerminal('lamp-PE', '⏚'),
  },
  finish: 'Press the switch to test and light the lamp',
  success: 'Connections match. The switch now controls the lamp.',
}

import { Vector3 } from 'three'
import type { TerminalSpec, WiringLesson } from '../bench/wiring'

// Legrand Mosaic 077213 (white). Sources: terminal drawing
// https://assets.legrand.com/general/legrand-exp/np-ft-gt/f00754en-05.pdf and STEP model
// https://assets.legrand.com/pim/AUTRE/3D_LG-077213.stp

type Terminal = 'L' | 'PE' | 'N'

/** Screw terminal whose entries sit side by side; marking below, screw above. */
function screwTerminal(label: string, first: Vector3, second: Vector3): TerminalSpec {
  const center = first.clone().lerp(second, 0.5)
  return {
    label,
    entries: [first, second],
    labelAt: new Vector3(center.x, center.y - 0.32, center.z + 0.23),
    clampAt: new Vector3(center.x, center.y + 0.34, 1.11),
  }
}

export const outletLesson: WiringLesson<Terminal, Terminal> = {
  conductors: [
    { id: 'L', name: 'Line', color: '#78452b', looseX: -1.78, looseY: -1.51, terminals: ['L'] },
    { id: 'PE', name: 'Protective earth', color: '#457b44', stripe: '#c7c049', looseX: -0.22, looseY: -1.94, terminals: ['PE'] },
    { id: 'N', name: 'Neutral', color: '#1769b7', looseX: 1.59, looseY: -1.59, terminals: ['N'] },
  ],
  // Entry centers referenced to the mounted STEP geometry, looking at the back.
  terminals: {
    L: screwTerminal('L', new Vector3(-0.73, -0.16, 0.62), new Vector3(-0.47, -0.19, 0.62)),
    PE: screwTerminal('⏚', new Vector3(-0.123, -0.19, 0.54), new Vector3(0.123, -0.19, 0.54)),
    N: screwTerminal('N', new Vector3(0.47, -0.19, 0.62), new Vector3(0.73, -0.16, 0.62)),
  },
  // The entries face down and back, toward the cable.
  entryRotation: [Math.PI * 0.39, 0, 0],
  clamp: 'screw',
  success: 'Connections match. The virtual tester is on.',
}

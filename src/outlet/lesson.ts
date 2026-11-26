// Legrand Mosaic 077213 (white). Sources: terminal drawing
// https://assets.legrand.com/general/legrand-exp/np-ft-gt/f00754en-05.pdf and STEP model
// https://assets.legrand.com/pim/AUTRE/3D_LG-077213.stp

export const conductors = [
  { id: 'L', name: 'Line', color: '#78452b', marker: 'bg-wire-line', looseX: -1.78, looseY: -1.51 },
  { id: 'PE', name: 'Protective earth', color: '#457b44', marker: 'bg-wire-earth', looseX: -0.22, looseY: -1.94 },
  { id: 'N', name: 'Neutral', color: '#1769b7', marker: 'bg-wire-neutral', looseX: 1.59, looseY: -1.59 },
] as const

export type Conductor = (typeof conductors)[number]
export type Terminal = Conductor['id']
export type Entry = 0 | 1
export type TerminalEntry = { terminal: Terminal; entry: Entry }
export type Connections = Partial<Record<Terminal, TerminalEntry & { clamped: boolean }>>

export function getConnectionResult(connections: Connections) {
  const mismatch = conductors.find(({ id }) => connections[id] !== undefined && connections[id].terminal !== id)
  if (mismatch) return { passed: false, message: `${mismatch.name} is connected to the wrong terminal in this exercise.` }

  const missing = conductors.filter(({ id }) => connections[id] === undefined)
  if (missing.length > 0) return { passed: false, message: `Connect the remaining ${missing.length === 1 ? 'wire' : 'wires'} before running the test.` }

  if (conductors.some(({ id }) => !connections[id]?.clamped)) {
    return { passed: false, message: 'Close each screw clamp before running the test.' }
  }

  return { passed: true, message: 'Connections match. The virtual tester is on.' }
}

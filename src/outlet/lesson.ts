export const outlets = {
  '077213': {
    name: 'Mosaic · White',
    finish: '#e4e0d7',
    reference: 'https://www.legrand.fr/pro/catalogue/prise-de-courant-2pt-a-puits-germanique-speciale-4mm2-et-repiquage-mosaic-2-modules-avec-bornes-a-vis-blanc',
  },
  '079213': {
    name: 'Mosaic · Aluminium',
    finish: '#989da4',
    reference: 'https://www.legrand.com/ecatalogue/en/catalog/products/mosaic-multi-support-single-socket-german-std-2pe-2-mod-alu-079213',
  },
} as const

export const terminalSheet = 'https://assets.legrand.com/pim/NP-FT-GT/F00754EN-10.pdf'
export const terminalDrawing = 'https://assets.legrand.com/general/legrand-exp/np-ft-gt/f00754en-05.pdf'
export const manufacturerCad = 'https://assets.legrand.com/pim/AUTRE/3D_LG-077213.stp'

export const conductors = [
  { id: 'L', name: 'Line', color: '#78452b', marker: 'bg-wire-line', looseX: -1.78, looseY: -1.51 },
  { id: 'PE', name: 'Protective earth', color: '#457b44', marker: 'bg-wire-earth', looseX: -0.22, looseY: -1.94 },
  { id: 'N', name: 'Neutral', color: '#1769b7', marker: 'bg-wire-neutral', looseX: 1.59, looseY: -1.59 },
] as const

export type Conductor = (typeof conductors)[number]
export type Terminal = Conductor['id']
export type Outlet = keyof typeof outlets
export type Entry = 0 | 1
export type TerminalEntry = { terminal: Terminal; entry: Entry }
export type Connections = Partial<Record<Terminal, TerminalEntry & { clamped: boolean }>>

export function isOutlet(value: string): value is Outlet {
  return Object.hasOwn(outlets, value)
}

export function getConnectionResult(connections: Connections) {
  const mismatch = conductors.find(({ id }) => connections[id] !== undefined && connections[id].terminal !== id)
  if (mismatch) return { passed: false, message: `${mismatch.name} is connected to the wrong terminal in this exercise.` }

  const missing = conductors.filter(({ id }) => connections[id] === undefined)
  if (missing.length > 0) return { passed: false, message: `Connect the remaining ${missing.length === 1 ? 'wire' : 'wires'} before running the test.` }

  if (conductors.some(({ id }) => !connections[id]?.clamped)) {
    return { passed: false, message: 'Close each screw clamp before running the test.' }
  }

  return { passed: true, message: 'Connections match this outlet. The virtual tester is on.' }
}

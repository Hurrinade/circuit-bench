import { barHoles, coreId, gridCable, poleCount, railUnits, type Board, type BoardCable, type Core, type Terminal } from './model'

// Where things sit in the 2D board view, in SVG units: one rail of 18 mm modules,
// the N and PE bars below it, the grid cable entering top left and circuit cables at the bottom.

export type Point = { x: number; y: number }
/** A point a wire passes, with the way it leaves: -1 up, 1 down, 0 toward the other end. */
export type Port = Point & { dir: -1 | 0 | 1 }

export const unit = 36
export const moduleHeight = 130
export const rail = { x: 44, y: 120 }
export const size = { w: rail.x * 2 + railUnits * unit, h: 500 }

const holePitch = 22
export const barY = { N: 302, PE: 344 }
export const barWidth = barHoles * holePitch + 10
export const barX = size.w - rail.x - barWidth

const gridMouth = { x: 34, y: 66 }
const circuitMouthY = 440

/** Left edge of every module on the rail, by id. */
export function moduleXs(board: Board) {
  let x = rail.x
  return new Map(board.modules.map((module) => {
    const left = x
    x += poleCount(module.type) * unit
    return [module.id, left]
  }))
}

export function terminalPort(xs: ReadonlyMap<string, number>, { part }: Terminal): Port {
  if (part.kind === 'bar') return { x: barX + 16 + part.hole * holePitch, y: barY[part.bar], dir: 0 }
  const x = (xs.get(part.module.id) ?? 0) + unit * (part.pole + 0.5)
  return part.side === 'top' ? { x, y: rail.y + 16, dir: -1 } : { x, y: rail.y + moduleHeight - 16, dir: 1 }
}

/** Two wires share a module terminal side by side. */
export function entryPoint(port: Point, terminal: Terminal, entry: number): Point {
  return terminal.entries > 1 ? { x: port.x + (entry - (terminal.entries - 1) / 2) * 7, y: port.y } : port
}

/** One conductor of a cable: fixed where it leaves the jacket, loose at `loose` until seated. */
export type Strand = { id: string; core: Core; anchor: Port; loose: Point }
export type Jacket = { id: string; label: string; x: number; y: number; top: boolean }

/** The grid feed and every circuit cable, as jackets with their conductors. */
export function cableLayout(board: Board, cables: readonly BoardCable[]) {
  const jackets: Jacket[] = [{ id: 'grid', label: 'Grid', ...gridMouth, top: true }]
  const strands: Strand[] = []
  const fan = (cable: BoardCable, mouth: Point, dir: -1 | 1) => cable.cores.forEach((core, index) => {
    const offset = index - (cable.cores.length - 1) / 2
    strands.push({
      id: coreId(cable.id, core),
      core,
      anchor: { x: mouth.x + offset * 5, y: mouth.y, dir },
      loose: { x: mouth.x + offset * 13, y: mouth.y + dir * 34 },
    })
  })
  fan(gridCable(board.phases), gridMouth, 1)
  const pitch = Math.min(100, (size.w - 2 * rail.x) / Math.max(1, cables.length))
  cables.forEach((cable, index) => {
    const mouth = { x: rail.x + pitch * (index + 0.5), y: circuitMouthY }
    jackets.push({ id: cable.id, label: cable.label, ...mouth, top: false })
    fan(cable, mouth, -1)
  })
  return { jackets, strands }
}

/** A wire hanging from `a` to `b`, leaving each along its direction. */
export function wirePath(a: Port, b: Port) {
  const k = Math.min(110, Math.max(26, Math.abs(b.y - a.y) * 0.55))
  const dirA = a.dir || Math.sign(b.y - a.y) || 1
  const dirB = b.dir || Math.sign(a.y - b.y) || 1
  return `M${a.x} ${a.y}C${a.x} ${a.y + dirA * k} ${b.x} ${b.y + dirB * k} ${b.x} ${b.y}`
}

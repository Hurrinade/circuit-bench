import { joinWalls, translated } from './joins'
import { angle, distance, lengthRange, offset, samePoint, thicknesses, type Point, type Wall } from './model'
import { limits, openingError, withOpening, type Opening } from './openings'

// Turns an Apple RoomPlan scan (the JSON from ios/) into walls. RoomPlan measures the inside
// surfaces only. Our walls are stored by centre line, so each one moves out by half its thickness
// and the room keeps its scanned inside size.

/** RoomPlan's y points up and its x and z match the plan's x and y, as in our 3D view. */
type Surface = { id: string; a: Point; b: Point; centre: Point; width: number; height: number; bottom: number }
export type Scan = { walls: Surface[]; doors: Surface[]; windows: Surface[]; passages: number; floor: Point[] }

/** Scanned corners closer than this are the same corner. */
const cornerGap = 0.05

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object') throw new Error('Not a RoomPlan scan.')
  return Object.fromEntries(Object.entries(value))
}

function numbers(value: unknown, count: number) {
  // Swift writes a transform as 16 numbers or as four columns, depending on its version.
  const flat: unknown[] = Array.isArray(value) ? value.flat() : []
  if (flat.length !== count || !flat.every((n): n is number => typeof n === 'number' && Number.isFinite(n))) throw new Error('Not a RoomPlan scan.')
  return flat
}

function list(value: unknown) {
  return Array.isArray(value) ? value.map(record) : []
}

function surface(item: Record<string, unknown>): Surface {
  const [width = 0, height = 0] = numbers(item.dimensions, 3)
  const t = numbers(item.transform, 16)
  const [ux = 0, , uy = 0] = t
  const [x = 0, up = 0, y = 0] = t.slice(12)
  if (typeof item.identifier !== 'string' || !item.identifier || width < lengthRange.min || width > lengthRange.max ||
    height < lengthRange.min || height > lengthRange.max || Math.abs(Math.hypot(ux, uy) - 1) > 0.01) {
    throw new Error('Invalid RoomPlan surface.')
  }
  const half = width / 2
  return {
    id: item.identifier, width, height, bottom: up - height / 2, centre: { x, y },
    a: { x: x - ux * half, y: y - uy * half }, b: { x: x + ux * half, y: y + uy * half },
  }
}

/** Reads the phone's file and turns the room square to the grid. Throws when it is not a RoomPlan scan. */
export function parseScan(json: unknown): Scan {
  const room = record(json)
  const walls = list(room.walls).map(surface)
  if (!walls.length) throw new Error('This scan has no walls.')
  if (new Set(walls.map(w => w.id)).size !== walls.length) throw new Error('Duplicate wall in scan.')
  const [ground] = list(room.floors)
  const t = ground && numbers(ground.transform, 16)
  // Floor corners are relative to the floor's own transform.
  const floor = t ? (Array.isArray(ground.polygonCorners) ? ground.polygonCorners : []).map((corner: unknown) => {
    const [x = 0, y = 0, z = 0] = numbers(corner, 3)
    const at = (row: number) => (t[row] ?? 0) * x + (t[row + 4] ?? 0) * y + (t[row + 8] ?? 0) * z + (t[row + 12] ?? 0)
    return { x: at(0), y: at(2) }
  }) : []

  const longest = walls.reduce((best, wall) => wall.width > best.width ? wall : best)
  const heading = angle(longest.a, longest.b)
  const turn = Math.round(heading / (Math.PI / 2)) * (Math.PI / 2) - heading
  const spin = (p: Point) => offset({ x: 0, y: 0 }, Math.hypot(p.x, p.y), Math.atan2(p.y, p.x) + turn)
  const turned = (s: Surface) => ({ ...s, a: spin(s.a), b: spin(s.b), centre: spin(s.centre) })
  return {
    walls: walls.map(turned), floor: floor.map(spin), passages: list(room.openings).length,
    doors: list(room.doors).map(surface).map(turned), windows: list(room.windows).map(surface).map(turned),
  }
}

function inside(point: Point, polygon: readonly Point[]) {
  let hit = false
  polygon.forEach((p, i) => {
    const q = polygon.at(i - 1) ?? p
    if (p.y > point.y !== q.y > point.y && point.x < (q.x - p.x) * (point.y - p.y) / (q.y - p.y) + p.x) hit = !hit
  })
  return hit
}

/** The unit direction pointing out of the room, or zero for a partition with floor on both sides. */
function outward(wall: Surface, floor: readonly Point[]): Point {
  const heading = angle(wall.a, wall.b)
  const middle = { x: (wall.a.x + wall.b.x) / 2, y: (wall.a.y + wall.b.y) / 2 }
  const open = [1, -1].filter(side => !inside(offset(middle, 0.1, heading + side * Math.PI / 2), floor))
  const [side] = open
  return side && open.length === 1 ? offset({ x: 0, y: 0 }, 1, heading + side * Math.PI / 2) : { x: 0, y: 0 }
}

/**
 * Walls for a scan, with its top left corner at the origin. `thickness` is asked per scanned wall
 * because a scan cannot see it. `skipped` counts doors, windows and passages that could not be placed.
 * Null when the walls overlap.
 */
export function scanWalls(scan: Scan, thickness: (id: string) => number) {
  const lines = scan.walls.map(wall => {
    const out = outward(wall, scan.floor)
    const by = thickness(wall.id) / 2
    const move = (p: Point) => ({ x: p.x + out.x * by, y: p.y + out.y * by })
    return { wall, a: move(wall.a), b: move(wall.b) }
  })

  type Line = (typeof lines)[number]
  /** Where two moved walls meet. Walls in line with each other keep their own moved end. */
  function corner(line: Line, end: 'a' | 'b'): Point {
    for (const other of lines) {
      if (other === line) continue
      for (const far of ['a', 'b'] as const) {
        if (distance(other.wall[far], line.wall[end]) > cornerGap) continue
        const u = { x: line.b.x - line.a.x, y: line.b.y - line.a.y }
        const v = { x: other.b.x - other.a.x, y: other.b.y - other.a.y }
        const cross = u.x * v.y - u.y * v.x
        if (Math.abs(cross) < 0.1 * Math.hypot(u.x, u.y) * Math.hypot(v.x, v.y)) continue
        const t = ((other.a.x - line.a.x) * v.y - (other.a.y - line.a.y) * v.x) / cross
        return { x: line.a.x + u.x * t, y: line.a.y + u.y * t }
      }
    }
    return line[end]
  }

  const corners = lines.map(line => ({ line, a: corner(line, 'a'), b: corner(line, 'b') }))
  const all = corners.flatMap(c => [c.a, c.b])
  const left = Math.min(...all.map(p => p.x))
  const top = Math.min(...all.map(p => p.y))
  // Both walls at a corner must store the same point, so reuse the first one within a millimetre.
  const points: Point[] = []
  function shared(p: Point) {
    const next = { x: Math.round((p.x - left) * 1000) / 1000, y: Math.round((p.y - top) * 1000) / 1000 }
    const known = points.find(q => distance(q, next) < 0.002)
    if (!known) points.push(next)
    return known ?? next
  }
  const drawn = corners.map(({ line, a, b }) => ({
    line, wall: { id: crypto.randomUUID(), a: shared(a), b: shared(b), thickness: thickness(line.wall.id), height: Math.round(line.wall.height * 1000) / 1000 } satisfies Wall,
  })).filter(({ wall }) => !samePoint(wall.a, wall.b))

  if (drawn.length !== lines.length) return null
  let walls: Wall[] = drawn.map(d => d.wall)
  let skipped = scan.passages
  for (const kind of ['door', 'window'] as const) {
    for (const item of kind === 'door' ? scan.doors : scan.windows) {
      const at = { x: item.centre.x - left, y: item.centre.y - top }
      const away = ({ line }: (typeof drawn)[number]) => {
        const { a, b, width } = line.wall
        const along = ((item.centre.x - a.x) * (b.x - a.x) + (item.centre.y - a.y) * (b.y - a.y)) / width
        const across = Math.abs((item.centre.x - a.x) * (b.y - a.y) - (item.centre.y - a.y) * (b.x - a.x)) / width
        return along < 0 || along > width ? Infinity : across
      }
      const host = drawn.reduce((best, d) => away(d) < away(best) ? d : best)
      const wall = walls.find(w => w.id === host.wall.id)
      if (!wall || away(host) > 0.3) { skipped++; continue }
      const heading = angle(wall.a, wall.b)
      const middle = (at.x - wall.a.x) * Math.cos(heading) + (at.y - wall.a.y) * Math.sin(heading)
      // Trim measuring noise that would push an opening a little past a corner, the floor or the ceiling.
      const { start, end } = limits(wall, walls)
      const from = Math.max(start, middle - item.width / 2)
      const sill = kind === 'door' ? 0 : Math.max(0, item.bottom - host.line.wall.bottom)
      const head = Math.min(wall.height ?? Infinity, item.bottom - host.line.wall.bottom + item.height)
      const base = { id: crypto.randomUUID(), offset: from, width: Math.min(end, middle + item.width / 2) - from, height: head - sill }
      const opening: Opening = kind === 'door' ? { ...base, kind, hinge: 'left', flipped: false } : { ...base, kind, sill }
      if (openingError(opening, wall, walls)) skipped++
      else walls = withOpening(walls, wall, opening)
    }
  }
  const joined = joinWalls(walls, [])
  if (!joined) return null
  // joinWalls keeps the original id on the first piece and emits the other pieces immediately after it.
  const originals = new Map<string, string>(drawn.map(d => [d.wall.id, d.line.wall.id]))
  const sources = new Map<string, string>()
  let source = ''
  for (const wall of joined) {
    source = originals.get(wall.id) ?? source
    sources.set(wall.id, source)
  }
  return { walls: joined, skipped, sources }
}

export type ScanDraft = {
  scan: Scan
  name: string
  id: string
  thickness: number
  overrides: Map<string, number>
}

/** Leave a clear gap so importing cannot split a wall with existing wiring. */
export function previewScan(draft: ScanDraft, floor: Wall[]) {
  const result = scanWalls(draft.scan, id => draft.overrides.get(id) ?? draft.thickness)
  if (!result) return null
  const by = floor.length ? {
    x: Math.max(...floor.map(w => Math.max(w.a.x, w.b.x) + w.thickness / 2)) + 1,
    y: Math.min(...floor.map(w => Math.min(w.a.y, w.b.y))),
  } : { x: 0, y: 0 }
  const added = result.walls.map(w => ({ ...w, a: translated(w.a, by), b: translated(w.b, by) }))
  const highlighted = new Set(added.filter(w => w.thickness === thicknesses.exterior).map(w => w.id))
  return { ...result, walls: [...floor, ...added], highlighted }
}

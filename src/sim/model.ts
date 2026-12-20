import type { Infer } from 'convex/values'
import type { vWall } from '../../convex/schema'

// The building, in metres. Plan x runs right and plan y runs down the screen.
// In 3D, plan y becomes z and walls rise along y, so the top view reads like the plan.

export type Point = { x: number; y: number }
export type Wall = Infer<typeof vWall>

/** Default for new walls and plans saved before height was editable. */
export const wallHeight = 2.6
export const thicknesses = { exterior: 0.25, interior: 0.12 } as const
export type WallKind = keyof typeof thicknesses

export function samePoint(a: Point, b: Point) {
  return Math.hypot(a.x - b.x, a.y - b.y) < 1e-6
}

export function distance(a: Point, b: Point) {
  return Math.hypot(b.x - a.x, b.y - a.y)
}

/** Accept decimal keyboards using a dot or a comma. Reject incomplete input and exponents. */
export function parseDecimal(value: string) {
  return /^-?(?:\d+[.,]?\d*|[.,]\d+)$/.test(value) ? Number(value.replace(',', '.')) : NaN
}

export const lengthRange = { min: 0.001, max: 200 }

/** Display millimetres without rounding the geometry itself. */
export function decimal(value: number) {
  return String(Math.round(value * 1000) / 1000)
}

export function formatLength(metres: number) {
  return `${decimal(metres)} m`
}

export function angle(a: Point, b: Point) {
  return Math.atan2(b.y - a.y, b.x - a.x)
}

export function degrees(radians: number) {
  return (radians * 180 / Math.PI + 360) % 360
}

export function offset(start: Point, length: number, radians: number): Point {
  return { x: start.x + Math.cos(radians) * length, y: start.y + Math.sin(radians) * length }
}

export type Anchor = 'start' | 'centre' | 'end'
type Dimensions = { length: number; radians: number; height: number; thickness: number }

/** Move both sides of each join together. Reject edits that would flatten a neighbour to a point. */
export function resizeWall(walls: readonly Wall[], wall: Wall, fixed: Anchor, dimensions: Dimensions) {
  const { length, radians, height, thickness } = dimensions
  let { a, b } = wall
  if (length !== distance(a, b) || radians !== angle(a, b)) {
    if (fixed === 'start') b = offset(a, length, radians)
    else if (fixed === 'end') a = offset(b, -length, radians)
    else {
      const centre = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
      a = offset(centre, -length / 2, radians)
      b = offset(centre, length / 2, radians)
    }
  }

  return moveWall(walls, wall, { ...wall, a, b, height, thickness })
}

/** A drag and a numeric edit move the same shared corners. */
export function moveWall(walls: readonly Wall[], wall: Wall, replacement: Wall) {
  const { a, b } = replacement
  const move = (p: Point) => samePoint(p, wall.a) ? a : samePoint(p, wall.b) ? b : p
  const next = walls.map(other => {
    if (other.id === wall.id) return replacement
    const start = move(other.a)
    const end = move(other.b)
    return start === other.a && end === other.b ? other : { ...other, a: start, b: end }
  })
  return next.some(w => samePoint(w.a, w.b)) ? null : next
}

/** A wall box for three.js: centre, size along (length, height, thickness) and turn around the vertical axis. */
export function wallBox(wall: Wall, walls: readonly Wall[]) {
  const height = wall.height ?? wallHeight
  const length = distance(wall.a, wall.b)
  const ux = (wall.b.x - wall.a.x) / length
  const uy = (wall.b.y - wall.a.y) / length
  // Extend around corners, but stop flush at a straight split so the meshes don't
  // overlap and steal clicks from the segment on the other side.
  function extension(end: Point) {
    let joined = false
    for (const other of walls) {
      if (other === wall) continue
      const far = samePoint(other.a, end) ? other.b : samePoint(other.b, end) ? other.a : null
      if (!far) continue
      if (Math.abs(ux * (far.y - end.y) - uy * (far.x - end.x)) < 1e-6) return 0
      joined = true
    }
    return joined ? wall.thickness / 2 : 0
  }
  const before = extension(wall.a)
  const after = extension(wall.b)
  const shift = (after - before) / 2
  return {
    position: [(wall.a.x + wall.b.x) / 2 + ux * shift, height / 2, (wall.a.y + wall.b.y) / 2 + uy * shift] as const,
    size: [length + before + after, height, wall.thickness] as const,
    turn: Math.atan2(-uy, ux), before,
  }
}

/** Centre and the larger side of the area the walls cover, or a starting room's worth of space. */
export function extent(walls: readonly Wall[]) {
  const points = walls.flatMap((wall) => [wall.a, wall.b])
  if (!points.length) return { center: { x: 5, y: 4 }, size: 12 }
  const xs = points.map((p) => p.x)
  const ys = points.map((p) => p.y)
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  return { center: { x: (minX + maxX) / 2, y: (minY + maxY) / 2 }, size: Math.max(maxX - minX, maxY - minY, 4) + 2 }
}

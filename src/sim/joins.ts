import { cutError } from './cuts'
import { mountError } from './mounts'
import { openingError } from './openings'
import { distance, samePoint, type Point, type Wall } from './model'

const epsilon = 1e-6

export function delta(from: Point, to: Point): Point {
  return { x: to.x - from.x, y: to.y - from.y }
}

export function translated(point: Point, by: Point): Point {
  return { x: point.x + by.x, y: point.y + by.y }
}

function cross(a: Point, b: Point) {
  return a.x * b.y - a.y * b.x
}

/** Closest point on the finite centre line, including its ends. */
export function project(point: Point, wall: Pick<Wall, 'a' | 'b'>): Point {
  const d = delta(wall.a, wall.b)
  const p = delta(wall.a, point)
  const t = (p.x * d.x + p.y * d.y) / (d.x * d.x + d.y * d.y)
  if (t <= 0) return wall.a
  if (t >= 1) return wall.b
  return { x: wall.a.x + t * d.x, y: wall.a.y + t * d.y }
}

/** Parallel segments may touch at an end, but sharing a span would duplicate wall material. */
function intersection(first: Wall, second: Wall) {
  const u = delta(first.a, first.b)
  const v = delta(second.a, second.b)
  const gap = delta(first.a, second.a)
  const determinant = cross(u, v)
  const length = distance(first.a, first.b)
  if (Math.abs(determinant) < 1e-10 * length * distance(second.a, second.b)) {
    if (Math.abs(cross(gap, u)) > epsilon * length) return null
    return samePoint(project(second.a, first), project(second.b, first)) ? null : 'overlap'
  }
  const t = cross(gap, v) / determinant
  const s = cross(gap, u) / determinant
  if (t < -1e-10 || t > 1 + 1e-10 || s < -1e-10 || s > 1 + 1e-10) return null
  const point = { x: first.a.x + t * u.x, y: first.a.y + t * u.y }
  return [first.a, first.b, second.a, second.b].find(p => samePoint(point, p)) ?? point
}

export function splitWall(wall: Wall, cuts: Point[]): Wall[] {
  const along = (p: Point) => distance(wall.a, p)
  const points = cuts.filter(p => !samePoint(p, wall.a) && !samePoint(p, wall.b)).sort((a, b) => along(a) - along(b))
  if (!points.length) return [wall]
  const parts: Wall[] = []
  let a = wall.a
  for (const b of [...points, wall.b]) {
    if (samePoint(a, b)) continue
    const part = { ...wall, id: parts.length ? crypto.randomUUID() : wall.id, a, b }
    // Assign each item exactly once. Validation rejects cuts through its footprint.
    const start = along(a)
    const end = along(b)
    function rebase<T extends { offset: number }>(items: T[]) {
      return items.filter(o => (a === wall.a || o.offset >= start - epsilon)
        && (b === wall.b || o.offset < end - epsilon)).map(o => ({ ...o, offset: o.offset - start }))
    }
    if (wall.openings) part.openings = rebase(wall.openings)
    if (wall.mounts) part.mounts = rebase(wall.mounts)
    // Keep a route with its start. A split separating the endpoints fails validation.
    if (wall.channels) part.channels = wall.channels.filter(c => part.mounts?.some(m => m.id === c.from))
      .map(c => ({ ...c, via: c.via.map(p => ({ ...p, x: p.x - start })) }))
    parts.push(part)
    a = b
  }
  return parts
}

/**
 * Cut both sides of crossings and only the through wall at a T. Collect all cuts before
 * splitting so one gesture can cross many walls in any order. On load keep legacy overlaps.
 */
export function joinWalls(walls: Wall[], previous?: readonly Wall[]) {
  const unchanged = new Set(previous)
  const cuts = new Map<Wall, Point[]>()
  function cut(wall: Wall, point: Point) {
    if (samePoint(wall.a, point) || samePoint(wall.b, point)) return
    const list = cuts.get(wall)
    if (list) list.push(point)
    else cuts.set(wall, [point])
  }
  for (const [i, first] of walls.entries()) {
    for (let j = i + 1; j < walls.length; j++) {
      const second = walls[j]
      if (unchanged.has(first) && unchanged.has(second)) continue
      const point = intersection(first, second)
      if (point === 'overlap') {
        if (previous) return null
        continue
      }
      if (!point) continue
      cut(first, point)
      cut(second, point)
    }
  }
  const joined = cuts.size ? walls.flatMap(wall => splitWall(wall, cuts.get(wall) ?? [])) : walls
  if (previous && joined.some(w => w.openings?.some(o => openingError(o, w, joined)))) return null
  if (previous && joined.some(w => w.mounts?.some(m => mountError(m, w, joined)))) return null
  if (joined.some(w => cutError(w, joined))) return null
  return joined
}

import { delta, project, translated } from './joins'
import { angle, distance, offset, samePoint, type Point, type Wall } from './model'

/** Keep the grid legible and the magnetic radius roughly constant on screen. */
export function gridAt(pixelsPerMetre: number) {
  const step = pixelsPerMetre < 20 ? 1 : pixelsPerMetre < 140 ? 0.25 : 0.05
  return { step, section: step === 1 ? 5 : 1, reach: Math.min(0.45, 10 / pixelsPerMetre) }
}

/** Snap to real corners first, including those off the grid after a resize. */
export function snap(raw: Point, walls: readonly Wall[], grid: ReturnType<typeof gridAt>, start?: Point) {
  const { step, reach } = grid
  const ends = walls.flatMap(w => [w.a, w.b])
  if (start) ends.push(start)
  const nearest = ends.reduce<Point | undefined>((best, end) =>
    distance(raw, end) < (best ? distance(raw, best) : reach) ? end : best, undefined)
  if (nearest) return nearest

  const round = (n: number) => Math.round(n / step) * step
  function align(axis: keyof Point) {
    const gap = (p: Point) => Math.abs(p[axis] - raw[axis])
    return ends.reduce<Point | undefined>((best, end) =>
      gap(end) < (best ? gap(best) : reach * 0.7) ? end : best, undefined)
  }
  const vertical = align('x')
  const horizontal = align('y')
  let x = vertical?.x ?? round(raw.x)
  let y = horizontal?.y ?? round(raw.y)
  if (!start) return snapToWall(raw, { x, y }, walls, reach)

  const dx = raw.x - start.x
  const dy = raw.y - start.y
  const tolerance = Math.min(reach, distance(start, raw) * 0.15)
  if (Math.abs(dx) < tolerance) x = start.x
  else if (Math.abs(dy) < tolerance) y = start.y
  else if (Math.abs(Math.abs(dx) - Math.abs(dy)) < tolerance * Math.SQRT2) {
    // At 45° keep one aligned coordinate and derive the other, even from an off-grid start.
    const run = vertical ? Math.abs(x - start.x) : horizontal ? Math.abs(y - start.y) : round((Math.abs(dx) + Math.abs(dy)) / 2)
    x = start.x + Math.sign(dx) * run
    y = start.y + Math.sign(dy) * run
  }
  return snapToWall(raw, { x, y }, walls, reach)
}

export function nearestWall(raw: Point, walls: readonly Wall[], reach: number) {
  let nearest: Wall | undefined
  let best = reach
  for (const wall of walls) {
    const gap = distance(raw, project(raw, wall))
    if (gap < best) {
      nearest = wall
      best = gap
    }
  }
  return nearest
}

/** Retain grid/angle alignment along the target while snapping across to its centre line. */
function snapToWall(raw: Point, aligned: Point, walls: readonly Wall[], reach: number) {
  const nearest = nearestWall(raw, walls, reach)
  return nearest ? project(aligned, nearest) : aligned
}

export type Handle = 'a' | 'b' | 'body'

/** Always derive a drag from its starting geometry, so rounding never accumulates. */
export function draggedWall(wall: Wall, handle: Handle, by: Point, walls: readonly Wall[], grid: ReturnType<typeof gridAt>): Wall {
  const others = walls.filter(w => w !== wall)
  if (handle !== 'body') {
    const start = handle === 'a' ? wall.b : wall.a
    return { ...wall, [handle]: snap(translated(wall[handle], by), others, grid, start) }
  }

  // Snap the displacement, not the endpoints independently. A rigid move preserves length and angle.
  const round = (n: number) => Math.round(n / grid.step) * grid.step
  const rounded = { x: round(by.x), y: round(by.y) }
  let shift = rounded
  const moving = (p: Point) => samePoint(p, wall.a) || samePoint(p, wall.b)
  const targets = others.filter(w => !moving(w.a) && !moving(w.b))
  let best = grid.reach
  for (const end of [wall.a, wall.b]) {
    const raw = translated(end, by)
    const nearest = nearestWall(raw, targets, grid.reach)
    if (!nearest) continue
    const target = project(translated(end, rounded), nearest)
    const gap = distance(target, raw)
    if (gap < best) {
      best = gap
      shift = delta(end, target)
    }
  }
  return { ...wall, a: translated(wall.a, shift), b: translated(wall.b, shift) }
}

/** A typed length overrides the grid. The pointer still controls direction. */
export function endpoint(start: Point, cursor: Point | null, length: number | null) {
  if (!length) return cursor
  const direction = cursor && !samePoint(start, cursor) ? angle(start, cursor) : 0
  return offset(start, length, direction)
}

/** Only show guides that still match the final point after applying a typed length. */
export function alignments(point: Point, walls: readonly Wall[]) {
  const ends = walls.flatMap(w => [w.a, w.b])
  const guides: Point[] = []
  for (const axis of ['x', 'y'] as const) {
    let nearest: Point | undefined
    for (const end of ends) {
      if (Math.abs(point[axis] - end[axis]) > 1e-6 || samePoint(point, end)) continue
      if (!nearest || distance(point, end) < distance(point, nearest)) nearest = end
    }
    if (nearest) guides.push(nearest)
  }
  return guides
}

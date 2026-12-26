import { distance, samePoint, wallHeight, type Point, type Wall } from './model'
import { fittings, type Face, type Mount } from './mounts'
import { limits, sill } from './openings'

export type Channel = NonNullable<Wall['channels']>[number]
export type Recess = NonNullable<Mount['recess']>

export function centre(m: Mount): Point {
  return { x: m.offset, y: m.height }
}

export function channelPath(wall: Wall, cut: Channel) {
  const start = wall.mounts?.find(m => m.id === cut.from)
  const end = wall.mounts?.find(m => m.id === cut.to)
  if (!start || !end || start.face !== end.face || start === end) return
  return { face: start.face, points: [centre(start), ...cut.via, centre(end)] }
}

export function pathLength(points: Point[]) {
  return points.reduce((sum, p, i) => i ? sum + distance(points[i - 1], p) : 0, 0)
}

/** Orthogonal strokes use square ends, including the shared corner at a bend. */
export function span(a: Point, b: Point, half: number) {
  return {
    left: Math.min(a.x, b.x) - half, right: Math.max(a.x, b.x) + half,
    bottom: Math.min(a.y, b.y) - half, top: Math.max(a.y, b.y) + half,
  }
}

type Box = ReturnType<typeof span>
function overlaps(a: Box, b: Box) {
  return a.left < b.right && a.right > b.left && a.bottom < b.top && a.top > b.bottom
}

export type Stroke = { wallId: string; face: Face; a: Point; b: Point; route: Channel }

export function cutError(wall: Wall, walls: readonly Wall[], strokes: Stroke[] = []) {
  const devices = wall.mounts ?? []
  const cuts: { face: Face; depth: number; box: Box }[] = []
  for (const m of devices) {
    if (!m.recess) continue
    const { diameter, depth } = m.recess
    if (!(diameter >= 0.001 && diameter <= fittings[m.kind].size))
      return 'Diameter must fit the plate (1–' + fittings[m.kind].size * 1000 + ' mm).'
    cuts.push({ face: m.face, depth, box: span(centre(m), centre(m), diameter / 2) })
  }
  if (wall.channels?.length) {
    const { start, end } = limits(wall, walls)
    const seen = new Set<string>()
    for (const cut of wall.channels) {
      const path = channelPath(wall, cut)
      if (!path) return 'Both devices must stay on the same wall face.'
      const pair = JSON.stringify([cut.from, cut.to].sort())
      if (seen.has(pair)) return 'These devices already share a channel.'
      seen.add(pair)
      const { points, face } = path
      if (!(cut.width >= 0.001 && Number.isFinite(cut.width))) return 'Enter a width of at least 1 mm.'
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1], b = points[i]
        if (samePoint(a, b) || (a.x !== b.x && a.y !== b.y)) return 'Use horizontal or vertical segments.'
        const box = span(a, b, cut.width / 2)
        if (!(box.left >= start && box.right <= end && box.bottom >= 0 && box.top <= (wall.height ?? wallHeight)))
          return 'Keep the channel inside the wall and clear of junctions.'
        if (wall.openings?.some(o => overlaps(box, { left: o.offset, right: o.offset + o.width, bottom: sill(o), top: sill(o) + o.height })))
          return 'Route around the door or window.'
        if (devices.some(m => m.face === face && m.id !== cut.from && m.id !== cut.to &&
          overlaps(box, span(centre(m), centre(m), fittings[m.kind].size / 2)))) return 'The channel crosses another device.'
        cuts.push({ face, depth: cut.depth, box })
      }
    }
  }
  for (const { wallId, face, a, b, route } of strokes) {
    if (wallId !== wall.id) continue
    const box = span(a, b, route.width / 2)
    if (wall.openings?.some(o => overlaps(box, { left: o.offset, right: o.offset + o.width, bottom: sill(o), top: sill(o) + o.height })))
      return 'The channel crosses a door or window.'
    if (devices.some(m => m.face === face && m.id !== route.from && m.id !== route.to &&
      overlaps(box, span(centre(m), centre(m), fittings[m.kind].size / 2)))) return 'The channel crosses another device.'
    cuts.push({ face, depth: route.depth, box })
  }
  for (const cut of cuts) {
    if (!(cut.depth >= 0.001 && cut.depth < wall.thickness)) return 'Depth must be at least 1 mm and less than wall thickness.'
    if (cuts.some(other => other.face !== cut.face && other.depth + cut.depth >= wall.thickness && overlaps(cut.box, other.box)))
      return 'The cuts on opposite faces would meet.'
  }
}

export function linked(wall: Wall, item: Mount) {
  return wall.channels?.some(c => c.from === item.id || c.to === item.id)
}

export function withRecess(wall: Wall, item: Mount, recess?: Recess): Wall {
  const mounts = wall.mounts?.map(m => {
    if (m.id !== item.id) return m
    const { recess: old, ...rest } = m
    return recess ? { ...rest, recess } : rest
  })
  return { ...wall, mounts }
}

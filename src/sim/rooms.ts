import clip, { type ExPolygon, type Paths } from 'clipper-lib'
import polylabel from 'polylabel'
import { project } from './joins'
import { nearestWall } from './snap'
import { angle, distance, samePoint, wallBox, type Point, type Wall } from './model'

type Corner = { point: Point; outgoing: Edge[] }
type Edge = { wall: Wall; from: Corner; to: Corner; heading: number }

// Integer coordinates keep coincident edges together. All public measurements are in metres.
const units = 100_000
function integerPoint(x: number, y: number) {
  return { X: Math.round(x * units), Y: Math.round(y * units) }
}

/** Walk the right-hand face of each directed wall in plan coordinates (y points down).
 * The reverse walk around the outside has negative area. A dead end turns back on itself. */
function boundaries(walls: readonly Wall[]) {
  const corners: Corner[] = []
  function corner(point: Point) {
    const found = corners.find(c => samePoint(c.point, point))
    if (found) return found
    const next: Corner = { point, outgoing: [] }
    corners.push(next)
    return next
  }

  for (const wall of walls) {
    const from = corner(wall.a)
    const to = corner(wall.b)
    if (from === to || from.outgoing.some(e => e.to === to)) continue
    from.outgoing.push({ wall, from, to, heading: angle(wall.a, wall.b) })
    to.outgoing.push({ wall, from: to, to: from, heading: angle(wall.b, wall.a) })
  }
  const unseen = new Set(corners.flatMap(c => c.outgoing.sort((a, b) => a.heading - b.heading)))
  const faces: Paths = []
  const exterior = new Map<string, Point>()
  for (const start of unseen) {
    const path: Edge[] = []
    let edge = start
    do {
      path.push(edge)
      unseen.delete(edge)
      const choices = edge.to.outgoing
      const back = choices.findIndex(e => e.wall === edge.wall)
      edge = choices[(back + choices.length - 1) % choices.length]
    } while (edge !== start)

    const ring = path.map(({ from }) => integerPoint(from.point.x, from.point.y))
    if (clip.Clipper.Area(ring) <= 0) continue
    faces.push(ring)
    // Shared walls occur in both directions. Only exterior walls should lower in cutaway.
    for (const { wall, from, to } of path) {
      if (exterior.delete(wall.id)) continue
      exterior.set(wall.id, { x: to.point.y - from.point.y, y: from.point.x - to.point.x })
    }
  }
  // Mark every loose end, but only label nearby gaps. Never close one automatically.
  const loose = corners.filter(c => c.outgoing.length === 1)
  const ends = loose.map(({ point, outgoing }, index) => {
    const near = nearestWall(point, walls.filter(wall => wall !== outgoing[0].wall), 0.3 + 1e-6)
    if (!near) return { point }
    const target = project(point, near)
    if (loose.some((c, i) => i < index && samePoint(c.point, target))) return { point }
    return { point, gap: distance(point, target) }
  })
  return { faces, exterior, ends }
}

/** Use the same boxes as the 3D scene, including their corner extensions. */
function footprint(wall: Wall, walls: readonly Wall[]) {
  const { position: [x, , y], size: [length, , width], turn } = wallBox(wall, walls)
  const cos = Math.cos(turn)
  const sin = Math.sin(turn)
  const corner = (u: number, v: number) => integerPoint(x + u * cos + v * sin, y - u * sin + v * cos)
  const a = length / 2
  const b = width / 2
  return [corner(-a, -b), corner(a, -b), corner(a, b), corner(-a, b)]
}

function measure({ outer, holes }: ExPolygon) {
  const paths = [outer, ...holes]
  const area = clip.JS.AreaOfPolygons(paths, units)
  const perimeter = clip.JS.PerimeterOfPaths(paths, true, units)
  const polygon = paths.map(path => [...path, path[0]].map<[number, number]>(({ X, Y }) => [X / units, Y / units]))
  const { left, top } = clip.JS.BoundsOfPath(outer)
  return { polygon, area, perimeter, left, top, label: polylabel(polygon, 0.02) }
}

function insideFloors(faces: Paths, walls: readonly Wall[]) {
  if (!faces.length) return []
  const cutter = new clip.Clipper()
  cutter.AddPaths(faces, clip.PolyType.ptSubject, true)
  cutter.AddPaths(walls.map(wall => footprint(wall, walls)), clip.PolyType.ptClip, true)
  const result = new clip.PolyTree()
  // Non-zero fill treats adjacent faces and overlapping wall boxes as solid unions.
  const fill = clip.PolyFillType.pftNonZero
  cutter.Execute(clip.ClipType.ctDifference, result, fill, fill)
  return clip.JS.PolyTreeToExPolygons(result).map(measure)
    .filter(room => room.area > 1e-6)
    .sort((a, b) => a.top - b.top || a.left - b.left)
}

export type Room = ReturnType<typeof measure>

/** Input walls have already been split at T-junctions and crossings by joinWalls. */
export function detectRooms(walls: readonly Wall[]) {
  const { faces, exterior, ends } = boundaries(walls)
  const rooms = insideFloors(faces, walls)
  return { rooms, exterior, ends, total: rooms.reduce((sum, room) => sum + room.area, 0) }
}

export function formatArea(area: number) {
  return `${area.toFixed(2)} m²`
}

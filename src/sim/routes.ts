import { cutError, span, type Stroke } from './cuts'
import { installationWiring, surfacePoint, type Fixture, type Installation, type Route } from './installation'
import { project } from './joins'
import { distance, samePoint, wallHeight, type Point, type Wall } from './model'
import { fittings, roomIndex } from './mounts'
import { limits, sill } from './openings'
import { detectRooms, type Room } from './rooms'
import { nearestWall } from './snap'

type Position = Point & { height: number }
type Section = { a: Position; b: Position; length: number; label: string; stroke?: Stroke }

function faceAt(walls: Wall[], a: Point, b: Point) {
  for (const wall of walls) {
    for (const face of [1, -1] as const) {
      const edge = { a: surfacePoint(wall, face, 0), b: surfacePoint(wall, face, distance(wall.a, wall.b)) }
      if ([a, b].every(p => distance(p, project(p, edge)) < 0.00002)) return { wall, face }
    }
  }
}

export function bendAt(p: Point, rooms: Room[], reach: number) {
  let nearest: Point | undefined
  for (const room of rooms) {
    for (const ring of room.polygon) {
      for (const [x, y] of ring) {
        const gap = distance(p, { x, y })
        if (gap >= reach) continue
        nearest = { x, y }
        reach = gap
      }
    }
  }
  return nearest
}

/** Wall runs change height at the last corner. Ceiling runs rise and drop at the fixtures. */
export function measureRoute(route: Route, devices: Fixture[], walls: Wall[], rooms: Room[]) {
  const start = devices.find(d => d.id === route.from)
  const end = devices.find(d => d.id === route.to)
  if (!start || !end || start === end) return 'Choose two different devices.'
  const ceiling = route.ceiling || !start.host || !end.host
  const path: Position[] = [start]
  for (const p of route.via) path.push({ ...p, height: ceiling ? wallHeight : start.height })
  if (ceiling) {
    path.splice(1, 0, { ...start, height: wallHeight })
    path.push({ ...end, height: wallHeight })
  } else {
    path.push({ ...path.at(-1)!, height: end.height })
  }
  path.push(end)
  const sections: Section[] = []
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i]
    const vertical = samePoint(a, b)
    const length = vertical ? Math.abs(a.height - b.height) : distance(a, b)
    if (length < 1e-6) continue
    if (ceiling && !vertical) {
      // Check the whole span, including concave rooms and internal partitions.
      const steps = Math.ceil(length / 0.02)
      for (let j = 0; j < steps; j++) {
        const t = (j + 0.5) / steps
        if (roomIndex(rooms, { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) }) < 0)
          return 'Keep ceiling runs inside the room. Tap bends to go around walls.'
      }
      sections.push({ a, b, length, label: 'Ceiling' })
      continue
    }
    const host = faceAt(walls, a, b)
    if (!host) return 'Tap each inside corner along the wall or use Ceiling.'
    const { wall, face } = host
    if (Math.max(a.height, b.height) > (wall.height ?? wallHeight) + 1e-6) return 'This wall is too low for the route.'
    const local = (p: Position) => ({ x: distance(wall.a, project(p, wall)), y: p.height })
    const stroke = { wallId: wall.id, face, a: local(a), b: local(b), route }
    const label = vertical ? (a.height < b.height ? 'Rise' : 'Drop') : 'Wall ' + (walls.indexOf(wall) + 1)
    sections.push({ a, b, length, label, stroke })
  }
  if (!sections.length) return 'These endpoints coincide.'
  return { sections, length: sections.reduce((total, s) => total + s.length, 0) }
}

export function routeCuts(walls: Wall[], installation: Installation, rooms: Room[]) {
  const { devices } = installationWiring(walls, installation)
  return installation.routes.flatMap(route => {
    const result = measureRoute(route, devices, walls, rooms)
    return typeof result === 'string' ? [] : result.sections.flatMap(s => s.stroke ?? [])
  })
}

export function installationError(walls: Wall[], installation: Installation, previous?: Wall[]) {
  const { lamps, routes, supply } = installation
  if (!lamps.length && !routes.length && !supply) return
  const { rooms } = detectRooms(walls)
  const { devices, channels } = installationWiring(walls, installation)
  if (supply) {
    const wall = walls.find(w => w.id === supply.wallId)
    if (!wall) return 'Remove DB1 before deleting its wall.'
    const { start, end } = limits(wall, walls)
    const x = supply.offset
    if (x < start + 0.2 || x > end - 0.2 || (wall.height ?? wallHeight) < 1.75)
      return 'DB1 needs 40 × 50 cm of clear wall at 1.5 m.'
    if (wall.openings?.some(o => x + 0.2 > o.offset && x - 0.2 < o.offset + o.width && sill(o) < 1.75 && sill(o) + o.height > 1.25)
      || wall.mounts?.some(m => m.face === supply.face && Math.abs(x - m.offset) < 0.2 + fittings[m.kind].size / 2 && Math.abs(1.5 - m.height) < 0.25 + fittings[m.kind].size / 2))
      return 'DB1 overlaps another device or opening.'
  }
  if (new Set(devices.map(d => d.label.toUpperCase())).size !== devices.length) return 'Choose a unique device label.'
  for (const lamp of lamps) {
    const wall = nearestWall(lamp, walls, Infinity)
    if (roomIndex(rooms, lamp) < 0 || (wall && distance(project(lamp, wall), lamp) < wall.thickness / 2 + 0.15))
      return 'Keep lamps inside a closed room, away from walls.'
    if (lamps.some(other => other !== lamp && distance(other, lamp) < 0.3)) return 'Leave space between lamps.'
  }
  const strokes: Stroke[] = []
  for (const route of routes) {
    if (channels.some(c => c.id !== route.id && (c.from === route.from && c.to === route.to || c.to === route.from && c.from === route.to)))
      return 'These devices already share a channel.'
    const result = measureRoute(route, devices, walls, rooms)
    if (typeof result === 'string') return result
    if (previous && route.cable) {
      const before = measureRoute(route, installationWiring(previous, installation).devices, previous, detectRooms(previous).rooms)
      if (typeof before !== 'string' && Math.abs(result.length - before.length) > 1e-6)
        return 'Remove the installed cable before changing its length.'
    }
    for (const { stroke } of result.sections) {
      if (!stroke) continue
      const box = span(stroke.a, stroke.b, route.width / 2)
      if (supply && stroke.wallId === supply.wallId && stroke.face === supply.face && ![route.from, route.to].includes(supply.id)
        && box.left < supply.offset + 0.2 && box.right > supply.offset - 0.2 && box.bottom < 1.75 && box.top > 1.25)
        return 'The channel crosses DB1.'
      strokes.push(stroke)
    }
  }
  for (const wall of walls) {
    const error = cutError(wall, walls, strokes)
    if (error) return error
  }
}

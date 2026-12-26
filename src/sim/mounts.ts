import { nextLabel } from '../plan/model'
import { angle, distance, offset, wallHeight, type Point, type Wall } from './model'
import { limits, sill, type Opening } from './openings'
import type { Room } from './rooms'

export type Mount = NonNullable<Wall['mounts']>[number]
export type MountKind = Mount['kind']
export type Face = Mount['face']

// Simulator presets. Dimensions refer to the centre and the square plate, in metres.
export const fittings = {
  outlet: { name: 'Socket', height: 0.3, size: 0.084 },
  switch: { name: 'Switch', height: 1.1, size: 0.084 },
  junction: { name: 'Junction box', height: 2.2, size: 0.1 },
} satisfies Record<MountKind, { name: string; height: number; size: number }>

export function newMount(kind: MountKind, walls: readonly Wall[], face: Face, along: number, height = fittings[kind].height): Mount {
  const devices = walls.flatMap(w => w.mounts ?? [])
  const label = nextLabel(devices, kind)
  return { id: crypto.randomUUID(), kind, face, label, offset: along, height }
}

export function overlapsOpening(device: Mount, opening: Opening) {
  const half = fittings[device.kind].size / 2 - 1e-6
  return device.offset + half > opening.offset && device.offset - half < opening.offset + opening.width
    && device.height + half > sill(opening) && device.height - half < sill(opening) + opening.height
}

export function mountError(item: Mount, wall: Wall, walls: readonly Wall[]) {
  const { offset, height, label } = item
  if (!Number.isFinite(offset) || !Number.isFinite(height)) return 'Enter a distance and height.'
  const { start, end } = limits(wall, walls)
  const half = fittings[item.kind].size / 2
  if (offset - half < start - 1e-6 || offset + half > end + 1e-6) return 'Move the device away from the wall end or junction.'
  if (height - half < -1e-6 || height + half > (wall.height ?? wallHeight) + 1e-6) return 'Keep the whole plate between floor and wall top.'
  if (wall.openings?.some(o => overlapsOpening(item, o))) return 'The plate overlaps a door or window.'
  const clash = wall.mounts?.find(m => {
    const gap = half + fittings[m.kind].size / 2 - 1e-6
    return m.id !== item.id && m.face === item.face && Math.abs(offset - m.offset) < gap && Math.abs(height - m.height) < gap
  })
  if (clash) return 'The plate overlaps ' + clash.label + '.'
  if (!label.trim()) return 'Enter a label.'
  if (walls.some(w => w.mounts?.some(m => m.id !== item.id && m.label.toUpperCase() === label.trim().toUpperCase()))) return 'That label is already in use.'
}

/** Snap pointer edits to nearby centres and heights. Typed dimensions always stay exact. */
export function snapMount(item: Mount, wall: Wall, walls: readonly Wall[], reach: number) {
  const others = wall.mounts?.filter(d => d.id !== item.id && d.face === item.face) ?? []
  const { start, end } = limits(wall, walls)
  const half = fittings[item.kind].size / 2
  function snap(value: number, targets: number[], min: number, max: number) {
    let best = reach
    let result = Math.round(value * 100) / 100
    for (const target of targets) {
      if (Math.abs(value - target) < best) {
        result = target
        best = Math.abs(value - target)
      }
    }
    return Math.max(min, Math.min(max, result))
  }
  const centres = (wall.openings ?? []).map(o => o.offset + o.width / 2)
  return {
    ...item,
    offset: snap(item.offset, [...others.map(d => d.offset), ...centres, distance(wall.a, wall.b) / 2], start + half, end - half),
    height: snap(item.height, [...others.map(d => d.height), fittings[item.kind].height], half, (wall.height ?? wallHeight) - half),
  }
}

export function roomIndex(rooms: Room[], { x, y }: Point) {
  return rooms.findIndex(room => {
    let inside = false
    for (const ring of room.polygon) {
      for (let i = 1; i < ring.length; i++) {
        const [a, b] = ring[i - 1]
        const [c, d] = ring[i]
        if ((b > y) !== (d > y) && x < (c - a) * (y - b) / (d - b) + a) inside = !inside
      }
    }
    return inside
  })
}

/** Room numbers can change after edits. Probe just outside each face for its current room. */
export function wallFaces(wall: Wall, along: number, rooms: Room[]) {
  const direction = angle(wall.a, wall.b)
  const centre = offset(wall.a, along, direction)
  const at = (sign: Face) => roomIndex(rooms, offset(centre, sign * (wall.thickness / 2 + 0.001), direction + Math.PI / 2))
  const front = at(1)
  const back = at(-1)
  return {
    preferred: back >= 0 && front < 0 ? -1 as const : 1 as const,
    1: front < 0 || front === back ? 'Face A' : 'Room ' + (front + 1),
    [-1]: back < 0 || front === back ? 'Face B' : 'Room ' + (back + 1),
  }
}

import type { Infer } from 'convex/values'
import type { vInstallation } from '../../convex/schema'
import type { Device, Plan } from '../plan/model'
import { boxAt, type Wiring } from './cables'
import type { Channel } from './cuts'
import { angle, offset, wallHeight, type Point, type Wall } from './model'
import type { Face } from './mounts'

export type Installation = Infer<typeof vInstallation>
export type Route = Installation['routes'][number]
export type Fixture = Device & { height: number; host?: { wall: Wall; face: Face } }
export const emptyInstallation: Installation = { lamps: [], routes: [] }

export function surfacePoint(wall: Wall, face: Face, along: number): Point {
  const turn = angle(wall.a, wall.b)
  return offset(offset(wall.a, along, turn), face * wall.thickness / 2, turn + Math.PI / 2)
}

/** The local cuts and the floor runs share one set of terminals. Never save a second copy of a seat. */
export function installationWiring(walls: Wall[], { lamps, routes, supply }: Installation) {
  const devices: Fixture[] = lamps.map(lamp => ({ ...lamp, height: wallHeight, kind: 'lamp' }))
  for (const wall of walls) {
    for (const { id, kind, face, label, offset, height } of wall.mounts ?? []) {
      devices.push({ id, kind, label, height, host: { wall, face }, ...surfacePoint(wall, face, offset) })
    }
    if (wall.id === supply?.wallId) {
      const { id, face, offset } = supply
      devices.push({ id, kind: 'supply', label: 'DB1', height: 1.5, host: { wall, face }, ...surfacePoint(wall, face, offset) })
    }
  }
  return { devices, board: supply?.hardware, channels: [...walls.flatMap(w => w.channels ?? []), ...routes] }
}

export function saveWiring(walls: Wall[], installation: Installation, wiring: Wiring) {
  const byId = new Map(wiring.channels.map(c => [c.id, c.cable]))
  function update<T extends Channel>(channel: T) {
    const cable = byId.get(channel.id)
    if (cable === channel.cable) return channel
    const { cable: previous, ...cut } = channel
    return cable ? { ...cut, cable } : cut
  }
  return {
    walls: walls.map(w => w.channels ? { ...w, channels: w.channels.map(update) } : w),
    installation: { ...installation, routes: installation.routes.map(update) },
  }
}

/** Only stripped incoming tails appear in the distribution board. Other loose ends
 * stay visible in their box but cannot conduct until clamped. */
export function circuitPlan(wiring: Wiring): Plan {
  const { devices, channels, board } = wiring
  const supply = devices.find(d => d.kind === 'supply')
  const cables = channels.filter(c => c.cable &&
    (c.from !== supply?.id || c.cable.from.stripped) && (c.to !== supply?.id || c.cable.to.stripped))
  const boxes = Object.fromEntries(devices.map(d => [d.id, boxAt(wiring, d.id).connections]))
  return { layout: { devices, rooms: [], cables }, boxes, board }
}

import type { Infer } from 'convex/values'
import { emptyPlan, type vPlan } from '../../convex/schema'
import type { Connection, Connections } from '../bench/wiring'
import type { Board } from '../board/model'
import type { Installation } from '../sim/installation'
import type { Wall } from '../sim/model'

// A flat plan in grid cells of 0.5 m. Rooms snap to whole cells, devices to half cells so they can sit on walls.

export type DeviceKind = 'supply' | 'lamp' | 'switch' | 'outlet' | 'junction'
export type Point = { x: number; y: number }
export type Device = Point & { id: string; kind: DeviceKind; label: string }
export type Room = Point & { id: string; name: string; w: number; h: number }
/** A 3-core cable (L, N, PE) between two devices. */
export type Cable = { id: string; from: string; to: string; via?: Point[] }
export type Layout = { rooms: Room[]; devices: Device[]; cables: Cable[] }
/** Wiring inside each box, keyed by device id. Wire ids are `${cableId}:${core}`. */
export type Boxes = Partial<Record<string, Connections<string, string>>>
/** Plan has its own board and boxes. Build stores the installation alongside the wall cuts. */
export type FloorPlan = { layout: Layout; boxes: Boxes; board?: Board; walls?: Wall[]; installation?: Installation }
export type Floor = FloorPlan & { id: string; name: string }
export type Plan = FloorPlan & { floorName?: string; floors?: Floor[] }

export function floorsOf({ floorName, floors = [], layout, boxes, board, walls, installation }: Plan): Floor[] {
  return [{ id: 'ground', name: floorName ?? 'Ground floor', layout, boxes, board, walls, installation }, ...floors]
}

export function asPlan([first, ...floors]: Floor[]): Plan {
  return { layout: first.layout, boxes: first.boxes, board: first.board, walls: first.walls, installation: first.installation, floorName: first.name, floors }
}

/** Kinds the user places from the dock. The supply is part of every plan. */
export const placeable = ['junction', 'outlet', 'switch', 'lamp'] as const satisfies readonly DeviceKind[]
export type PlaceableKind = (typeof placeable)[number]

export const kindName = { supply: 'board', junction: 'junction box', lamp: 'lamp', switch: 'switch', outlet: 'socket' } satisfies Record<DeviceKind, string>
const labelPrefix = { junction: 'J', lamp: 'L', switch: 'S', outlet: 'O' } satisfies Record<PlaceableKind, string>

/** The whole grid: 60 x 40 cells, 30 x 20 m. */
export const planSize = { w: 60, h: 40 }
export const metresPerCell = 0.5

/** "4.5 × 3 m" for a size in cells. */
export function formatSize(w: number, h: number) {
  return `${w * metresPerCell} × ${h * metresPerCell} m`
}

export const firstLocalId = 'circuit-bench:plan'

export function loadPlan(key = firstLocalId): Plan {
  const saved = localStorage.getItem(key)
  if (saved === null) return emptyPlan()
  const plan: unknown = JSON.parse(saved)
  if (!isPlan(plan)) throw new Error('Unreadable plan')
  return plan
}

function saveFloor({ layout, boxes, board, walls, installation }: FloorPlan) {
  const wired = (connections: Connections<string, string>) =>
    Object.fromEntries(Object.entries(connections).filter((entry): entry is [string, Connection<string>] => entry[1] !== undefined))
  return {
    layout,
    boxes: Object.fromEntries(Object.entries(boxes).flatMap(([id, connections]) => connections ? [[id, wired(connections)]] : [])),
    ...board && { board },
    ...walls?.length && { walls },
    ...installation && (installation.supply || installation.lamps.length || installation.routes.length) && { installation },
  }
}

/** Convex does not accept undefined entries left by removed wires. */
export function toSaved(plan: Plan): Infer<typeof vPlan> {
  return {
    ...saveFloor(plan),
    ...plan.floorName && plan.floorName !== 'Ground floor' && { floorName: plan.floorName },
    ...plan.floors?.length && { floors: plan.floors.map(floor => ({ id: floor.id, name: floor.name, ...saveFloor(floor) })) },
  }
}

// Refuse malformed local plans so opening the editor never replaces them with an empty plan.
function isPlan(value: unknown): value is Plan {
  if (typeof value !== 'object' || value === null || !('layout' in value) || !('boxes' in value)) return false
  if (typeof value.boxes !== 'object' || value.boxes === null) return false
  const { layout } = value
  return typeof layout === 'object' && layout !== null && 'rooms' in layout && 'devices' in layout && 'cables' in layout
    && Array.isArray(layout.rooms) && Array.isArray(layout.devices) && Array.isArray(layout.cables)
    && (!('floors' in value) || (Array.isArray(value.floors) && value.floors.every(f => isPlan(f) && 'id' in f && typeof f.id === 'string' && 'name' in f && typeof f.name === 'string')))
}

/** "L3" for the next lamp: one past the highest number of that kind. */
export function nextLabel(devices: readonly Pick<Device, 'label'>[], kind: PlaceableKind) {
  const prefix = labelPrefix[kind]
  const labels = devices.map(d => d.label.toUpperCase())
  let next = 1
  for (const label of labels) {
    if (!label.startsWith(prefix)) continue
    const n = Number(label.slice(prefix.length))
    if (Number.isSafeInteger(n) && n < Number.MAX_SAFE_INTEGER) next = Math.max(next, n + 1)
  }
  return prefix + next
}

/** The room a point lies in, walls included. */
export function roomAt(rooms: readonly Room[], { x, y }: Point) {
  return rooms.findLast((room) => x >= room.x && x <= room.x + room.w && y >= room.y && y <= room.y + room.h)
}

export function cablesOf(layout: Layout, deviceId: string) {
  return layout.cables.filter((cable) => cable.from === deviceId || cable.to === deviceId)
}

export function otherEnd(layout: Layout, cable: Cable, deviceId: string) {
  return layout.devices.find((device) => device.id === (cable.from === deviceId ? cable.to : cable.from))
}

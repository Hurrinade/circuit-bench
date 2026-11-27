import type { Infer } from 'convex/values'
import { emptyPlan, type vPlan } from '../../convex/schema'
import type { Connection, Connections } from '../bench/wiring'

// A flat plan in grid cells of 0.5 m. Rooms snap to whole cells, devices to half cells so they can sit on walls.

export type DeviceKind = 'supply' | 'lamp' | 'switch' | 'outlet'
export type Point = { x: number; y: number }
export type Device = Point & { id: string; kind: DeviceKind; label: string }
export type Room = Point & { id: string; name: string; w: number; h: number }
/** A 3-core cable (L, N, PE) between two devices. */
export type Cable = { id: string; from: string; to: string }
export type Layout = { rooms: Room[]; devices: Device[]; cables: Cable[] }
/** Wiring inside each box, keyed by device id. Wire ids are `${cableId}:${core}`. */
export type Boxes = Partial<Record<string, Connections<string, string>>>
export type Plan = { layout: Layout; boxes: Boxes }

/** Kinds the user places from the dock. The supply is part of every plan. */
export const placeable = ['lamp', 'switch', 'outlet'] as const satisfies readonly DeviceKind[]
export type PlaceableKind = (typeof placeable)[number]

export const kindName = { supply: 'supply', lamp: 'lamp', switch: 'switch', outlet: 'outlet' } satisfies Record<DeviceKind, string>
const labelPrefix = { lamp: 'L', switch: 'S', outlet: 'O' } satisfies Record<PlaceableKind, string>

/** The whole grid: 60 x 40 cells, 30 x 20 m. */
export const planSize = { w: 60, h: 40 }
export const metresPerCell = 0.5

/** "4.5 × 3 m" for a size in cells. */
export function formatSize(w: number, h: number) {
  return `${w * metresPerCell} × ${h * metresPerCell} m`
}

const storageKey = 'circuit-bench:plan'

/** The browser's plan (signed out there is one flat), or a fresh one with only the supply. */
export function loadPlan(): Plan {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(storageKey) ?? 'null')
    if (isPlan(saved)) return saved
  } catch {
    // Unreadable storage starts a new plan.
  }
  return emptyPlan()
}

export function savePlan(plan: Plan) {
  localStorage.setItem(storageKey, JSON.stringify(plan))
}

/** The plan as the account stores it: Convex has no `undefined`, so cleared wires and boxes are dropped. */
export function toSaved({ layout, boxes }: Plan): Infer<typeof vPlan> {
  const wired = (connections: Connections<string, string>) =>
    Object.fromEntries(Object.entries(connections).filter((entry): entry is [string, Connection<string>] => entry[1] !== undefined))
  return {
    layout,
    boxes: Object.fromEntries(Object.entries(boxes).flatMap(([id, connections]) => connections ? [[id, wired(connections)]] : [])),
  }
}

// Shape check for stored data; the plan is only ever written by savePlan.
function isPlan(value: unknown): value is Plan {
  if (typeof value !== 'object' || value === null || !('layout' in value) || !('boxes' in value)) return false
  const { layout } = value
  return typeof layout === 'object' && layout !== null && 'rooms' in layout && 'devices' in layout && 'cables' in layout
    && Array.isArray(layout.rooms) && Array.isArray(layout.devices) && Array.isArray(layout.cables)
}

/** "L3" for the next lamp: one past the highest number of that kind. */
export function nextLabel(devices: readonly Device[], kind: PlaceableKind) {
  const prefix = labelPrefix[kind]
  const highest = Math.max(0, ...devices.filter((device) => device.kind === kind).map((device) => Number(device.label.slice(prefix.length)) || 0))
  return `${prefix}${highest + 1}`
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

/** Right-angle route of a cable: along x from `a`, then along y to `b`. */
export function cablePath(a: Point, b: Point) {
  return `M${a.x} ${a.y}H${b.x}V${b.y}`
}

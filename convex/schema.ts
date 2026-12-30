import { defineSchema, defineTable } from 'convex/server'
import { v, type Infer } from 'convex/values'

const point = { x: v.number(), y: v.number() }
const core = v.union(v.literal('L'), v.literal('L1'), v.literal('L2'), v.literal('L3'), v.literal('N'), v.literal('PE'))

/** The main distribution board, matching `Board` in src/board/model.ts. */
export const vBoard = v.object({
  phases: v.union(v.literal(1), v.literal(3)),
  // DIN rail, left to right.
  modules: v.array(v.object({
    id: v.string(),
    type: v.union(v.literal('main2'), v.literal('main4'), v.literal('rcd2'), v.literal('rcd4'), v.literal('b10'), v.literal('b16'), v.literal('c16'), v.literal('c16x3')),
    label: v.string(),
  })),
  // Wires laid inside the board, terminal to terminal.
  jumpers: v.array(v.object({ id: v.string(), core })),
  // Comb busbars over the inputs of neighbouring breakers.
  combs: v.array(v.object({ id: v.string(), modules: v.array(v.string()) })),
  // Where each wire end sits, by wire id.
  seats: v.record(v.string(), v.object({ terminal: v.string(), entry: v.number() })),
  // Terminals with their screw tightened.
  tight: v.array(v.string()),
})

// Offset runs from the wall start to the first jamb. Dimensions are in metres.
const opening = { id: v.string(), offset: v.number(), width: v.number(), height: v.number() }
const vOpening = v.union(
  v.object({ ...opening, kind: v.literal('door'), hinge: v.union(v.literal('left'), v.literal('right')), flipped: v.boolean() }),
  v.object({ ...opening, kind: v.literal('window'), sill: v.number() }),
)

// Centre of a faceplate in metres from the wall start and floor. Face +1 is local +z.
const vMount = v.object({
  id: v.string(), label: v.string(),
  kind: v.union(v.literal('outlet'), v.literal('switch'), v.literal('junction')),
  offset: v.number(), height: v.number(), face: v.union(v.literal(1), v.literal(-1)),
  recess: v.optional(v.object({ diameter: v.number(), depth: v.number() })),
})

const seat = v.object({ terminal: v.string(), entry: v.number(), clamped: v.boolean() })
const cableEnd = v.object({
  tail: v.number(), stripped: v.boolean(),
  seats: v.object({ L: v.optional(seat), N: v.optional(seat), PE: v.optional(seat) }),
})

// Endpoints refer to mounts on one face. Bends are metres along the wall and above the floor.
const channel = {
  id: v.string(), from: v.string(), to: v.string(), via: v.array(v.object(point)),
  width: v.number(), depth: v.number(),
  // One three-core cable per channel. Section in mm², tails in metres.
  cable: v.optional(v.object({
    section: v.union(v.literal(1.5), v.literal(2.5)),
    from: cableEnd, to: cableEnd,
  })),
}
const vChannel = v.object(channel)

// Runs between surfaces use floor coordinates for bends. The endpoints supply the heights.
export const vInstallation = v.object({
  supply: v.optional(v.object({
    id: v.string(), wallId: v.string(), offset: v.number(), face: v.union(v.literal(1), v.literal(-1)),
    hardware: vBoard,
  })),
  lamps: v.array(v.object({ ...point, id: v.string(), label: v.string() })),
  routes: v.array(v.object({ ...channel, ceiling: v.boolean() })),
})

/** A straight wall from `a` to `b` along its centre line, in metres. Matches `Wall` in src/sim/model.ts. */
export const vWall = v.object({
  id: v.string(), a: v.object(point), b: v.object(point),
  thickness: v.number(), height: v.optional(v.number()), openings: v.optional(v.array(vOpening)),
  mounts: v.optional(v.array(vMount)),
  channels: v.optional(v.array(vChannel)),
})

const floor = {
  layout: v.object({
    rooms: v.array(v.object({ ...point, id: v.string(), name: v.string(), w: v.number(), h: v.number() })),
    devices: v.array(v.object({
      ...point,
      id: v.string(),
      kind: v.union(v.literal('supply'), v.literal('lamp'), v.literal('switch'), v.literal('outlet'), v.literal('junction')),
      label: v.string(),
    })),
    cables: v.array(v.object({ id: v.string(), from: v.string(), to: v.string(), via: v.optional(v.array(v.object(point))) })),
  }),
  // Box wiring by device id, then wire id.
  boxes: v.record(v.string(), v.record(v.string(), seat)),
  // Set once the supply is opened and given a board; until then its cables come connected.
  board: v.optional(vBoard),
  // Walls drawn in the build view. Independent of `layout.rooms`, which the old planner still uses.
  walls: v.optional(v.array(vWall)),
  installation: v.optional(vInstallation),
}

// The original plan remains the first floor so existing places need no migration.
export const vPlan = v.object({
  ...floor,
  floorName: v.optional(v.string()),
  floors: v.optional(v.array(v.object({ ...floor, id: v.string(), name: v.string() }))),
})

/** A new flat: only the supply point, which later becomes the main cupboard. */
export function emptyPlan(): Infer<typeof vPlan> {
  return {
    layout: { rooms: [], devices: [{ id: 'supply', kind: 'supply', label: 'Supply', x: 2, y: 2 }], cables: [] },
    boxes: {},
  }
}

export default defineSchema({
  // Accounts are the auth components' business; the app only needs an id to own plans.
  users: defineTable({}),
  // A user's flats; `updatedAt` moves on every save.
  plans: defineTable({ userId: v.id('users'), name: v.string(), updatedAt: v.number(), plan: vPlan }).index('by_user', ['userId']),
  // Room scans waiting to be used in a place. `file` is the phone's RoomPlan JSON, unchanged.
  // Use the room id or a file digest to deduplicate retries from the phone.
  scans: defineTable({ userId: v.id('users'), room: v.string(), name: v.string(), file: v.id('_storage') })
    .index('by_user', ['userId'])
    .index('by_user_room', ['userId', 'room']),
  // The one phone that may upload scans for a user. Only a hash of its key is kept.
  // `connectedAt` is set when the phone first uses the key.
  scanners: defineTable({ userId: v.id('users'), keyHash: v.string(), connectedAt: v.optional(v.number()) })
    .index('by_user', ['userId'])
    .index('by_key', ['keyHash']),
})

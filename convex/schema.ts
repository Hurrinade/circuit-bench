import { defineSchema, defineTable } from 'convex/server'
import { v, type Infer } from 'convex/values'

const point = { x: v.number(), y: v.number() }

/** A saved flat plan, matching `Plan` in src/plan/model.ts. */
export const vPlan = v.object({
  layout: v.object({
    rooms: v.array(v.object({ ...point, id: v.string(), name: v.string(), w: v.number(), h: v.number() })),
    devices: v.array(v.object({
      ...point,
      id: v.string(),
      kind: v.union(v.literal('supply'), v.literal('lamp'), v.literal('switch'), v.literal('outlet')),
      label: v.string(),
    })),
    cables: v.array(v.object({ id: v.string(), from: v.string(), to: v.string() })),
  }),
  // Box wiring by device id, then wire id.
  boxes: v.record(v.string(), v.record(v.string(), v.object({ terminal: v.string(), entry: v.number(), clamped: v.boolean() }))),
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
})

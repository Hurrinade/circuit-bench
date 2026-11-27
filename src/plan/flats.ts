import { useConvexAuth, useQuery } from 'convex/react'
import type { FunctionReturnType } from 'convex/server'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'

/** A flat as the sidebar lists it: id, name and last save, no plan. */
export type Flat = FunctionReturnType<typeof api.plans.list>[number]

/** The planner screen. `planId` is the flat picked in the sidebar; null means the browser's flat, or the account's newest. */
export type FlatView = { screen: 'plan'; planId: Id<'plans'> | null }

/** Name of an account's first flat and of the browser's only one. */
export const firstFlatName = 'My flat'

/** The signed-in user's flats, newest first: undefined while loading, null when signed out. */
export function useFlats() {
  const { isLoading, isAuthenticated } = useConvexAuth()
  const flats = useQuery(api.plans.list, isAuthenticated ? {} : 'skip')
  if (isLoading) return undefined
  return isAuthenticated ? flats : null
}

/** The flat the planner shows for a picked id: that one, or the newest when it is gone or none was picked. */
export function openFlat(flats: readonly Flat[], planId: Id<'plans'> | null): Flat | undefined {
  return flats.find((flat) => flat._id === planId) ?? flats[0]
}

/** "My flat" for the first, then "Flat N" numbered past both the count and every existing "Flat N". */
export function nextFlatName(flats: readonly Flat[]) {
  if (flats.length === 0) return firstFlatName
  const numbers = flats.map((flat) => Number(/^Flat (\d+)$/.exec(flat.name)?.[1] ?? 0))
  return `Flat ${Math.max(flats.length, ...numbers) + 1}`
}

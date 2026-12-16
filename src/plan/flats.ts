import { useConvexAuth, useMutation, useQuery } from 'convex/react'
import type { FunctionReturnType } from 'convex/server'
import { useState } from 'react'
import { api } from '../../convex/_generated/api'
import { firstLocalId } from './model'

type LocalPlace = { _id: string; name: string; local: true }
export type Flat = LocalPlace | (FunctionReturnType<typeof api.plans.list>[number] & { local?: false })
export type FlatView = { screen: 'plan'; planId: string | null }
export const firstFlatName = 'My house'
const directory = 'circuit-bench:places'

export function localPlaces(): LocalPlace[] {
  const saved = localStorage.getItem(directory)
  if (saved === null) return [{ _id: firstLocalId, name: firstFlatName, local: true }]
  const list: unknown = JSON.parse(saved)
  if (!Array.isArray(list) || !list.every((item: unknown): item is LocalPlace =>
    !!item && typeof item === 'object' && 'local' in item && item.local === true &&
    '_id' in item && typeof item._id === 'string' && item._id.startsWith(firstLocalId) &&
    'name' in item && typeof item.name === 'string')) throw new Error('Unreadable place list')
  return list
}

/** The local index only stores names. Each place has its own plan key. */
export function usePlaces() {
  const { isLoading, isAuthenticated } = useConvexAuth()
  const account = useQuery(api.plans.list, isAuthenticated ? {} : 'skip')
  const create = useMutation(api.plans.create)
  const remove = useMutation(api.plans.remove)
  const rename = useMutation(api.plans.rename)
  const [local, setLocal] = useState(() => {
    try { return localPlaces() } catch { return null }
  })
  const list: Flat[] | undefined | null = isLoading ? undefined : isAuthenticated ? account : local

  function update(next: LocalPlace[]) {
    localStorage.setItem(directory, JSON.stringify(next))
    setLocal(next)
  }

  return {
    list,
    async create(name: string) {
      if (isAuthenticated) return create({ name })
      const _id = firstLocalId + ':' + crypto.randomUUID()
      update([{ _id, name, local: true }, ...localPlaces()])
      return _id
    },
    async rename(place: Flat, name: string) {
      if (!place.local) return rename({ id: place._id, name })
      update(localPlaces().map(p => p._id === place._id ? { ...p, name } : p))
    },
    async remove(place: Flat) {
      if (!place.local) return remove({ id: place._id })
      update(localPlaces().filter(p => p._id !== place._id))
      localStorage.removeItem(place._id)
    },
  }
}

export type Places = ReturnType<typeof usePlaces>

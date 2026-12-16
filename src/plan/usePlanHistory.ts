import { useRef, useState } from 'react'
import { asPlan, floorsOf, type Floor, type Plan } from './model'

type Snapshot = { floors: Floor[]; active: string }

/** Capture entire edits including box/board wiring and floor changes. */
export function usePlanHistory(initial: Plan, onSave: (plan: Plan) => Promise<void>) {
  const [current, setCurrent] = useState<Snapshot>(() => ({ floors: floorsOf(initial), active: 'ground' }))
  const [past, setPast] = useState<Snapshot[]>([])
  const [future, setFuture] = useState<Snapshot[]>([])
  const [status, setStatus] = useState<'saving' | 'saved' | 'failed'>('saved')
  const revision = useRef(0)

  async function persist(next: Snapshot) {
    const id = ++revision.current
    setStatus('saving')
    try {
      await onSave(asPlan(next.floors))
      if (revision.current === id) setStatus('saved')
    } catch {
      if (revision.current === id) setStatus('failed')
    }
  }

  function commit(next: Snapshot) {
    setPast([...past.slice(-49), current])
    setFuture([])
    setCurrent(next)
    void persist(next)
  }

  function travel(undo: boolean) {
    const next = (undo ? past : future).at(-1)
    if (!next) return
    setPast(undo ? past.slice(0, -1) : [...past, current])
    setFuture(undo ? [...future, current] : future.slice(0, -1))
    setCurrent(next)
    void persist(next)
  }

  return {
    ...current, status, commit, travel,
    canUndo: !!past.length, canRedo: !!future.length,
    retry: () => persist(current),
    select: (active: string) => setCurrent({ ...current, active }),
  }
}

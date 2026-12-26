import { createContext } from 'react'
import type { Wiring } from './cables'

// Both the elevation and the floor editor can open a cable in the same box.
export const WiringContext = createContext<{
  wiring: Wiring
  save: (next: Wiring) => void
  openBoard: () => void
} | null>(null)

import type { Readout } from '../outlet/lesson'
import { cores, wireId } from './box'
import type { Device, Plan } from './model'

// Traces the plan like a real installation. Every terminal is a node; a cable core joins the
// terminals its two ends are clamped into, a connector joins all its entries, and a switch joins
// L to 2 when on and L to 1 when off. Nothing here knows the "right" wiring: lamps and outlets
// only work if the supply actually reaches them.

export type DeviceState =
  | { kind: 'switch'; on: boolean }
  | { kind: 'lamp'; lit: boolean; earthed: boolean }
  | { kind: 'outlet'; readout: Readout }

export type CircuitResult = {
  /** Why the breaker or RCD trips, if it does. */
  trip: string | null
  states: Partial<Record<string, DeviceState>>
}

/** Union-find over node names. */
function nodes() {
  const parent = new Map<string, string>()
  const find = (node: string): string => {
    const up = parent.get(node)
    if (up === undefined || up === node) return node
    const root = find(up)
    parent.set(node, root)
    return root
  }
  const join = (a: string, b: string) => {
    const rootA = find(a)
    const rootB = find(b)
    if (rootA !== rootB) parent.set(rootA, rootB)
  }
  return { find, join }
}

const node = (device: Device, terminal: string) => `${device.id}/${terminal}`

/** Runs the plan with the given switch positions (`on` by switch id). */
export function runCircuit({ layout, boxes }: Plan, on: Partial<Record<string, boolean>>): CircuitResult {
  const { find, join } = nodes()
  const devices = new Map(layout.devices.map((device) => [device.id, device]))

  /** The node a cable core lands on at one end, or null while it is loose or unclamped. */
  function end(device: Device, wire: string) {
    if (device.kind === 'supply') return node(device, wire.slice(wire.indexOf(':') + 1))
    const connection = boxes[device.id]?.[wire]
    return connection?.clamped ? node(device, connection.terminal) : null
  }

  for (const cable of layout.cables) {
    const from = devices.get(cable.from)
    const to = devices.get(cable.to)
    if (!from || !to) continue
    for (const { core } of cores) {
      const a = end(from, wireId(cable.id, core))
      const b = end(to, wireId(cable.id, core))
      if (a && b) join(a, b)
    }
  }
  for (const device of layout.devices) {
    if (device.kind === 'switch') join(node(device, 'L'), node(device, on[device.id] ? '2' : '1'))
  }

  // Each supply is its own source; the first one is enough for now.
  const supply = layout.devices.find((device) => device.kind === 'supply')
  if (!supply) return { trip: null, states: {} }
  const line = find(node(supply, 'L'))
  const neutral = find(node(supply, 'N'))
  const earth = find(node(supply, 'PE'))

  if (line === neutral) return { trip: 'Breaker tripped: line touches neutral somewhere.', states: {} }
  if (line === earth) return { trip: 'Breaker tripped: line touches earth somewhere.', states: {} }
  if (neutral === earth) return { trip: 'RCD tripped: neutral touches earth somewhere.', states: {} }

  const states: CircuitResult['states'] = {}
  for (const device of layout.devices) {
    if (device.kind === 'switch') states[device.id] = { kind: 'switch', on: Boolean(on[device.id]) }
    if (device.kind === 'lamp') {
      const a = find(node(device, 'lamp-L'))
      const b = find(node(device, 'lamp-N'))
      const lit = (a === line && b === neutral) || (a === neutral && b === line)
      states[device.id] = { kind: 'lamp', lit, earthed: find(node(device, 'lamp-PE')) === earth }
    }
    if (device.kind === 'outlet') {
      const l = find(node(device, 'L'))
      const n = find(node(device, 'N'))
      const pe = find(node(device, 'PE'))
      // Same order as the plug-in tester: polarity first, then line, neutral, earth.
      const text = l === neutral || n === line ? 'MISWIRED'
        : l !== line ? 'NO L'
          : n !== neutral ? 'NO N'
            : pe !== earth ? 'NO PE'
              : 'OK'
      states[device.id] = { kind: 'outlet', readout: { text, ok: text === 'OK' } }
    }
  }
  return { trip: null, states }
}

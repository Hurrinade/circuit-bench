import { boardNetwork, connect, isFed, readOutlet, seatNode, settle, sideOf, type Link, type Load, type Net, type Supply } from '../board/circuit'
import type { Readout } from '../outlet/lesson'
import { cores, wireId } from './box'
import type { Device, Plan } from './model'

// Traces the plan like a real installation. Every terminal is a node; a cable core joins the
// terminals its two ends are clamped into, a connector joins all its entries, and a switch joins
// L to 2 when on and L to 1 when off. Once the supply has a board, power comes from the grid
// through its modules and their protection (see board/circuit.ts); before that the supply's
// cables come connected. Nothing here knows the "right" wiring: lamps and outlets only work if
// the supply actually reaches them.

export type DeviceState =
  | { kind: 'switch'; on: boolean }
  | { kind: 'lamp'; lit: boolean; earthed: boolean }
  | { kind: 'outlet'; readout: Readout }

export type CircuitResult = {
  /** Set when a fault takes the whole supply out. */
  blown: string | null
  /** Board modules that tripped, with why. */
  tripped: { id: string; message: string }[]
  fed?: string[]
  network?: { net: Net; supply: Supply }
  states: Partial<Record<string, DeviceState>>
}

export const boxNode = (device: Device, terminal: string) => `${device.id}/${terminal}`

/**
 * Runs the plan with the given positions (`on` by id): room switches are off until set,
 * board modules are on until set.
 */
export function runCircuit({ layout, boxes, board }: Plan, on: Partial<Record<string, boolean>>): CircuitResult {
  const supplyDevice = layout.devices.find((device) => device.kind === 'supply')
  if (!supplyDevice) return { blown: null, tripped: [], states: {} }
  const inside = board ? boardNetwork(board, (module) => on[module.id] ?? true) : null
  const links: Link[] = [...inside?.links ?? []]

  links.push(...fieldLinks({ layout, boxes, board }, on))

  const supply: Supply = inside?.supply ?? { lines: [boxNode(supplyDevice, 'L')], neutral: boxNode(supplyDevice, 'N'), earth: boxNode(supplyDevice, 'PE') }
  // Lamps draw current; outlets count too, as if the plug-in tester were in them.
  const loads = layout.devices.flatMap((device): Load[] => {
    if (device.kind === 'lamp') return [{ label: device.label, a: boxNode(device, 'lamp-L'), b: boxNode(device, 'lamp-N') }]
    if (device.kind === 'outlet') return [{ label: device.label, a: boxNode(device, 'L'), b: boxNode(device, 'N') }]
    return []
  })
  const { net, tripped, blown } = settle({ links, gear: inside?.gear ?? [], supply, loads })
  if (blown) return { blown, tripped, states: {} }

  const states: CircuitResult['states'] = {}
  for (const device of layout.devices) {
    if (device.kind === 'switch') states[device.id] = { kind: 'switch', on: Boolean(on[device.id]) }
    if (device.kind === 'lamp') {
      const a = sideOf(net, supply, boxNode(device, 'lamp-L'))
      const b = sideOf(net, supply, boxNode(device, 'lamp-N'))
      const lit = (a === 'line' && b === 'neutral') || (a === 'neutral' && b === 'line')
      states[device.id] = { kind: 'lamp', lit, earthed: sideOf(net, supply, boxNode(device, 'lamp-PE')) === 'earth' }
    }
    if (device.kind === 'outlet') {
      states[device.id] = { kind: 'outlet', readout: readOutlet(net, supply, boxNode(device, 'L'), boxNode(device, 'N'), boxNode(device, 'PE')) }
    }
  }
  const fed = board?.modules.filter(m => isFed(net, supply, m)).map(m => m.id)
  return { blown, tripped, states, fed, network: { net, supply } }
}

export function fieldLinks({ layout, boxes, board }: Plan, on: Partial<Record<string, boolean>>) {
  const links: Link[] = []
  const devices = new Map(layout.devices.map(device => [device.id, device]))
  /** The node a cable core lands on at one end, or null while it is loose or unclamped. */
  function end(device: Device, wire: string) {
    if (device.kind === 'supply') return board ? seatNode(board, wire) : boxNode(device, wire.slice(wire.indexOf(':') + 1))
    const connection = boxes[device.id]?.[wire]
    return connection?.clamped ? boxNode(device, connection.terminal) : null
  }

  for (const cable of layout.cables) {
    const from = devices.get(cable.from)
    const to = devices.get(cable.to)
    if (!from || !to) continue
    for (const { core } of cores) {
      const wire = wireId(cable.id, core)
      const a = end(from, wire)
      const b = end(to, wire)
      if (a) links.push([a, wire])
      if (b) links.push([b, wire])
    }
  }
  for (const device of layout.devices) {
    if (device.kind === 'switch') links.push([boxNode(device, 'L'), boxNode(device, on[device.id] ? '2' : '1')])
  }

  return links
}

/** Follow the output side even after a trip, without bridging back through the
 * breaker to every other circuit on its input bus. */
export function traceModule(plan: Plan, on: Partial<Record<string, boolean>>, id: string) {
  const { board } = plan
  if (!board) return []
  const { links, gear } = boardNetwork(board, module => module.id === id || (on[module.id] ?? true))
  const source = gear.find(g => g.id === id)
  if (!source) return []
  // Once outside the cabinet, stop at each returning terminal. A short onto
  // neutral must not send the trace back through the shared N bar.
  const inside = connect([...links, ...gear.flatMap(g => g === source ? [] : g.poles)])
  const outside = connect(fieldLinks(plan, on))
  const outputs = Object.keys(board.seats).filter(wire => {
    const node = seatNode(board, wire)
    return node && source.poles.some(([, output]) => inside.same(output, node))
  })
  return plan.layout.cables.filter(c => cores.some(({ core }) =>
    outputs.some(output => outside.same(output, wireId(c.id, core)))))
}

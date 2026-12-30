import { boardNetwork, boardNode, connect, type Net, type Supply } from '../board/circuit'
import { terminalsOf, type Board } from '../board/model'
import { hardware, hasBox } from '../plan/box'
import { boxNode, fieldLinks } from '../plan/circuit'
import type { Device, Plan } from '../plan/model'

export type Lead = 'red' | 'black'
export const leads = ['red', 'black'] as const
export type Contact = {
  node: string
  device: string
  group: string
  label: string
  marking: string
}

export function contactsFor(device: Device, board?: Board): Contact[] {
  const contact = (id: string, marking: string, group: string, label: string): Contact => ({
    node: device.kind === 'supply' ? boardNode(id) : boxNode(device, id), device: device.id, group, marking, label,
  })
  if (hasBox(device)) return hardware[device.kind].terminals.map(t => {
    const marking = t.id.replace(/^lamp-/, '')
    return contact(t.id, marking, device.id, device.label + ' · ' + marking)
  })
  if (!board) return []
  return terminalsOf(board).flatMap(({ id, part, label }) => {
    // All holes in a given bar share one node in the board model.
    if (part.kind === 'bar') return part.hole ? [] : [contact(id, label, 'bars', device.label + ' · ' + label)]
    const side = part.side === 'top' ? 'in' : 'out'
    return [contact(id, label, part.module.id, part.module.label + ' · ' + label + ' ' + side)]
  })
}

/** With the grid off, follow the physical contacts without simulating trips or loads. */
export function continuityNet(plan: Plan, on: Partial<Record<string, boolean>>) {
  const links = fieldLinks(plan, on)
  if (plan.board) {
    const inside = boardNetwork(plan.board, m => on[m.id] ?? true)
    links.push(...inside.links, ...inside.gear.flatMap(g => g.poles))
  }
  return connect(links)
}

/** Ideal nominal readings only. Two floating points have no known voltage
 * difference unless the wiring directly connects them. */
export function acVolts({ net, supply }: { net: Net; supply: Supply }, a: string, b: string) {
  if (net.same(a, b)) return 0
  function phase(point: string) {
    if (net.same(point, supply.neutral) || net.same(point, supply.earth)) return 0
    const index = supply.lines.findIndex(line => net.same(point, line))
    return index < 0 ? undefined : index + 1
  }
  const left = phase(a)
  const right = phase(b)
  if (left === undefined || right === undefined) return 'Floating'
  if (left === right) return 0
  return left && right ? 400 : 230
}

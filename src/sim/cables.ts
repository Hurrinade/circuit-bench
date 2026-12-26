import { connect, type Link } from '../board/circuit'
import type { Connections } from '../bench/wiring'
import { cores, wireId } from '../plan/box'
import { terminalsOf, type Board } from '../board/model'
import type { Device, Layout } from '../plan/model'
import { channelPath, pathLength, type Channel } from './cuts'
import type { Wall } from './model'

export type Wiring = { channels: Channel[]; devices: Device[]; board?: Board }
export type Cable = NonNullable<Channel['cable']>
export type End = 'from' | 'to'
export const ends = ['from', 'to'] as const
export const sections = [1.5, 2.5] as const
// Outside diameters are simulator dimensions, in metres.
export const diameter = { 1.5: 0.009, 2.5: 0.011 }

export function runLength(wall: Wall, channel: Channel, cable: Cable) {
  const route = channelPath(wall, channel)
  return route ? pathLength(route.points) + cable.from.tail + cable.to.tail : 0
}

export function installError(wall: Wall | Wiring, channel: Channel, cable: Cable) {
  if (channel.cable) return 'This channel already holds a cable.'
  if (diameter[cable.section] > Math.min(channel.width, channel.depth)) return 'Cable too large for this channel.'
  for (const end of ends) {
    const { tail } = cable[end]
    if (!(Number.isFinite(tail) && tail > 0)) return 'Enter a positive tail length at both ends.'
    const id = channel[end]
    const count = wall.channels?.filter(c => c.cable && (c.from === id || c.to === id)).length ?? 0
    const device = 'devices' in wall ? wall.devices.find(d => d.id === id) : wall.mounts?.find(m => m.id === id)
    if (device?.kind !== 'supply' && count >= 3) return (device?.label ?? 'Box') + ' already holds three cables.'
  }
}

export function withCable<T extends Wall | Wiring>(wall: T, channel: Channel, cable?: Cable): T {
  const channels = wall.channels?.map(c => {
    if (c.id !== channel.id) return c
    const { cable: previous, ...cut } = c
    return cable ? { ...cut, cable } : cut
  })
  return { ...wall, channels }
}

function endAt(c: Channel, id: string) {
  return c.from === id ? 'from' : c.to === id ? 'to' : undefined
}

/** Present stripped ends to the existing wiring bench without copying them into Plan. */
export function boxAt(wall: Wall | Wiring, id: string) {
  const devices = 'devices' in wall ? wall.devices : (wall.mounts ?? []).map(m => ({ ...m, x: m.offset, y: m.height }))
  const connections: Connections<string, string> = {}
  const cables = (wall.channels ?? []).filter(c => {
    const end = endAt(c, id)
    if (!end || !c.cable?.[end].stripped) return false
    for (const { core } of cores) {
      const seat = c.cable[end].seats[core]
      if (seat) connections[wireId(c.id, core)] = seat
    }
    return true
  })
  const layout: Layout = { devices, rooms: [], cables }
  return { layout, connections, device: devices.find(m => m.id === id) }
}

/** A terminal clamp can lock wires from several cables in a single undo step. */
export function wireBox<T extends Wall | Wiring>(wall: T, id: string, connections: Connections<string, string>): T {
  const channels = wall.channels?.map(c => {
    const end = endAt(c, id)
    if (!end || !c.cable?.[end].stripped) return c
    const seats: Cable[End]['seats'] = {}
    for (const { core } of cores) {
      const seat = connections[wireId(c.id, core)]
      if (seat) seats[core] = seat
    }
    return { ...c, cable: { ...c.cable, [end]: { ...c.cable[end], seats } } }
  })
  return { ...wall, channels }
}

export function endSeat(wall: Wall | Wiring, channel: Channel, end: End, core: typeof cores[number]['core']) {
  if (!channel.cable?.[end].stripped) return
  if ('devices' in wall && wall.board && wall.devices.some(d => d.kind === 'supply' && d.id === channel[end])) {
    const seat = wall.board.seats[wireId(channel.id, core)]
    return seat && { ...seat, clamped: wall.board.tight.includes(seat.terminal) }
  }
  return channel.cable[end].seats[core]
}

export function terminalLabel(wiring: Wiring, terminal: string) {
  const part = wiring.board && terminalsOf(wiring.board).find(t => t.id === terminal)
  return part?.part.kind === 'module' ? part.part.module.label + ' · ' + part.label : terminal
}

/** Passive terminal-to-terminal test. Include shared clamps on other runs when
 * checking for bridges. An open end is never rescued by a path via another cable. */
export function continuity(wall: Wall | Wiring, channel: Channel) {
  const links: Link[] = []
  for (const c of wall.channels ?? []) {
    if (!c.cable) continue
    for (const end of ends) {
      const box = c.cable[end]
      if (!box.stripped) continue
      for (const { core } of cores) {
        const seat = endSeat(wall, c, end, core)
        if (seat?.clamped) links.push([wireId(c.id, core), c[end] + '/' + seat.terminal])
      }
    }
  }
  const net = connect(links)
  return cores.map(({ core, name }) => {
    const bridge = cores.find(other => other.core !== core &&
      net.same(wireId(channel.id, core), wireId(channel.id, other.core)))
    const closed = ends.every(end => endSeat(wall, channel, end, core)?.clamped)
    return { core, name, bridge: bridge?.core, closed }
  })
}

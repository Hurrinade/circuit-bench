import type { Readout } from '../outlet/lesson'
import { coreId, gridCores, jumperEnds, specOf, terminalId, terminalsOf, type Board, type Core, type ModuleKind, type RailModule } from './model'

// Runs an installation like the real thing. Terminals are nodes; anything that conducts joins two
// of them. Switchgear that is on joins each pole's input to its output. Then, like the real board:
// a short trips the breaker feeding it, current leaking to earth or returning past an RCD trips
// that RCD, and a short no breaker can clear blows the main fuse.

/** Two nodes joined by a conductor. */
export type Link = readonly [string, string]
/** A module that is switched on: each pole joins its input to its output. */
export type Gear = { id: string; label: string; kind: ModuleKind; poles: readonly Link[] }
/** Where the supply's conductors arrive. */
export type Supply = { lines: readonly string[]; neutral: string; earth: string }
/** Something that draws current while `a` and `b` sit on different supply conductors. */
export type Load = { label: string; a: string; b: string }
export type Network = { links: readonly Link[]; gear: readonly Gear[]; supply: Supply; loads: readonly Load[] }

export type Net = { same: (a: string, b: string) => boolean }
export type Settled = {
  net: Net
  /** Modules that tripped, with why; switch them off. */
  tripped: { id: string; message: string }[]
  /** Set when a fault sits where no module can clear it, so the whole supply goes. */
  blown: string | null
}

/** Union-find over node names. */
export function connect(links: readonly Link[]): Net {
  const parent = new Map<string, string>()
  const find = (node: string): string => {
    const up = parent.get(node)
    if (up === undefined || up === node) return node
    const root = find(up)
    parent.set(node, root)
    return root
  }
  for (const [a, b] of links) {
    const rootA = find(a)
    const rootB = find(b)
    if (rootA !== rootB) parent.set(rootA, rootB)
  }
  return { same: (a, b) => find(a) === find(b) }
}

/** Which supply conductor a node is on: 'line', 'neutral', 'earth' or null. */
export function sideOf(net: Net, supply: Supply, node: string) {
  if (supply.lines.some((line) => net.same(node, line))) return 'line'
  if (net.same(node, supply.neutral)) return 'neutral'
  if (net.same(node, supply.earth)) return 'earth'
  return null
}

/** The supply conductors as named pairs, for fault messages. */
function conductors({ lines, neutral, earth }: Supply) {
  return [
    ...lines.map((node, index) => ({ node, name: lines.length > 1 ? `L${index + 1}` : 'line' })),
    { node: neutral, name: 'neutral' },
    { node: earth, name: 'earth' },
  ]
}

/** The first two supply conductors that touch, if any. */
function findFault(net: Net, supply: Supply) {
  const all = conductors(supply)
  for (const [index, a] of all.entries()) {
    for (const b of all.slice(index + 1)) {
      if (net.same(a.node, b.node)) return { a: a.node, b: b.node, leak: a.name === 'neutral' && b.name === 'earth', text: `${a.name} touches ${b.name}` }
    }
  }
  return null
}

/** Switches the network on and lets protection act until nothing else trips. */
export function settle({ links, gear, supply, loads }: Network): Settled {
  const open = new Set<string>()
  const tripped: Settled['tripped'] = []
  const build = (extra?: string) => connect([...links, ...gear.filter(({ id }) => !open.has(id) && id !== extra).flatMap(({ poles }) => poles)])

  for (;;) {
    const net = build()
    const fault = findFault(net, supply)
    if (fault) {
      // Breakers catch shorts; RCDs catch current going to earth.
      const order: ModuleKind[] = fault.leak ? ['rcd'] : fault.text.includes('earth') ? ['breaker', 'rcd'] : ['breaker']
      const clears = order.flatMap((kind) => gear.filter((item) => item.kind === kind && !open.has(item.id)))
        .find(({ id }) => !build(id).same(fault.a, fault.b))
      if (!clears) {
        const where = fault.leak ? 'with no RCD in its way' : 'ahead of every breaker'
        return { net, tripped, blown: `Main fuse blew: ${fault.text} ${where}.` }
      }
      open.add(clears.id)
      tripped.push({ id: clears.id, message: `${clears.label} tripped: ${fault.text}.` })
      continue
    }

    // An RCD trips when a load's current goes out through it but comes back another way.
    const rcds = gear.filter((item) => item.kind === 'rcd' && !open.has(item.id))
    const leak = loads.flatMap((load) => {
      const a = sideOf(net, supply, load.a)
      const b = sideOf(net, supply, load.b)
      if (!a || !b || (a !== 'line' && b !== 'line') || net.same(load.a, load.b)) return []
      return rcds.flatMap((rcd) => {
        const without = build(rcd.id)
        const throughA = sideOf(without, supply, load.a) !== a
        const throughB = sideOf(without, supply, load.b) !== b
        return throughA === throughB ? [] : [{ rcd, load }]
      })
    })[0]
    if (!leak) return { net, tripped, blown: null }
    open.add(leak.rcd.id)
    tripped.push({ id: leak.rcd.id, message: `${leak.rcd.label} tripped: ${leak.load.label} sends current back past it.` })
  }
}

/** What a plug-in tester reads across these nodes, in the tester's order: polarity, line, neutral, earth. */
export function readOutlet(net: Net, supply: Supply, l: string, n: string, pe: string): Readout {
  const text = sideOf(net, supply, l) === 'neutral' || sideOf(net, supply, n) === 'line' ? 'MISWIRED'
    : sideOf(net, supply, l) !== 'line' ? 'NO L'
      : sideOf(net, supply, n) !== 'neutral' ? 'NO N'
        : sideOf(net, supply, pe) !== 'earth' ? 'NO PE'
          : 'OK'
  return { text, ok: text === 'OK' }
}

export const boardNode = (terminal: string) => `board/${terminal}`
export const gridNode = (core: Core) => `grid/${core}`

/** The node a wire end touches: its terminal once the screw is tight, else nothing. */
export function seatNode(board: Board, wire: string) {
  const seat = board.seats[wire]
  return seat && board.tight.includes(seat.terminal) ? boardNode(seat.terminal) : null
}

/**
 * Everything inside a board as a network part: grid cores, jumpers, comb bars and bars as links,
 * and the modules that `isOn` as gear. Circuit cables are the caller's; join them with `seatNode`.
 */
export function boardNetwork(board: Board, isOn: (module: RailModule) => boolean) {
  const links: Link[] = []
  const cores = gridCores[board.phases]
  for (const core of cores) {
    const at = seatNode(board, coreId('grid', core))
    if (at) links.push([gridNode(core), at])
  }
  for (const jumper of board.jumpers) {
    const [a, b] = jumperEnds(jumper.id).map((end) => seatNode(board, end))
    if (a && b) links.push([a, b])
  }
  for (const comb of board.combs) {
    const pins = comb.modules.map((id) => terminalId(id, 'top', 0)).filter((terminal) => board.tight.includes(terminal)).map(boardNode)
    for (const pin of pins.slice(1)) links.push([pins[0], pin])
  }
  for (const { id, part } of terminalsOf(board)) {
    if (part.kind === 'bar') links.push([boardNode(id), `board/${part.bar}-bar`])
  }
  const gear = board.modules.filter(isOn).map((module): Gear => ({
    id: module.id,
    label: module.label,
    kind: specOf(module).kind,
    poles: specOf(module).top.map((_, pole) => [boardNode(terminalId(module.id, 'top', pole)), boardNode(terminalId(module.id, 'bottom', pole))]),
  }))
  const supply: Supply = { lines: cores.filter((core) => core !== 'N' && core !== 'PE').map(gridNode), neutral: gridNode('N'), earth: gridNode('PE') }
  return { links, gear, supply }
}

/** Whether a module has a live line on its inputs, so its test button can do something. */
export function isFed(net: Net, supply: Supply, module: RailModule) {
  return specOf(module).top.some((_, pole) => sideOf(net, supply, boardNode(terminalId(module.id, 'top', pole))) === 'line')
}

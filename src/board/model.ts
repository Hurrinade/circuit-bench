import type { Infer } from 'convex/values'
import type { vBoard } from '../../convex/schema'

// A distribution board: one DIN rail of modules, an N bar and a PE bar. The grid cable enters
// at the top, circuit cables at the bottom; jumpers and comb bars join terminals inside.
// Every edit below is a pure function that returns the next board, or a message saying why not.

export type Board = Infer<typeof vBoard>
export type Phases = Board['phases']
export type RailModule = Board['modules'][number]
export type ModuleType = RailModule['type']
export type Core = Board['jumpers'][number]['core']
export type ModuleKind = 'main' | 'rcd' | 'breaker'

type ModuleSpec = {
  kind: ModuleKind
  name: string
  rating: string
  /** Terminal markings per pole: inputs on top, outputs below. */
  top: readonly string[]
  bottom: readonly string[]
  /** Boards that offer it. */
  phases: readonly Phases[]
}

const fourPoles = ['L1', 'L2', 'L3', 'N'] as const

export const moduleTypes = {
  main2: { kind: 'main', name: 'Main switch', rating: '40 A', top: ['L', 'N'], bottom: ['L', 'N'], phases: [1] },
  main4: { kind: 'main', name: 'Main switch', rating: '40 A', top: fourPoles, bottom: fourPoles, phases: [3] },
  rcd2: { kind: 'rcd', name: 'RCD', rating: '30 mA', top: ['L', 'N'], bottom: ['L', 'N'], phases: [1, 3] },
  rcd4: { kind: 'rcd', name: 'RCD', rating: '30 mA', top: fourPoles, bottom: fourPoles, phases: [3] },
  b10: { kind: 'breaker', name: 'Breaker', rating: 'B10', top: ['1'], bottom: ['2'], phases: [1, 3] },
  b16: { kind: 'breaker', name: 'Breaker', rating: 'B16', top: ['1'], bottom: ['2'], phases: [1, 3] },
  c16: { kind: 'breaker', name: 'Breaker', rating: 'C16', top: ['1'], bottom: ['2'], phases: [1, 3] },
  c16x3: { kind: 'breaker', name: 'Breaker 3P', rating: 'C16', top: ['1', '3', '5'], bottom: ['2', '4', '6'], phases: [3] },
} as const satisfies Record<ModuleType, ModuleSpec>

/** Every module type, in the order the Module menu lists them. */
export const moduleTypeList = ['main2', 'main4', 'rcd2', 'rcd4', 'b10', 'b16', 'c16', 'c16x3'] as const satisfies readonly ModuleType[]

/** Module widths (18 mm each) the rail holds. */
export const railUnits = 18
/** Holes in each of the N and PE bars. */
export const barHoles = 14

const labelPrefix = { main: 'Q', rcd: 'FI', breaker: 'F' } satisfies Record<ModuleKind, string>

export const specOf = (module: RailModule): ModuleSpec => moduleTypes[module.type]
export const poleCount = (type: ModuleType) => moduleTypes[type].top.length

/** Conductors of the grid feed: one line or three, then N and PE. */
export const gridCores = { 1: ['L', 'N', 'PE'], 3: ['L1', 'L2', 'L3', 'N', 'PE'] } as const satisfies Record<Phases, readonly Core[]>

/** Insulation colours: brown, black and grey lines, blue neutral, green-yellow earth. */
export const coreLook: Record<Core, { name: string; color: string; stripe?: string }> = {
  L: { name: 'Line', color: '#78452b' },
  L1: { name: 'L1', color: '#78452b' },
  L2: { name: 'L2', color: '#2c2f33' },
  L3: { name: 'L3', color: '#8d949b' },
  N: { name: 'Neutral', color: '#1769b7' },
  PE: { name: 'Earth', color: '#457b44', stripe: '#c7c049' },
}

/** A cable entering the board: the grid feed from the top, circuits from the bottom. */
export type BoardCable = { id: string; label: string; cores: readonly Core[] }

export const gridCable = (phases: Phases): BoardCable => ({ id: 'grid', label: 'Grid', cores: gridCores[phases] })

/** Id of one conductor of a cable; matches `wireId` in the planner. */
export const coreId = (cableId: string, core: Core) => `${cableId}:${core}`
export const jumperEnds = (jumperId: string): readonly [string, string] => [`${jumperId}:a`, `${jumperId}:b`]

export type Terminal = {
  id: string
  label: string
  /** How many wires fit; a comb pin takes one place. */
  entries: number
  part: { kind: 'module'; module: RailModule; side: 'top' | 'bottom'; pole: number } | { kind: 'bar'; bar: 'N' | 'PE'; hole: number }
}

export const terminalId = (moduleId: string, side: 'top' | 'bottom', pole: number) => `${moduleId}.${side === 'top' ? 't' : 'b'}${pole}`

/** Every terminal on the board: each module's poles, top and bottom, then the bar holes. */
export function terminalsOf(board: Board): Terminal[] {
  const modules = board.modules.flatMap((module) => (['top', 'bottom'] as const).flatMap((side) =>
    specOf(module)[side].map((label, pole): Terminal => ({ id: terminalId(module.id, side, pole), label, entries: 2, part: { kind: 'module', module, side, pole } }))))
  const bars = (['N', 'PE'] as const).flatMap((bar) => Array.from({ length: barHoles }, (_, hole): Terminal => ({
    id: `${bar}.${hole}`, label: bar, entries: 1, part: { kind: 'bar', bar, hole },
  })))
  return [...modules, ...bars]
}

/** "F3" for the next breaker: one past the highest number of that kind. */
function nextLabel(modules: readonly RailModule[], kind: ModuleKind) {
  const prefix = labelPrefix[kind]
  const numbers = modules.filter((module) => specOf(module).kind === kind).map((module) => Number(module.label.slice(prefix.length)) || 0)
  return `${prefix}${Math.max(0, ...numbers) + 1}`
}

/** A board with nothing on it but the given modules. */
export function newBoard(phases: Phases, types: readonly ModuleType[]): Board {
  const empty: Board = { phases, modules: [], jumpers: [], combs: [], seats: {}, tight: [] }
  return types.reduce((board, type) => {
    const next = addModule(board, type)
    return typeof next === 'string' ? board : next
  }, empty)
}

/** What a flat's board starts with: main switch, RCD and a few breakers. */
export const starterTypes = {
  1: ['main2', 'rcd2', 'b10', 'b16', 'b16'],
  3: ['main4', 'rcd4', 'b10', 'b16', 'b16', 'c16x3'],
} as const satisfies Record<Phases, readonly ModuleType[]>

/** Same modules, every wire out. */
export function clearWiring(board: Board): Board {
  return { ...board, jumpers: [], combs: [], seats: {}, tight: [] }
}

const isTight = (board: Board, terminal: string) => board.tight.includes(terminal)
const without = <V,>(record: Record<string, V>, keys: readonly string[]) =>
  Object.fromEntries(Object.entries(record).filter(([key]) => !keys.includes(key)))

/** The jumper a wire end belongs to, if it is one. */
export function jumperOf(board: Board, wire: string) {
  return board.jumpers.find((jumper) => jumperEnds(jumper.id).includes(wire))
}

/** Wire ids seated in a terminal. */
export function wiresIn(board: Board, terminal: string) {
  return Object.keys(board.seats).filter((wire) => board.seats[wire]?.terminal === terminal)
}

/** The comb whose pins sit in this terminal (only breaker inputs take one). */
export function combAt(board: Board, terminal: string) {
  return board.combs.find((comb) => comb.modules.some((id) => terminalId(id, 'top', 0) === terminal))
}

/** First free entry of a terminal, or null when it is full. */
function freeEntry(board: Board, terminal: Terminal) {
  const used = wiresIn(board, terminal.id).map((wire) => board.seats[wire]?.entry)
  if (used.length + (combAt(board, terminal.id) ? 1 : 0) >= terminal.entries) return null
  return Array.from({ length: terminal.entries }, (_, entry) => entry).find((entry) => !used.includes(entry)) ?? null
}

const findTerminal = (board: Board, id: string) => terminalsOf(board).find((terminal) => terminal.id === id)

/** Puts a wire end into a terminal, or moves it there. */
export function seatWire(board: Board, wire: string, target: string): Board | string {
  const current = board.seats[wire]
  if (current?.terminal === target) return board
  if (current && isTight(board, current.terminal)) return 'Loosen the screw to move this wire.'
  if (isTight(board, target)) return 'Loosen the screw to add a wire.'
  const terminal = findTerminal(board, target)
  if (!terminal) return board
  const jumper = jumperOf(board, wire)
  if (jumper && jumperEnds(jumper.id).some((end) => end !== wire && board.seats[end]?.terminal === target)) return 'Both ends in one terminal would do nothing.'
  const entry = freeEntry(board, terminal)
  if (entry === null) return 'This terminal is full.'
  return { ...board, seats: { ...board.seats, [wire]: { terminal: target, entry } } }
}

/** Pulls a wire end out. A jumper has no loose ends, so pulling one end removes it. */
export function pullWire(board: Board, wire: string): Board | string {
  const seat = board.seats[wire]
  if (!seat) return board
  if (isTight(board, seat.terminal)) return 'Loosen the screw to move this wire.'
  const jumper = jumperOf(board, wire)
  if (!jumper) return { ...board, seats: without(board.seats, [wire]) }
  const other = jumperEnds(jumper.id).find((end) => end !== wire)
  const otherSeat = other ? board.seats[other] : undefined
  if (otherSeat && isTight(board, otherSeat.terminal)) return 'Loosen the screw at the other end to take this wire out.'
  return { ...board, jumpers: board.jumpers.filter((item) => item !== jumper), seats: without(board.seats, jumperEnds(jumper.id)) }
}

export function toggleScrew(board: Board, terminal: string): Board | string {
  if (isTight(board, terminal)) return { ...board, tight: board.tight.filter((id) => id !== terminal) }
  if (wiresIn(board, terminal).length === 0 && !combAt(board, terminal)) return 'Nothing in this terminal to clamp yet.'
  return { ...board, tight: [...board.tight, terminal] }
}

/** Lays a new wire of `core` colour from one terminal to another. */
export function addJumper(board: Board, core: Core, from: string, to: string): Board | string {
  if (from === to) return board
  const id = crypto.randomUUID()
  const [a, b] = jumperEnds(id)
  const laid = { ...board, jumpers: [...board.jumpers, { id, core }] }
  const first = seatWire(laid, a, from)
  return typeof first === 'string' ? first : seatWire(first, b, to)
}

/** Places a comb bar over the inputs of the single-pole breakers from one module to another. */
export function addComb(board: Board, from: string, to: string): Board | string {
  const start = board.modules.findIndex((module) => module.id === from)
  const end = board.modules.findIndex((module) => module.id === to)
  const run = board.modules.slice(Math.min(start, end), Math.max(start, end) + 1)
  if (start < 0 || end < 0 || run.length < 2) return 'Drag the comb across at least two breakers.'
  if (run.some((module) => specOf(module).kind !== 'breaker' || poleCount(module.type) !== 1)) return 'A comb bar only links neighbouring single-pole breakers.'
  if (run.some((module) => board.combs.some((comb) => comb.modules.includes(module.id)))) return 'One of these breakers already has a comb.'
  const inputs = run.map((module) => terminalId(module.id, 'top', 0))
  if (inputs.some((terminal) => isTight(board, terminal))) return 'Loosen the input screws to slide the comb in.'
  if (inputs.some((terminal) => wiresIn(board, terminal).length >= 2)) return 'A breaker input is full; the comb needs one place.'
  return { ...board, combs: [...board.combs, { id: crypto.randomUUID(), modules: run.map((module) => module.id) }] }
}

/** Whether every comb bar still sits over neighbouring modules in this rail order. */
function combsFit(combs: Board['combs'], modules: readonly RailModule[]) {
  return combs.every((comb) => {
    const at = comb.modules.map((id) => modules.findIndex((module) => module.id === id))
    return Math.max(...at) - Math.min(...at) === at.length - 1
  })
}

const splitsComb = 'That would split a comb bar; take the comb off first.'

/** Adds a module at a place on the rail (the right end by default). */
export function addModule(board: Board, type: ModuleType, at = board.modules.length, id: string = crypto.randomUUID()): Board | string {
  const used = board.modules.reduce((sum, module) => sum + poleCount(module.type), 0)
  if (used + poleCount(type) > railUnits) return 'The rail is full.'
  const module = { id, type, label: nextLabel(board.modules, moduleTypes[type].kind) }
  const modules = board.modules.toSpliced(at, 0, module)
  return combsFit(board.combs, modules) ? { ...board, modules } : splitsComb
}

/** Slides a module to another place on the rail: `to` counts the modules left of it once it is there. Its wires come along. */
export function moveModule(board: Board, moduleId: string, to: number): Board | string {
  const module = board.modules.find((item) => item.id === moduleId)
  if (!module) return board
  const modules = board.modules.filter((item) => item !== module).toSpliced(to, 0, module)
  return combsFit(board.combs, modules) ? { ...board, modules } : splitsComb
}

/** Takes a module off the rail with everything in its terminals: cable cores fall loose, jumpers and combs on it go. */
export function removeModule(board: Board, moduleId: string): Board {
  const terminals = terminalsOf(board).filter(({ part }) => part.kind === 'module' && part.module.id === moduleId).map(({ id }) => id)
  const jumpers = board.jumpers.filter((jumper) => jumperEnds(jumper.id).some((end) => terminals.includes(board.seats[end]?.terminal ?? '')))
  const dropped = [...jumpers.flatMap((jumper) => jumperEnds(jumper.id)), ...terminals.flatMap((terminal) => wiresIn(board, terminal))]
  return {
    ...board,
    modules: board.modules.filter((module) => module.id !== moduleId),
    jumpers: board.jumpers.filter((jumper) => !jumpers.includes(jumper)),
    combs: board.combs.filter((comb) => !comb.modules.includes(moduleId)),
    seats: without(board.seats, dropped),
    tight: board.tight.filter((terminal) => !terminals.includes(terminal)),
  }
}

export function removeComb(board: Board, combId: string): Board | string {
  const comb = board.combs.find((item) => item.id === combId)
  if (comb?.modules.some((id) => isTight(board, terminalId(id, 'top', 0)))) return 'Loosen the input screws to lift the comb out.'
  return { ...board, combs: board.combs.filter((item) => item.id !== combId) }
}

/** Takes a circuit cable out: its cores leave their terminals, and screws left holding nothing open up. */
export function removeCable(board: Board, cable: BoardCable): Board {
  const seats = without(board.seats, cable.cores.map((core) => coreId(cable.id, core)))
  const held = new Set(Object.values(seats).map((seat) => seat.terminal))
  return { ...board, seats, tight: board.tight.filter((terminal) => held.has(terminal) || combAt(board, terminal)) }
}

/** The board without seats of cables no longer drawn, so their wires stop taking terminal space. */
export function forCables(board: Board, cables: readonly BoardCable[]): Board {
  const known = new Set([
    ...[gridCable(board.phases), ...cables].flatMap((cable) => cable.cores.map((core) => coreId(cable.id, core))),
    ...board.jumpers.flatMap((jumper) => jumperEnds(jumper.id)),
  ])
  return { ...board, seats: Object.fromEntries(Object.entries(board.seats).filter(([wire]) => known.has(wire))) }
}

/** How many cable conductors are seated with the screw tight, of all that enter the board. */
export function boardProgress(board: Board, cables: readonly BoardCable[]) {
  const wires = [gridCable(board.phases), ...cables].flatMap((cable) => cable.cores.map((core) => coreId(cable.id, core)))
  const done = wires.filter((wire) => {
    const seat = board.seats[wire]
    return seat !== undefined && isTight(board, seat.terminal)
  })
  return { done: done.length, total: wires.length }
}

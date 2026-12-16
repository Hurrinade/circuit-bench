import { useRef, useState, type PointerEvent } from 'react'
import { cn } from '@/lib/utils'
import { handleClasses } from './BoardFront'
import {
  addComb, addJumper, addModule, combAt, coreLook, jumperEnds, moduleTypeList, moduleTypes, moveModule, poleCount, pullWire, seatWire, specOf, terminalsOf, toggleScrew,
  type Board, type BoardCable, type Core, type ModuleType, type RailModule, type Terminal,
} from './model'
import { barWidth, barX, barY, cableLayout, entryPoint, moduleHeight, moduleXs, rail, size, terminalPort, unit, wirePath, type Point, type Port } from './layout'

/** What dragging from a terminal lays: a wire of one colour, or a comb bar. */
export type Tool = { kind: 'jumper'; core: Core } | { kind: 'comb' }
export type Selection = { kind: 'wire' | 'module' | 'comb' | 'cable'; id: string }

/** A module held over the board: a new one off the palette (with the id it will get) or one moving along the rail. */
type Held = { kind: 'new'; type: ModuleType; id: string } | { kind: 'move'; module: RailModule }

type Gesture = { startX: number; startY: number; at: Point; moved: boolean } & (
  | { kind: 'wire'; wire: string }
  | { kind: 'terminal'; terminal: Terminal }
  /** Drags on anything else scroll the view; a tap selects `tap`. */
  | { kind: 'pan'; left: number; top: number; tap: Selection | null }
  /** `grab` is where on the module it is held, from its top left corner. */
  | { kind: 'place'; held: Held; grab: Point }
)
type Placing = Extract<Gesture, { kind: 'place' }>

type BoardViewProps = {
  board: Board
  /** Circuit cables entering from below. */
  cables: readonly BoardCable[]
  tool: Tool
  selected: Selection | null
  onSelect: (selection: Selection | null) => void
  /** An edit's outcome: the next board, or why it cannot happen. */
  onEdit: (result: Board | string) => void
  /** Why the wiring cannot change right now, if it cannot. */
  locked: string | null
  /** Whether modules can be added from the palette, moved along the rail and selected to remove. */
  editableRail: boolean
  /** Whether circuit cables can be selected (to remove them). */
  editableCables: boolean
  /** Module positions, shown on their handles. */
  isOn: (module: RailModule) => boolean
}

const knob = { main: '#c8332b', rcd: '#2b62a8', breaker: '#26292d' }
const reach = 15
const chipWidths = { 1: 'w-2.5', 2: 'w-5', 3: 'w-7.5', 4: 'w-10' } as const

const heldType = (held: Held) => held.kind === 'new' ? held.type : held.module.type
const heldId = (held: Held) => held.kind === 'new' ? held.id : held.module.id

/** Where on the rail a held module would land, as the number of modules left of it, or null while it is away from the rail. */
function railSlot(board: Board, { held, at, grab }: Placing) {
  if (Math.abs(at.y - grab.y - rail.y) > moduleHeight * 0.6) return null
  const others = board.modules.filter((module) => held.kind === 'new' || module.id !== held.module.id)
  const xs = moduleXs({ ...board, modules: others })
  const center = at.x - grab.x + (poleCount(heldType(held)) * unit) / 2
  return others.filter((module) => (xs.get(module.id) ?? 0) + (poleCount(module.type) * unit) / 2 < center).length
}

/** The board with the held module dropped where it is, why it cannot go there, or null while it is away from the rail. */
function placement(board: Board, placing: Placing) {
  const slot = railSlot(board, placing)
  if (slot === null) return null
  const { held } = placing
  return held.kind === 'new' ? addModule(board, held.type, slot, held.id) : moveModule(board, held.module.id, slot)
}

/** "B16", "C16 3P", "RCD 4P": short enough for a palette chip. */
function chipLabel(type: ModuleType) {
  const spec = moduleTypes[type]
  const poles = poleCount(type)
  if (spec.kind === 'breaker') return poles > 1 ? `${spec.rating} ${poles}P` : spec.rating
  return `${spec.kind === 'main' ? 'Main' : 'RCD'} ${poles}P`
}

/**
 * A distribution board with the cover off, in 2D. Drag a cable conductor's tip onto a terminal
 * (or tap it, then the terminal), tap a terminal to tighten or loosen its screw, and drag from one
 * terminal to another to lay a jumper or a comb bar with the current tool. Dragging an unclamped
 * wire away pulls it out. With an editable rail, modules drag off the palette onto the rail and along it
 * (a tap on a chip adds at the right end). Anything else drags to scroll, which phones need: the board keeps its size.
 */
export function BoardView({ board: saved, cables, tool, selected, onSelect, onEdit, locked, editableRail, editableCables, isOn }: BoardViewProps) {
  const svg = useRef<SVGSVGElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const [gesture, setGesture] = useState<Gesture | null>(null)
  const placing = gesture?.kind === 'place' && gesture.moved ? gesture : null
  const placed = placing && placement(saved, placing)
  // While a module is held over a free spot, everything draws as if it were already there.
  const board = placed && typeof placed !== 'string' ? placed : saved
  const palette = editableRail ? moduleTypeList.filter((type) => moduleTypes[type].phases.some((phases) => phases === saved.phases)) : []
  const terminals = terminalsOf(board)
  const xs = moduleXs(board)
  const byId = new Map(terminals.map((terminal) => [terminal.id, terminal]))
  const { jackets, strands } = cableLayout(board, cables)
  const target = (gesture?.kind === 'wire' || gesture?.kind === 'terminal') && gesture.moved ? nearest(gesture.at) : null

  function toSvg(clientX: number, clientY: number): Point {
    const matrix = svg.current?.getScreenCTM()
    if (!matrix) return { x: 0, y: 0 }
    const { x, y } = new DOMPoint(clientX, clientY).matrixTransform(matrix.inverse())
    return { x, y }
  }

  /** The terminal under a point, if one is close enough. */
  function nearest(point: Point) {
    let best: Terminal | null = null
    let distance = reach
    for (const terminal of terminals) {
      const port = terminalPort(xs, terminal)
      const d = Math.hypot(port.x - point.x, port.y - point.y)
      if (d < distance) {
        distance = d
        best = terminal
      }
    }
    return best
  }

  /** Where a seated wire end sits, leaving its terminal outward. */
  function seatPort(wire: string): Port | null {
    const seat = board.seats[wire]
    const terminal = seat ? byId.get(seat.terminal) : undefined
    if (!seat || !terminal) return null
    const port = terminalPort(xs, terminal)
    return { ...entryPoint(port, terminal, seat.entry), dir: port.dir }
  }

  const isStuck = (wire: string) => {
    const seat = board.seats[wire]
    return seat !== undefined && board.tight.includes(seat.terminal)
  }

  /** A wire end's current place: following the pointer, seated, or at `loose`. */
  function tipOf(wire: string, loose: Point): Port {
    if (gesture?.kind === 'wire' && gesture.wire === wire && gesture.moved && !isStuck(wire)) return { ...gesture.at, dir: 0 }
    return seatPort(wire) ?? { ...loose, dir: 0 }
  }

  function begin(event: PointerEvent, next: Gesture) {
    if (event.button !== 0 && event.pointerType === 'mouse') return
    event.stopPropagation()
    svg.current?.setPointerCapture(event.pointerId)
    setGesture(next)
  }

  type Part = { kind: 'wire'; wire: string } | { kind: 'terminal'; terminal: Terminal } | { kind: 'pan'; tap: Selection | null } | Pick<Placing, 'kind' | 'held' | 'grab'>

  function start(event: PointerEvent, part: Part) {
    const base = { startX: event.clientX, startY: event.clientY, at: toSvg(event.clientX, event.clientY), moved: false }
    if (part.kind !== 'pan' && locked) {
      event.stopPropagation()
      onEdit(locked)
      return
    }
    if (part.kind === 'pan') begin(event, { ...base, ...part, left: scroller.current?.scrollLeft ?? 0, top: scroller.current?.scrollTop ?? 0 })
    else begin(event, { ...base, ...part })
  }

  function move(event: PointerEvent) {
    if (!gesture) return
    const moved = gesture.moved || Math.hypot(event.clientX - gesture.startX, event.clientY - gesture.startY) >= 5
    if (gesture.kind === 'pan') {
      scroller.current?.scrollTo(gesture.left - (event.clientX - gesture.startX), gesture.top - (event.clientY - gesture.startY))
      if (moved !== gesture.moved) setGesture({ ...gesture, moved })
      return
    }
    setGesture({ ...gesture, moved, at: toSvg(event.clientX, event.clientY) })
  }

  function end() {
    const done = gesture
    setGesture(null)
    if (!done) return
    if (done.kind === 'pan') {
      if (!done.moved) onSelect(done.tap)
      return
    }
    if (done.kind === 'place') {
      if (done.moved) {
        const result = placement(saved, done)
        if (result !== null) onEdit(result)
      } else if (done.held.kind === 'new') {
        onEdit(addModule(saved, done.held.type))
      } else {
        onSelect({ kind: 'module', id: done.held.module.id })
      }
      return
    }
    if (done.kind === 'wire') {
      if (!done.moved) {
        onSelect(selected?.kind === 'wire' && selected.id === done.wire ? null : { kind: 'wire', id: done.wire })
        return
      }
      if (target) onEdit(seatWire(board, done.wire, target.id))
      else if (board.seats[done.wire]) onEdit(pullWire(board, done.wire))
      return
    }
    if (!done.moved) {
      if (selected?.kind === 'wire') {
        const result = seatWire(board, selected.id, done.terminal.id)
        onEdit(result)
        if (typeof result !== 'string') onSelect(null)
      } else {
        onEdit(toggleScrew(board, done.terminal.id))
      }
      return
    }
    if (!target || target.id === done.terminal.id) return
    if (tool.kind === 'jumper') {
      onEdit(addJumper(board, tool.core, done.terminal.id, target.id))
      return
    }
    const from = done.terminal.part
    const to = target.part
    onEdit(from.kind === 'module' && to.kind === 'module' && from.side === 'top' && to.side === 'top'
      ? addComb(board, from.module.id, to.module.id)
      : 'Drag a comb bar along the breaker inputs.')
  }

  // Wire ends that can be grabbed: every cable conductor and both ends of every jumper.
  const wireLines = [
    ...strands.map((strand) => {
      const tip = tipOf(strand.id, strand.loose)
      return { key: strand.id, core: strand.core, d: wirePath(strand.anchor, tip), ends: [{ wire: strand.id, tip, other: strand.anchor }] }
    }),
    ...board.jumpers.flatMap((jumper) => {
      const [a, b] = jumperEnds(jumper.id)
      const portA = seatPort(a)
      const portB = seatPort(b)
      if (!portA || !portB) return []
      const tipA = tipOf(a, portA)
      const tipB = tipOf(b, portB)
      return [{ key: jumper.id, core: jumper.core, d: wirePath(tipA, tipB), ends: [{ wire: a, tip: tipA, other: tipB }, { wire: b, tip: tipB, other: tipA }] }]
    }),
  ]
  const isSelectedWire = (wires: readonly { wire: string }[]) => selected?.kind === 'wire' && wires.some(({ wire }) => wire === selected.id)

  return (
    <div className="flex h-full flex-col">
      {palette.length > 0 && (
        <div className="flex flex-wrap items-center gap-1 px-2.5 pt-1" role="group" aria-label="Modules">
          {palette.map((type) => (
            <button
              key={type}
              type="button"
              aria-label={`Add ${moduleTypes[type].name.toLowerCase()} ${moduleTypes[type].rating}, ${poleCount(type)}-pole`}
              className="flex min-h-8 cursor-grab touch-none items-center gap-1.5 rounded-md px-2 font-mono text-xs hover:bg-raised focus-visible:outline-2 focus-visible:outline-accent"
              onPointerDown={(event) => start(event, { kind: 'place', held: { kind: 'new', type, id: crypto.randomUUID() }, grab: { x: (poleCount(type) * unit) / 2, y: moduleHeight / 2 } })}
              // Pointer taps add through the gesture above; this catches Enter and Space.
              onClick={(event) => { if (event.detail === 0) onEdit(addModule(saved, type)) }}
            >
              <span aria-hidden="true" className={cn('flex h-5 items-center justify-center rounded-xs bg-plastic', chipWidths[poleCount(type)])}>
                <span className={cn('h-1.5 w-3/5 rounded-xs', handleClasses[moduleTypes[type].kind])} />
              </span>
              {chipLabel(type)}
            </button>
          ))}
          <span className="ml-1 text-xs text-muted">Drag onto the rail</span>
        </div>
      )}
      <div ref={scroller} className="min-h-0 flex-1 overflow-auto" aria-hidden="true">
        <svg
          ref={svg}
          viewBox={`0 0 ${size.w} ${size.h}`}
          className={`block h-auto w-full min-w-184 touch-none select-none ${gesture?.kind === 'pan' && gesture.moved ? 'cursor-grabbing' : ''}`}
          onPointerDown={(event) => start(event, { kind: 'pan', tap: null })}
          onPointerMove={move}
          onPointerUp={end}
          onPointerCancel={() => setGesture(null)}
        >
          <defs>
            <linearGradient id="board-cabinet" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2a2f37" /><stop offset="1" stopColor="#1e2229" /></linearGradient>
            <pattern id="board-earth" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="5" height="10" fill="#c7c049" /></pattern>
          </defs>
          <rect x={8} y={8} width={size.w - 16} height={size.h - 40} rx={10} fill="url(#board-cabinet)" className="stroke-border" />
          <rect x={rail.x - 14} y={rail.y + moduleHeight / 2 - 9} width={size.w - 2 * rail.x + 28} height={18} fill="#9da3a8" />
          <rect x={rail.x - 14} y={rail.y + moduleHeight / 2 - 5} width={size.w - 2 * rail.x + 28} height={10} fill="#7d8388" />

          {board.modules.map((module) => (
            <ModuleFace
              key={module.id}
              module={module}
              x={xs.get(module.id) ?? 0}
              on={isOn(module)}
              selected={(selected?.kind === 'module' && selected.id === module.id) || (board !== saved && placing !== null && heldId(placing.held) === module.id)}
              onPointerDown={(event) => {
                const left = xs.get(module.id) ?? 0
                const at = toSvg(event.clientX, event.clientY)
                if (editableRail && !locked) start(event, { kind: 'place', held: { kind: 'move', module }, grab: { x: at.x - left, y: at.y - rail.y } })
                else start(event, { kind: 'pan', tap: editableRail ? { kind: 'module', id: module.id } : null })
              }}
            />
          ))}

          {(['N', 'PE'] as const).map((bar) => (
            <g key={bar}>
              <rect x={barX} y={barY[bar] - 8} width={barWidth} height={16} rx={2} fill={bar === 'N' ? '#1769b7' : '#457b44'} />
              {bar === 'PE' && <rect x={barX} y={barY[bar] - 8} width={barWidth} height={16} rx={2} fill="url(#board-earth)" />}
              <rect x={barX + 4} y={barY[bar] - 4} width={barWidth - 8} height={8} rx={1} fill="#c8935a" />
              <text x={barX - 9} y={barY[bar] + 4} fontSize={12} textAnchor="end" className="fill-foreground font-mono font-semibold">{bar === 'N' ? 'N' : '⏚'}</text>
            </g>
          ))}

          {board.combs.map((comb) => {
            const pins = comb.modules.map((id) => (xs.get(id) ?? 0) + unit / 2).sort((a, b) => a - b)
            const isSelected = selected?.kind === 'comb' && selected.id === comb.id
            return (
              <g key={comb.id} onPointerDown={(event) => start(event, { kind: 'pan', tap: { kind: 'comb', id: comb.id } })}>
                <rect x={pins[0] - 12} y={rail.y - 2} width={pins[pins.length - 1] - pins[0] + 24} height={8} rx={2} fill="#c8935a" className={isSelected ? 'stroke-accent' : undefined} strokeWidth={2} />
                {pins.map((x) => <rect key={x} x={x - 3} y={rail.y + 4} width={6} height={10} fill="#b57f4a" />)}
              </g>
            )
          })}

          {jackets.map((jacket) => (
            <g
              key={jacket.id}
              onPointerDown={editableCables && !jacket.top ? (event) => start(event, { kind: 'pan', tap: { kind: 'cable', id: jacket.id } }) : undefined}
            >
              {selected?.kind === 'cable' && selected.id === jacket.id && (
                <path d={`M${jacket.x} ${jacket.y}V${size.h - 26}`} strokeWidth={20} strokeLinecap="round" className="stroke-accent" />
              )}
              <path d={jacket.top ? `M${jacket.x} 0V${jacket.y}` : `M${jacket.x} ${jacket.y}V${size.h - 26}`} stroke="#33383e" strokeWidth={16} strokeLinecap="round" />
              <text
                x={jacket.top ? jacket.x + 16 : jacket.x}
                y={jacket.top ? 22 : size.h - 8}
                fontSize={11}
                textAnchor={jacket.top ? 'start' : 'middle'}
                className="fill-muted"
              >{jacket.label}</text>
            </g>
          ))}

          {wireLines.map(({ key, core, d, ends }) => (
            <g key={key}>
              {isSelectedWire(ends) && <path d={d} fill="none" strokeWidth={9} strokeLinecap="round" className="stroke-accent" />}
              <path d={d} fill="none" stroke="#000" strokeOpacity={0.5} strokeWidth={6.5} strokeLinecap="round" />
              <path d={d} fill="none" stroke={coreLook[core].color} strokeWidth={4.5} strokeLinecap="round" />
              {coreLook[core].stripe && <path d={d} fill="none" stroke={coreLook[core].stripe} strokeWidth={4.5} strokeDasharray="7 7" />}
              {ends.filter(({ wire }) => !board.seats[wire] || (gesture?.kind === 'wire' && gesture.wire === wire && gesture.moved)).map(({ wire, tip }) => (
                <circle key={wire} cx={tip.x} cy={tip.y} r={2.8} fill="#c68655" />
              ))}
            </g>
          ))}

          {terminals.map((terminal) => {
            const port = terminalPort(xs, terminal)
            const occupied = Object.values(board.seats).some((seat) => seat.terminal === terminal.id) || combAt(board, terminal.id) !== undefined
            const tight = board.tight.includes(terminal.id)
            const isTarget = target?.id === terminal.id
            const r = terminal.part.kind === 'bar' ? 5 : 7.5
            return (
              <g key={terminal.id} onPointerDown={(event) => start(event, { kind: 'terminal', terminal })} className="cursor-pointer">
                <circle cx={port.x} cy={port.y} r={r} fill="#8f969b" stroke="#4c5156" />
                <path
                  d={`M${port.x - r * 0.6} ${port.y}H${port.x + r * 0.6}`}
                  transform={`rotate(${tight ? 45 : -45} ${port.x} ${port.y})`}
                  stroke="#33373b"
                  strokeWidth={1.6}
                />
                {(isTarget || (occupied && tight)) && (
                  <circle cx={port.x} cy={port.y} r={r + 3.5} fill="none" strokeWidth={1.8} className={isTarget ? 'stroke-accent' : 'stroke-success'} />
                )}
                {occupied && !tight && !isTarget && <circle cx={port.x} cy={port.y} r={r + 3.5} fill="none" strokeWidth={1.4} strokeDasharray="3 2" className="stroke-warning" />}
                <circle cx={port.x} cy={port.y} r={12} fill="transparent" />
              </g>
            )
          })}

          {wireLines.flatMap(({ ends }) => ends).map(({ wire, tip, other }) => {
            const dir = tip.dir || Math.sign(other.y - tip.y) || 1
            const seated = board.seats[wire] !== undefined && !(gesture?.kind === 'wire' && gesture.wire === wire && gesture.moved)
            return (
              <circle
                key={wire}
                cx={tip.x}
                cy={seated ? tip.y + dir * 15 : tip.y}
                r={8}
                fill="transparent"
                className="cursor-grab"
                onPointerDown={(event) => start(event, { kind: 'wire', wire })}
              />
            )
          })}
          {selected?.kind === 'wire' && wireLines.flatMap(({ ends }) => ends).filter(({ wire }) => wire === selected.id && !board.seats[wire]).map(({ wire, tip }) => (
            <circle key={wire} cx={tip.x} cy={tip.y} r={9} fill="none" strokeWidth={1.6} className="stroke-accent" />
          ))}

          {gesture?.kind === 'terminal' && gesture.moved && (() => {
            const from = terminalPort(xs, gesture.terminal)
            const to = target ? terminalPort(xs, target) : { ...gesture.at, dir: 0 as const }
            if (tool.kind === 'comb') {
              return <rect x={Math.min(from.x, to.x) - 12} y={rail.y - 2} width={Math.abs(to.x - from.x) + 24} height={8} rx={2} fill="#c8935a" opacity={0.7} />
            }
            return <path d={wirePath(from, to)} fill="none" stroke={coreLook[tool.core].color} strokeWidth={4.5} strokeDasharray="6 4" strokeLinecap="round" />
          })()}

          {placing && board === saved && (
            <rect
              x={placing.at.x - placing.grab.x}
              y={placing.at.y - placing.grab.y}
              width={poleCount(heldType(placing.held)) * unit}
              height={moduleHeight}
              rx={3}
              fill="#e7e4dc"
              fillOpacity={0.5}
              strokeWidth={2}
              strokeDasharray="6 4"
              className="pointer-events-none stroke-accent"
            />
          )}
        </svg>
      </div>
    </div>
  )
}

type ModuleFaceProps = { module: RailModule; x: number; on: boolean; selected: boolean; onPointerDown: (event: PointerEvent) => void }

/** One DIN module with the cover off: markings, handle position and rating. */
function ModuleFace({ module, x, on, selected, onPointerDown }: ModuleFaceProps) {
  const spec = specOf(module)
  const poles = spec.top.length
  const w = poles * unit
  const y = rail.y
  const handleW = Math.min(w - 12, 22 + (poles - 1) * unit)
  return (
    <g onPointerDown={onPointerDown}>
      <rect x={x + 1} y={y} width={w - 2} height={moduleHeight} rx={3} fill="#e7e4dc" stroke={selected ? undefined : '#b4afa5'} strokeWidth={selected ? 2.5 : 1} className={selected ? 'stroke-accent' : undefined} />
      {Array.from({ length: poles - 1 }, (_, index) => (
        <path key={index} d={`M${x + (index + 1) * unit} ${y + 34}V${y + moduleHeight - 34}`} stroke="#cfcac0" />
      ))}
      <rect x={x + (w - handleW) / 2} y={y + 46} width={handleW} height={36} rx={3} fill="#d4d0c6" />
      <rect x={x + (w - handleW) / 2 + 2} y={on ? y + 48 : y + 62} width={handleW - 4} height={18} rx={2} fill={knob[spec.kind]} />
      <text x={x + w / 2} y={y + 96} fontSize={8.5} textAnchor="middle" fill="#2d3135" fontWeight={600}>{spec.rating}</text>
      {spec.kind === 'rcd' && <rect x={x + w - 16} y={y + 35} width={9} height={7} rx={1.5} fill="#e3c34a" stroke="#8a7a2a" />}
      {(['top', 'bottom'] as const).map((side) => spec[side].map((label, pole) => (
        <text
          key={side + pole}
          x={x + unit * (pole + 0.5)}
          y={side === 'top' ? y + 36 : y + moduleHeight - 30}
          fontSize={8.5}
          textAnchor="middle"
          fill="#3b3f44"
          className="font-mono font-bold"
        >{label}</text>
      )))}
      <text x={x + w / 2} y={y - 8} fontSize={10} textAnchor="middle" className="fill-muted font-mono">{module.label}</text>
      <title>{`${module.label} ${spec.name} ${spec.rating}`}</title>
    </g>
  )
}

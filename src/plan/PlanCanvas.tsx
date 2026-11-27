import { Cable as CableIcon, MousePointer2, Square } from 'lucide-react'
import { useCallback, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { boxProgress } from './box'
import type { CircuitResult } from './circuit'
import { DeviceSymbol } from './DeviceSymbol'
import { cablePath, formatSize, kindName, nextLabel, placeable, planSize, roomAt, type Boxes, type Device, type Layout, type PlaceableKind, type Point } from './model'
import { fitView, zoomAt, type View } from './view'

export type Tool = 'select' | 'room' | 'cable' | PlaceableKind

type Gesture =
  | { kind: 'room'; start: Point; end: Point }
  /** `grab` is the device position minus the pointer position at the start. */
  | { kind: 'move'; id: string; grab: Point; at: Point; startX: number; startY: number; moved: boolean }
  | { kind: 'cable'; from: string; at: Point }
  /** Dragging a device from the dock; `at` is null while the pointer is off the plan. */
  | { kind: 'place'; device: PlaceableKind; at: Point | null; startX: number; startY: number; moved: boolean }
  /** Dragging empty space. `cellPx` is the zoom at the start; a press without movement selects at `point`. */
  | { kind: 'pan'; from: View; point: Point; cellPx: number; startX: number; startY: number; moved: boolean }
  /** Two fingers. `anchor` is the plan point under their midpoint at the start. */
  | { kind: 'pinch'; from: View; anchor: Point; cellPx: number; distance: number; midX: number; midY: number }

type Selection = { kind: 'room' | 'cable'; id: string }

const tools: { id: Tool; label: string; icon: ReactNode }[] = [
  { id: 'select', label: 'Select', icon: <MousePointer2 className="size-5" aria-hidden="true" /> },
  { id: 'room', label: 'Room', icon: <Square className="size-5" aria-hidden="true" /> },
  ...placeable.map((kind) => ({
    id: kind,
    label: kindName[kind].replace(/^./, (first) => first.toUpperCase()),
    icon: (
      <svg viewBox="-0.6 -0.6 1.2 1.2" className="size-5.5 fill-none stroke-current" aria-hidden="true">
        <DeviceSymbol kind={kind} />
      </svg>
    ),
  })),
  { id: 'cable', label: 'Cable', icon: <CableIcon className="size-5" aria-hidden="true" /> },
]

const cursors: Record<Tool, string> = { select: 'cursor-grab', room: 'cursor-crosshair', cable: 'cursor-crosshair', lamp: 'cursor-copy', switch: 'cursor-copy', outlet: 'cursor-copy' }

const snap = (value: number, step: number, max: number) => Math.min(max, Math.max(0, Math.round(value / step) * step))
const snapPoint = ({ x, y }: Point, step: number) => ({ x: snap(x, step, planSize.w), y: snap(y, step, planSize.h) })

function segmentDistance(p: Point, a: Point, b: Point) {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const t = dx || dy ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy))) : 0
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
}

type PlanCanvasProps = {
  layout: Layout
  boxes: Boxes
  tool: Tool
  onTool: (tool: Tool) => void
  /** Live device states while the power is on; null while it is off and the plan is editable. */
  live: CircuitResult['states'] | null
  /** Device hovered in the list, outlined here. */
  highlighted: string | null
  onChange: (layout: Layout) => void
  /** A device was clicked (not dragged). */
  onPress: (device: Device) => void
}

/**
 * The floor plan in grid cells, drawn in SVG. Rooms are rectangles, devices are plan symbols
 * and cables run at right angles between them. The dock sets the tool; devices can also be
 * dragged straight from the dock onto the plan. With the power on the plan only reports clicks.
 * The view fits the drawing until the user pans (drag empty space in Select mode or with the
 * power on) or zooms (wheel, trackpad or two-finger pinch); a double click fits it again.
 */
export function PlanCanvas({ layout, boxes, tool, onTool, live, highlighted, onChange, onPress }: PlanCanvasProps) {
  const svg = useRef<SVGSVGElement>(null)
  // A drag from the dock ends in a click on the dock button; this swallows it.
  const swallowClick = useRef(false)
  const [gesture, setGesture] = useState<Gesture | null>(null)
  const [selection, setSelection] = useState<Selection | null>(null)
  const devices = new Map(layout.devices.map((device) => [device.id, device]))
  const isEmpty = layout.rooms.length === 0 && layout.devices.length <= 1
  // Null while the view follows the drawing; set once the user pans or zooms.
  const [manualView, setManualView] = useState<View | null>(null)
  // Client positions of the pointers down on the plan, for pinch zoom.
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const view = manualView ?? fitView(layout)

  // Wheel and trackpad pinch zoom. Attached natively because React wheel listeners are passive
  // and could not stop the browser zooming the whole page. The SVG's own viewBox is the current view.
  const attachSvg = useCallback((element: SVGSVGElement | null) => {
    svg.current = element
    if (!element) return
    const zoom = (event: WheelEvent) => {
      event.preventDefault()
      const matrix = element.getScreenCTM()
      if (!matrix) return
      const anchor = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse())
      const { x, y, width, height } = element.viewBox.baseVal
      setManualView(zoomAt({ x, y, w: width, h: height }, anchor, Math.exp(event.deltaY * (event.ctrlKey ? 0.01 : 0.0015))))
    }
    element.addEventListener('wheel', zoom, { passive: false })
    return () => element.removeEventListener('wheel', zoom)
  }, [])

  /** Client position to plan cells, or null when it is outside the grid. */
  function toPlan(event: { clientX: number; clientY: number }) {
    const point = toCells(event.clientX, event.clientY)
    if (!point) return null
    return point.x < -0.5 || point.y < -0.5 || point.x > planSize.w + 0.5 || point.y > planSize.h + 0.5 ? null : point
  }

  function toCells(clientX: number, clientY: number) {
    const matrix = svg.current?.getScreenCTM()
    if (!matrix) return null
    const { x, y } = new DOMPoint(clientX, clientY).matrixTransform(matrix.inverse())
    return { x, y }
  }

  /** Screen pixels per cell at the current zoom. */
  const cellPx = () => svg.current?.getScreenCTM()?.a ?? 1

  function startPinch() {
    const [a, b] = [...pointers.current.values()]
    if (!a || !b) return
    const midX = (a.x + b.x) / 2
    const midY = (a.y + b.y) / 2
    const anchor = toCells(midX, midY)
    if (anchor) setGesture({ kind: 'pinch', from: view, anchor, cellPx: cellPx(), distance: Math.hypot(a.x - b.x, a.y - b.y), midX, midY })
  }

  function startPan(event: PointerEvent<SVGSVGElement>, point: Point) {
    event.currentTarget.setPointerCapture(event.pointerId)
    setGesture({ kind: 'pan', from: view, point, cellPx: cellPx(), startX: event.clientX, startY: event.clientY, moved: false })
  }

  /** What a press without movement selects in Select mode: a cable, else a room, else nothing. */
  function selectAt(point: Point) {
    const cable = cableAt(point)
    const room = roomAt(layout.rooms, point)
    setSelection(cable ? { kind: 'cable', id: cable.id } : room ? { kind: 'room', id: room.id } : null)
  }

  function deviceAt(point: Point) {
    let closest: Device | undefined
    let best = 0.6
    for (const device of layout.devices) {
      const distance = Math.hypot(device.x - point.x, device.y - point.y)
      if (distance < best) {
        best = distance
        closest = device
      }
    }
    return closest
  }

  function cableAt(point: Point) {
    return layout.cables.find(({ from, to }) => {
      const a = devices.get(from)
      const b = devices.get(to)
      if (!a || !b) return false
      const corner = { x: b.x, y: a.y }
      return Math.min(segmentDistance(point, a, corner), segmentDistance(point, corner, b)) < 0.3
    })
  }

  function place(kind: PlaceableKind, point: Point) {
    const at = snapPoint(point, 0.5)
    if (deviceAt(at)) return
    onChange({ ...layout, devices: [...layout.devices, { id: crypto.randomUUID(), kind, label: nextLabel(layout.devices, kind), ...at }] })
  }

  function handleDown(event: PointerEvent<SVGSVGElement>) {
    if (event.button !== 0) return
    // Captured so its release is seen even off the plan and never lingers in `pointers`.
    event.currentTarget.setPointerCapture(event.pointerId)
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    if (pointers.current.size === 2) {
      // A second finger turns whatever the first one started into a pinch.
      startPinch()
      return
    }
    const point = toCells(event.clientX, event.clientY)
    if (!point) return
    const device = deviceAt(point)
    if (live) {
      if (device) onPress(device)
      else startPan(event, point)
      return
    }
    setSelection(null)

    if (tool === 'select') {
      if (device) {
        event.currentTarget.setPointerCapture(event.pointerId)
        setGesture({ kind: 'move', id: device.id, grab: { x: device.x - point.x, y: device.y - point.y }, at: device, startX: event.clientX, startY: event.clientY, moved: false })
      } else {
        startPan(event, point)
      }
      return
    }
    if (!toPlan(event)) return
    if (tool === 'room') {
      const start = snapPoint(point, 1)
      event.currentTarget.setPointerCapture(event.pointerId)
      setGesture({ kind: 'room', start, end: start })
      return
    }
    if (tool === 'cable') {
      if (!device) return
      event.currentTarget.setPointerCapture(event.pointerId)
      setGesture({ kind: 'cable', from: device.id, at: point })
      return
    }
    place(tool, point)
    onTool('select')
  }

  function handleMove(event: PointerEvent<SVGSVGElement>) {
    if (pointers.current.has(event.pointerId)) pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    if (!gesture || gesture.kind === 'place') return
    if (gesture.kind === 'pan') {
      const dx = event.clientX - gesture.startX
      const dy = event.clientY - gesture.startY
      const moved = gesture.moved || Math.hypot(dx, dy) >= 5
      if (moved) setManualView({ ...gesture.from, x: gesture.from.x - dx / gesture.cellPx, y: gesture.from.y - dy / gesture.cellPx })
      if (moved !== gesture.moved) setGesture({ ...gesture, moved })
      return
    }
    if (gesture.kind === 'pinch') {
      const [a, b] = [...pointers.current.values()]
      if (!a || !b) return
      const factor = gesture.distance / Math.max(1, Math.hypot(a.x - b.x, a.y - b.y))
      const zoomed = zoomAt(gesture.from, gesture.anchor, factor)
      // Then follow the midpoint, at the new zoom.
      const px = gesture.cellPx * (gesture.from.w / zoomed.w)
      setManualView({ ...zoomed, x: zoomed.x - ((a.x + b.x) / 2 - gesture.midX) / px, y: zoomed.y - ((a.y + b.y) / 2 - gesture.midY) / px })
      return
    }
    const point = toPlan(event)
    if (!point) return
    if (gesture.kind === 'room') setGesture({ ...gesture, end: snapPoint(point, 1) })
    if (gesture.kind === 'cable') setGesture({ ...gesture, at: point })
    if (gesture.kind === 'move') {
      const moved = gesture.moved || Math.hypot(event.clientX - gesture.startX, event.clientY - gesture.startY) >= 5
      setGesture({ ...gesture, moved, at: snapPoint({ x: point.x + gesture.grab.x, y: point.y + gesture.grab.y }, 0.5) })
    }
  }

  function handleUp(event: PointerEvent<SVGSVGElement>) {
    pointers.current.delete(event.pointerId)
    if (!gesture || gesture.kind === 'place') return
    setGesture(null)
    if (gesture.kind === 'pinch') return
    if (gesture.kind === 'pan') {
      if (!gesture.moved && !live) selectAt(gesture.point)
      return
    }
    const point = toPlan(event)

    if (gesture.kind === 'move') {
      const device = devices.get(gesture.id)
      if (!device) return
      if (!gesture.moved) {
        onPress(device)
        return
      }
      const { at } = gesture
      const blocked = layout.devices.some((other) => other.id !== device.id && other.x === at.x && other.y === at.y)
      if (!blocked) onChange({ ...layout, devices: layout.devices.map((item) => item.id === device.id ? { ...item, ...at } : item) })
      return
    }
    if (gesture.kind === 'room') {
      const { start, end } = gesture
      const w = Math.abs(end.x - start.x)
      const h = Math.abs(end.y - start.y)
      if (w < 1 || h < 1) return
      const room = { id: crypto.randomUUID(), name: `Room ${layout.rooms.length + 1}`, x: Math.min(start.x, end.x), y: Math.min(start.y, end.y), w, h }
      onChange({ ...layout, rooms: [...layout.rooms, room] })
      return
    }
    const target = point && deviceAt(point)
    const from = devices.get(gesture.from)
    if (!target || !from || target.id === from.id) return
    const exists = layout.cables.some((cable) => (cable.from === from.id && cable.to === target.id) || (cable.from === target.id && cable.to === from.id))
    if (!exists) onChange({ ...layout, cables: [...layout.cables, { id: crypto.randomUUID(), from: from.id, to: target.id }] })
  }

  function dockDown(kind: PlaceableKind, event: PointerEvent<HTMLButtonElement>) {
    if (event.button !== 0) return
    swallowClick.current = false
    event.currentTarget.setPointerCapture(event.pointerId)
    setGesture({ kind: 'place', device: kind, at: null, startX: event.clientX, startY: event.clientY, moved: false })
  }

  function dockMove(event: PointerEvent<HTMLButtonElement>) {
    if (gesture?.kind !== 'place') return
    const moved = gesture.moved || Math.hypot(event.clientX - gesture.startX, event.clientY - gesture.startY) >= 5
    const point = toPlan(event)
    setGesture({ ...gesture, moved, at: point && snapPoint(point, 0.5) })
  }

  function dockUp() {
    if (gesture?.kind !== 'place') return
    setGesture(null)
    if (!gesture.moved) return
    swallowClick.current = true
    if (gesture.at) place(gesture.device, gesture.at)
  }

  function remove(target: Selection) {
    setSelection(null)
    if (target.kind === 'room') onChange({ ...layout, rooms: layout.rooms.filter((room) => room.id !== target.id) })
    else onChange({ ...layout, cables: layout.cables.filter((cable) => cable.id !== target.id) })
  }

  // Where a selected room or cable shows its delete button.
  function deleteSpot(target: Selection): Point | null {
    if (target.kind === 'room') {
      const room = layout.rooms.find((item) => item.id === target.id)
      return room ? { x: room.x + room.w - 0.5, y: room.y + 0.5 } : null
    }
    const cable = layout.cables.find((item) => item.id === target.id)
    const a = cable && devices.get(cable.from)
    const b = cable && devices.get(cable.to)
    if (!a || !b) return null
    // The bend, unless it sits on a device; then the middle of the straight run.
    return a.x !== b.x && a.y !== b.y ? { x: b.x, y: a.y } : { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
  }

  const position = (device: Device) => gesture?.kind === 'move' && gesture.id === device.id && gesture.moved ? gesture.at : device
  const spot = selection && !live ? deleteSpot(selection) : null
  const roomDraft = gesture?.kind === 'room' ? {
    x: Math.min(gesture.start.x, gesture.end.x),
    y: Math.min(gesture.start.y, gesture.end.y),
    w: Math.abs(gesture.end.x - gesture.start.x),
    h: Math.abs(gesture.end.y - gesture.start.y),
  } : null
  const cableStart = gesture?.kind === 'cable' ? devices.get(gesture.from) : undefined

  return (
    <div className="relative h-full">
      <svg
        ref={attachSvg}
        viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
        // While editing, the dock gets its own strip below the plan.
        className={`w-full touch-none select-none ${live ? 'h-full' : 'h-[calc(100%-3.75rem)]'} ${gesture?.kind === 'pan' && gesture.moved ? 'cursor-grabbing' : live ? 'cursor-grab' : cursors[tool]}`}
        aria-label="Floor plan"
        role="img"
        onPointerDown={handleDown}
        onPointerMove={handleMove}
        onPointerUp={handleUp}
        onPointerCancel={(event) => {
          pointers.current.delete(event.pointerId)
          setGesture(null)
        }}
        onDoubleClick={(event) => {
          const point = toCells(event.clientX, event.clientY)
          if (point && !deviceAt(point)) setManualView(null)
        }}
      >
        <defs>
          {/* Fine lines every cell (0.5 m), stronger ones every metre. */}
          <pattern id="plan-grid" width={2} height={2} patternUnits="userSpaceOnUse">
            <path d="M1 0V2M0 1H2" fill="none" className="stroke-border/35" strokeWidth={0.025} />
            <path d="M2 0H0V2" fill="none" className="stroke-border/80" strokeWidth={0.04} />
          </pattern>
          <radialGradient id="plan-glow">
            <stop offset="0" className="[stop-color:var(--color-lit)]" stopOpacity={0.4} />
            <stop offset="1" className="[stop-color:var(--color-lit)]" stopOpacity={0} />
          </radialGradient>
        </defs>
        <rect width={planSize.w} height={planSize.h} fill="url(#plan-grid)" />

        {layout.rooms.map((room) => (
          <g key={room.id}>
            <rect
              x={room.x}
              y={room.y}
              width={room.w}
              height={room.h}
              className={selection?.id === room.id ? 'fill-surface stroke-accent' : 'fill-surface stroke-foreground/85'}
              strokeWidth={0.16}
            />
            <text x={room.x + 0.35} y={room.y + 0.75} fontSize={0.45} className="fill-muted font-medium">
              {room.name}
              <tspan dx={0.3} fontSize={0.36} className="fill-muted/70 font-mono font-normal">{formatSize(room.w, room.h)}</tspan>
            </text>
          </g>
        ))}
        {roomDraft && (
          <g>
            <rect x={roomDraft.x} y={roomDraft.y} width={roomDraft.w} height={roomDraft.h} className="fill-accent/5 stroke-accent" strokeWidth={0.08} strokeDasharray=".3 .2" />
            <text x={roomDraft.x + roomDraft.w / 2} y={roomDraft.y + roomDraft.h / 2} fontSize={0.5} textAnchor="middle" dominantBaseline="middle" className="fill-accent font-mono">
              {formatSize(roomDraft.w, roomDraft.h)}
            </text>
          </g>
        )}

        {layout.cables.map((cable) => {
          const a = devices.get(cable.from)
          const b = devices.get(cable.to)
          if (!a || !b) return null
          const active = selection?.id === cable.id || highlighted === a.id || highlighted === b.id
          const feed = a.kind === 'supply' || b.kind === 'supply'
          return (
            <path
              key={cable.id}
              d={cablePath(position(a), position(b))}
              fill="none"
              className={active ? 'stroke-accent' : feed ? 'stroke-muted/60' : 'stroke-muted'}
              strokeWidth={active ? 0.1 : 0.07}
              strokeDasharray={feed ? '.25 .18' : undefined}
              strokeLinejoin="round"
            />
          )
        })}
        {cableStart && gesture?.kind === 'cable' && (
          <path d={cablePath(cableStart, gesture.at)} fill="none" className="stroke-accent" strokeWidth={0.08} strokeDasharray=".1 .2" strokeLinecap="round" />
        )}

        {layout.devices.map((device) => {
          const { x, y } = position(device)
          const state = live?.[device.id]
          const lit = state?.kind === 'lamp' && state.lit
          const on = state?.kind === 'switch' && state.on
          const fault = state?.kind === 'outlet' && !state.readout.ok ? state.readout.text
            : state?.kind === 'lamp' && state.lit && !state.earthed ? 'NO PE' : null
          const { done, total } = boxProgress(device, layout, boxes)
          const tone = highlighted === device.id ? 'stroke-accent text-accent fill-background'
            : lit || on ? 'stroke-lit text-lit fill-lit/25'
              : 'stroke-foreground text-foreground fill-background'
          return (
            <g key={device.id} transform={`translate(${x} ${y})`}>
              {lit && <circle r={2.2} fill="url(#plan-glow)" />}
              <g className={tone}><DeviceSymbol kind={device.kind} /></g>
              {!live && total > 0 && <circle cx={0.42} cy={-0.42} r={0.11} className={done === total ? 'fill-success' : 'fill-warning'} />}
              <text x={0.58} y={0.18} fontSize={0.4} className={highlighted === device.id ? 'fill-accent font-mono' : 'fill-muted font-mono'}>{device.label}</text>
              {fault && <text x={0.58} y={0.68} fontSize={0.36} className="fill-warning font-mono">{fault}</text>}
            </g>
          )
        })}
        {gesture?.kind === 'place' && gesture.at && (
          <g transform={`translate(${gesture.at.x} ${gesture.at.y})`} className="fill-background stroke-accent text-accent">
            <DeviceSymbol kind={gesture.device} />
          </g>
        )}

        {spot && selection && (
          <g
            transform={`translate(${spot.x} ${spot.y})`}
            className="cursor-pointer"
            role="button"
            aria-label={selection.kind === 'room' ? 'Delete room' : 'Delete cable'}
            onPointerDown={(event) => event.stopPropagation()}
            onClick={() => remove(selection)}
          >
            <circle r={0.38} className="fill-raised stroke-border" strokeWidth={0.04} />
            <path d="M-.14 -.14L.14 .14M.14 -.14L-.14 .14" className="stroke-foreground" strokeWidth={0.06} strokeLinecap="round" />
          </g>
        )}
      </svg>

      {isEmpty && !gesture && (
        <p className="pointer-events-none absolute inset-x-0 top-1/3 px-6 text-center text-sm text-muted">Pick Room and drag on the grid to draw your first room.</p>
      )}

      {!live && (
        <div role="toolbar" aria-label="Plan tools" className="absolute bottom-2 left-1/2 flex -translate-x-1/2 gap-0.5 rounded-lg border border-border bg-surface p-1">
          {tools.map(({ id, label, icon }) => {
            const device = placeable.find((kind) => kind === id)
            return (
              <button
                key={id}
                type="button"
                aria-label={label}
                aria-pressed={tool === id}
                className={`flex min-h-11 w-11 touch-none flex-col items-center justify-center gap-0.5 rounded-md text-[0.6875rem] focus-visible:outline-2 focus-visible:outline-accent sm:w-13 ${tool === id ? 'bg-raised text-foreground' : 'text-muted hover:text-foreground'}`}
                onClick={() => {
                  if (swallowClick.current) swallowClick.current = false
                  else onTool(id)
                }}
                onPointerDown={device && ((event) => dockDown(device, event))}
                onPointerMove={device && dockMove}
                onPointerUp={device && dockUp}
                onPointerCancel={device && (() => setGesture(null))}
              >
                {icon}
                <span className="hidden sm:block">{label}</span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

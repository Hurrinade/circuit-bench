import { Cable as CableIcon, MousePointer2, Square, Hand, Scan, Plus, Minus, CircuitBoard, Waypoints, Trash2, X } from 'lucide-react'
import { useCallback, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { boxProgress } from './box'
import type { CircuitResult } from './circuit'
import { DeviceSymbol } from './DeviceSymbol'
import { Button } from '@/components/ui/button'
import { cablePath, hasRun, route, type Circuit } from './routes'
import { cablesOf, type Cable, formatSize, kindName, nextLabel, placeable, planSize, roomAt, type Boxes, type Device, type Layout, type PlaceableKind, type Point } from './model'
import { fitView, zoomAt, type View } from './view'

export type Tool = 'select' | 'pan' | 'room' | 'cable' | PlaceableKind

type Gesture =
  | { kind: 'room'; start: Point; end: Point; resize?: string }
  | { kind: 'bend'; cable: Cable; index: number; at: Point }
  /** Dragging the selection. `delta` snaps to `step` (whole cells once a room moves) and stays inside `range`; `pressed` is the device under the press. */
  | { kind: 'move'; ids: ReadonlySet<string>; pressed: Device | undefined; start: Point; delta: Point; step: number; range: Range; startX: number; startY: number; moved: boolean }
  /** Selection box over empty space; a press without movement selects at `start`. */
  | { kind: 'marquee'; start: Point; end: Point; startX: number; startY: number; moved: boolean }
  | { kind: 'cable'; from: string; at: Point }
  /** Dragging a device from the dock; `at` is null while the pointer is off the plan. */
  | { kind: 'place'; device: PlaceableKind; at: Point | null; startX: number; startY: number; moved: boolean }
  /** Middle-button drag anywhere, or a drag on empty space with the power on. `cellPx` is the zoom at the start. */
  | { kind: 'pan'; from: View; cellPx: number; startX: number; startY: number; moved: boolean }
  /** Two fingers. `anchor` is the plan point under their midpoint at the start. */
  | { kind: 'pinch'; from: View; anchor: Point; cellPx: number; distance: number; midX: number; midY: number }

/** How far a selection may move on each axis, as [min, max] deltas. */
type Range = { x: [number, number]; y: [number, number] }

const noSelection: ReadonlySet<string> = new Set()

const tools: { id: Tool; label: string; icon: ReactNode }[] = [
  { id: 'select', label: 'Select', icon: <MousePointer2 className="size-5" aria-hidden="true" /> },
  { id: 'pan', label: 'Pan', icon: <Hand className="size-5" /> },
  { id: 'room', label: 'Room', icon: <Square className="size-5" aria-hidden="true" /> },
  ...placeable.map((kind) => ({
    id: kind,
    label: kind === 'junction' ? 'Junction' : kindName[kind].replace(/^./, (first) => first.toUpperCase()),
    icon: (
      <svg viewBox="-0.6 -0.6 1.2 1.2" className="size-5.5 fill-none stroke-current" aria-hidden="true">
        <DeviceSymbol kind={kind} />
      </svg>
    ),
  })),
  { id: 'cable', label: 'Cable', icon: <CableIcon className="size-5" aria-hidden="true" /> },
]

const cursors: Record<Tool, string> = { select: 'cursor-default', pan: 'cursor-grab', junction: 'cursor-copy', room: 'cursor-crosshair', cable: 'cursor-crosshair', lamp: 'cursor-copy', switch: 'cursor-copy', outlet: 'cursor-copy' }

const snap = (value: number, step: number, max: number) => Math.min(max, Math.max(0, Math.round(value / step) * step))
const snapPoint = ({ x, y }: Point, step: number) => ({ x: snap(x, step, planSize.w), y: snap(y, step, planSize.h) })
const clamp = (value: number, [min, max]: [number, number]) => Math.min(max, Math.max(min, value))

/** The rectangle spanned by two corners. */
function spanned(a: Point, b: Point) {
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) }
}

function segmentDistance(p: Point, a: Point, b: Point) {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const t = dx || dy ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy))) : 0
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
}

type PlanCanvasProps = {
  layout: Layout
  trace?: Circuit
  preview?: Cable[]
  readOnly?: boolean
  onConnect?: () => void
  onBoard?: () => void
  hint?: string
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
 * In Select mode a drag on empty space draws a selection box; the selection drags as a group and
 * Delete or Backspace removes it. The view fits the drawing until the user pans (middle-button drag
 * anywhere, two fingers, or a drag on empty space with the power on) or zooms (wheel, trackpad or
 * pinch); a double click fits it again.
 */
export function PlanCanvas({ layout, trace, preview, readOnly, onConnect, onBoard, hint, boxes, tool, onTool, live, highlighted, onChange, onPress }: PlanCanvasProps) {
  const locked = !!live || !!readOnly || !!preview
  const svg = useRef<SVGSVGElement>(null)
  // A drag from the dock ends in a click on the dock button; this swallows it.
  const swallowClick = useRef(false)
  const [gesture, setGesture] = useState<Gesture | null>(null)
  const [draft, setDraft] = useState<{ from: string; via: Point[]; editing?: Cable } | null>(null)
  const [cursor, setCursor] = useState<Point | null>(null)
  const [problem, setProblem] = useState('')
  // Ids of the selected rooms, cables and devices.
  const [selection, setSelection] = useState(noSelection)
  const devices = new Map(layout.devices.map((device) => [device.id, device]))
  function choose(next: Tool) {
    setProblem('')
    setDraft(null)
    setCursor(null)
    setSelection(noSelection)
    onTool(next)
  }

  const isEmpty = layout.rooms.length === 0 && layout.devices.length <= 1
  // Null while the view follows the drawing; set once the user pans or zooms.
  const [manualView, setManualView] = useState<View | null>(null)
  // Client positions of the pointers down on the plan, for pinch zoom.
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const [size, setSize] = useState({ width: 720, height: 480 })
  const view = manualView ?? fitView(layout, size.width / size.height)
  const pixels = Math.min(size.width / view.w, size.height / view.h)
  const symbolScale = Math.min(1.6, Math.max(1, 21 / pixels))
  const labelScale = Math.min(1.6, Math.max(1, 22 / pixels))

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
    const observer = new ResizeObserver(([{ contentRect: { width, height } }]) => {
      if (width && height) setSize({ width, height })
    })
    observer.observe(element)
    return () => {
      observer.disconnect()
      element.removeEventListener('wheel', zoom)
    }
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

  function startPan(event: PointerEvent<SVGSVGElement>) {
    event.currentTarget.setPointerCapture(event.pointerId)
    setGesture({ kind: 'pan', from: view, cellPx: cellPx(), startX: event.clientX, startY: event.clientY, moved: false })
  }

  /** What a press without movement selects in Select mode: a cable, else a room, else nothing. */
  function selectAt(point: Point) {
    const id = cableAt(point)?.id ?? roomAt(layout.rooms, point)?.id
    setSelection(id ? new Set([id]) : noSelection)
  }

  /** Whether the point is on a selected cable or inside a selected room, so a press there drags the selection. */
  function onSelection(point: Point) {
    // Cables follow their devices, so a selection of only cables has nothing to drag.
    if (!layout.devices.some((device) => selection.has(device.id)) && !layout.rooms.some((room) => selection.has(room.id))) return false
    const cable = cableAt(point)
    if (cable && selection.has(cable.id)) return true
    return layout.rooms.some((room) => selection.has(room.id) && point.x >= room.x && point.x <= room.x + room.w && point.y >= room.y && point.y <= room.y + room.h)
  }

  function startMove(event: PointerEvent<SVGSVGElement>, ids: ReadonlySet<string>, start: Point, pressed: Device | undefined) {
    const rooms = layout.rooms.filter((room) => ids.has(room.id))
    const moving = layout.devices.filter((device) => ids.has(device.id))
    const xs = [...rooms.flatMap((room) => [room.x, room.x + room.w]), ...moving.map((device) => device.x)]
    const ys = [...rooms.flatMap((room) => [room.y, room.y + room.h]), ...moving.map((device) => device.y)]
    const range: Range = { x: [-Math.min(...xs), planSize.w - Math.max(...xs)], y: [-Math.min(...ys), planSize.h - Math.max(...ys)] }
    setSelection(ids)
    setGesture({ kind: 'move', ids, pressed, start, delta: { x: 0, y: 0 }, step: rooms.length > 0 ? 1 : 0.5, range, startX: event.clientX, startY: event.clientY, moved: false })
  }

  /** Devices inside the box, plus rooms and cables that lie fully inside it. */
  function selectIn(a: Point, b: Point) {
    const box = spanned(a, b)
    const inside = ({ x, y }: Point) => x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h
    const picked = layout.devices.filter(inside)
    const ids = new Set(picked.map((device) => device.id))
    for (const room of layout.rooms) if (inside(room) && inside({ x: room.x + room.w, y: room.y + room.h })) ids.add(room.id)
    for (const cable of layout.cables) if (picked.some((device) => device.id === cable.from) && picked.some((device) => device.id === cable.to)) ids.add(cable.id)
    setSelection(ids)
  }

  function deviceAt(point: Point) {
    let closest: Device | undefined
    let best = Math.max(0.6, 12 / cellPx())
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
    return layout.cables.find(({ from, to, via }) => {
      const a = devices.get(from)
      const b = devices.get(to)
      if (!a || !b) return false
      const path = route(a, b, via)
      return path.some((p, i) => i > 0 && segmentDistance(point, path[i - 1], p) < Math.max(0.3, 7 / pixels))
    })
  }

  function place(kind: PlaceableKind, point: Point) {
    const at = snapPoint(point, 0.5)
    if (layout.devices.some(d => Math.hypot(d.x - at.x, d.y - at.y) < 0.6)) return setProblem('Move away from the existing device.')
    onChange({ ...layout, devices: [...layout.devices, { id: crypto.randomUUID(), kind, label: nextLabel(layout.devices, kind), ...at }] })
  }

  function handleDown(event: PointerEvent<SVGSVGElement>) {
    // The middle button pans from anywhere, whatever the tool.
    if (event.button === 1) {
      if (!gesture) startPan(event)
      return
    }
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
    if (locked) {
      if (device && live) onPress(device)
      else startPan(event)
      return
    }

    if (tool === 'pan') return startPan(event)
    setProblem('')
    if (tool === 'select') {
      const near = (p: Point) => Math.hypot(p.x - point.x, p.y - point.y) < Math.max(0.4, 10 / cellPx())
      if (room && near({ x: room.x + room.w, y: room.y + room.h })) {
        setGesture({ kind: 'room', start: room, end: { x: room.x + room.w, y: room.y + room.h }, resize: room.id })
        return
      }
      const index = single?.via?.findIndex(near) ?? -1
      if (single?.via && index >= 0) {
        setGesture({ kind: 'bend', cable: single, index, at: single.via[index] })
        return
      }
      if (device) startMove(event, selection.has(device.id) ? selection : new Set([device.id]), point, device)
      else if (onSelection(point)) startMove(event, selection, point, undefined)
      else setGesture({ kind: 'marquee', start: point, end: point, startX: event.clientX, startY: event.clientY, moved: false })
      return
    }
    setSelection(noSelection)
    if (!toPlan(event)) return
    if (tool === 'room') {
      const start = snapPoint(point, 1)
      event.currentTarget.setPointerCapture(event.pointerId)
      setGesture({ kind: 'room', start, end: start })
      return
    }
    if (tool === 'cable') {
      const from = draft?.from ?? device?.id
      if (from) setGesture({ kind: 'cable', from, at: point })
      return
    }
    place(tool, point)
    onTool('select')
  }

  function handleMove(event: PointerEvent<SVGSVGElement>) {
    if (pointers.current.has(event.pointerId)) pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    if (!gesture && draft && event.pointerType === 'mouse') {
      const at = toPlan(event)
      setCursor(at && snapPoint(at, 0.5))
    }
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
    if (gesture.kind === 'move' || gesture.kind === 'marquee') {
      const point = toCells(event.clientX, event.clientY)
      if (!point) return
      const moved = gesture.moved || Math.hypot(event.clientX - gesture.startX, event.clientY - gesture.startY) >= 5
      if (gesture.kind === 'marquee') {
        setGesture({ ...gesture, moved, end: point })
        return
      }
      const { start, step, range } = gesture
      const delta = { x: clamp(Math.round((point.x - start.x) / step) * step, range.x), y: clamp(Math.round((point.y - start.y) / step) * step, range.y) }
      setGesture({ ...gesture, moved, delta })
      return
    }
    const point = toPlan(event)
    if (!point) return
    if (gesture.kind === 'bend') setGesture({ ...gesture, at: snapPoint(point, 0.5) })
    if (gesture.kind === 'room') setGesture({ ...gesture, end: snapPoint(point, 1) })
    if (gesture.kind === 'cable') setGesture({ ...gesture, at: point })
  }

  function handleUp(event: PointerEvent<SVGSVGElement>) {
    pointers.current.delete(event.pointerId)
    if (!gesture || gesture.kind === 'place') return
    setGesture(null)
    if (gesture.kind === 'pinch' || gesture.kind === 'pan') return
    if (gesture.kind === 'marquee') {
      if (gesture.moved) selectIn(gesture.start, gesture.end)
      else selectAt(gesture.start)
      return
    }
    const point = toPlan(event)

    if (gesture.kind === 'move') {
      const { ids, delta, pressed } = gesture
      if (!gesture.moved) {
        if (pressed) onPress(pressed)
        else selectAt(gesture.start)
        return
      }
      if (!delta.x && !delta.y) return
      const shift = <T extends Point & { id: string }>(item: T): T => ids.has(item.id) ? { ...item, x: item.x + delta.x, y: item.y + delta.y } : item
      const moved = layout.devices.filter((device) => ids.has(device.id)).map(shift)
      const blocked = layout.devices.some((other) => !ids.has(other.id) && moved.some((device) => device.x === other.x && device.y === other.y))
      if (!blocked) {
        const cables = layout.cables.map(c => {
          if (!c.via || !ids.has(c.from) || !ids.has(c.to)) return c
          return { ...c, via: c.via.map(p => snapPoint({ x: p.x + delta.x, y: p.y + delta.y }, 0.5)) }
        })
        onChange({ rooms: layout.rooms.map(shift), devices: layout.devices.map(shift), cables })
      }
      return
    }
    if (gesture.kind === 'bend') {
      onChange({ ...layout, cables: layout.cables.map(c => c === gesture.cable ? { ...c, via: movedBends(c) } : c) })
      return
    }
    if (gesture.kind === 'room') {
      const { x, y, w, h } = spanned(gesture.start, gesture.end)
      if (w < 1 || h < 1) return
      if (gesture.resize) {
        onChange({ ...layout, rooms: layout.rooms.map(r => r.id === gesture.resize ? { ...r, x, y, w, h } : r) })
        return
      }
      onChange({ ...layout, rooms: [...layout.rooms, { id: crypto.randomUUID(), name: `Room ${layout.rooms.length + 1}`, x, y, w, h }] })
      return
    }
    const target = point && deviceAt(point)
    const from = devices.get(gesture.from)
    if (!from || !point) return
    setCursor(null)
    const via = draft?.via ?? []
    if (!target || target === from) {
      setDraft({ ...draft, from: from.id, via: target ? via : [...via, snapPoint(point, 0.5)] })
      return
    }
    const editing = draft?.editing
    if (editing && editing.to !== target.id) {
      setProblem('Finish at ' + devices.get(editing.to)?.label + ' to keep both ends connected.')
      return
    }
    if (!editing && hasRun(layout, from.id, target.id)) {
      setProblem('Already connected. Select the cable to change its path.')
      return
    }
    if (!editing && [from, target].some(d => d.kind === 'junction' && cablesOf(layout, d.id).length >= 3)) {
      setProblem('This junction has room for three cables. Add another junction.')
      return
    }
    const cable = { id: editing?.id ?? crypto.randomUUID(), from: from.id, to: target.id, ...via.length && { via } }
    onChange({ ...layout, cables: editing ? layout.cables.map(c => c === editing ? cable : c) : [...layout.cables, cable] })
    choose('select')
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
    if (gesture.at) { place(gesture.device, gesture.at); choose('select') }
  }

  // The selection split by kind. The supply is part of every plan, so it moves but never deletes.
  const picked = {
    rooms: layout.rooms.filter((room) => selection.has(room.id)),
    cables: layout.cables.filter((cable) => selection.has(cable.id)),
    devices: layout.devices.filter((device) => selection.has(device.id) && device.kind !== 'supply'),
  }
  const deletable = picked.rooms.length + picked.cables.length + picked.devices.length

  /** Removes the selection, with every cable to a removed device. */
  function removeSelection() {
    const gone = new Set(picked.devices.map((device) => device.id))
    setSelection(noSelection)
    onChange({
      rooms: layout.rooms.filter((room) => !selection.has(room.id)),
      devices: layout.devices.filter((device) => !gone.has(device.id)),
      cables: layout.cables.filter((cable) => !selection.has(cable.id) && !gone.has(cable.from) && !gone.has(cable.to)),
    })
  }

  // Items of the selection follow the pointer while it is dragged.
  const dragging = gesture?.kind === 'move' && gesture.moved ? gesture : null
  const position = <T extends Point & { id: string }>(item: T): Point =>
    dragging?.ids.has(item.id) ? { x: item.x + dragging.delta.x, y: item.y + dragging.delta.y } : item
  // With the power on nothing is selectable, so nothing shows as selected.
  const selected = locked ? noSelection : selection
  const roomDraft = gesture?.kind === 'room' ? spanned(gesture.start, gesture.end) : null
  const marquee = gesture?.kind === 'marquee' && gesture.moved ? spanned(gesture.start, gesture.end) : null
  const cableStart = gesture?.kind === 'cable' ? devices.get(gesture.from) : draft && devices.get(draft.from)
  const single = !locked && deletable === 1 ? picked.cables[0] : undefined
  const room = !locked && deletable === 1 ? picked.rooms[0] : undefined
  function movedBends(c: Cable) {
    if (gesture?.kind === 'bend' && gesture.cable === c) return c.via?.map((p, i) => i === gesture.index ? gesture.at : p)
    if (dragging?.ids.has(c.from) && dragging.ids.has(c.to)) return c.via?.map(p => snapPoint({ x: p.x + dragging.delta.x, y: p.y + dragging.delta.y }, 0.5))
    return c.via
  }
  const destination = draft?.editing && devices.get(draft.editing.to)
  const selectHint = room ? 'Drag the corner to resize. Rename the room in Explorer.'
    : single ? 'Drag a marked bend or choose Reroute to redraw this cable.'
    : 'Tap a device to open it. Drag to move or box-select.'
  const center = { x: view.x + view.w / 2, y: view.y + view.h / 2 }
  const hints: Record<Tool, string> = {
    select: selectHint,
    room: 'Drag opposite corners. Each grid cell is 0.5 m.',
    pan: 'Drag to move the plan. Scroll or pinch to zoom.',
    cable: draft ? 'Tap to add bends. Finish at ' + (destination?.label ?? 'another device') + '.' : 'Drag between devices or tap the first device to start a route.',
    lamp: 'Tap to place a lamp.', switch: 'Tap to place a switch.', outlet: 'Tap to place a socket.',
    junction: 'Tap to place a junction box with three cable entries.',
  }

  const guidance = live ? 'Simulation only · Tap a switch or open the board.'
    : tool === 'select' && isEmpty ? 'Choose Room and drag on the grid to start.' : hints[tool]

  return (
    <div className="@container flex h-full flex-col">
      {!locked && (
        <div role="toolbar" aria-label="Plan tools" className="grid grid-cols-5 justify-center gap-0.5 border-b border-border bg-surface p-1 @min-[35rem]:flex">
          {tools.map(({ id, label, icon }) => {
            const device = placeable.find((kind) => kind === id)
            return (
              <Button variant="ghost"
                key={id}
                type="button"
                aria-label={label}
                aria-pressed={tool === id}
                className={`min-h-12 touch-none flex-col gap-0.5 px-0 text-[11px] @min-[35rem]:w-13 ${tool === id ? 'bg-accent/15 text-accent' : ''}`}
                onClick={() => {
                  if (swallowClick.current) swallowClick.current = false
                  else choose(id)
                }}
                onPointerDown={device && ((event) => dockDown(device, event))}
                onPointerMove={device && dockMove}
                onPointerUp={device && dockUp}
                onPointerCancel={device && (() => setGesture(null))}
              >
                {icon}
                <span>{label}</span>
              </Button>
            )
          })}
          {onBoard && <Button variant="ghost" className="min-h-12 flex-col gap-0.5 px-0 text-[11px] @min-[35rem]:w-13" onClick={onBoard}><CircuitBoard className="size-5" />Board</Button>}
          {onConnect && <Button variant="ghost" className="min-h-12 flex-col gap-0.5 px-0 text-[11px] @min-[35rem]:w-13" onClick={() => { choose('select'); onConnect() }}><Waypoints className="size-5" />Connect</Button>}
        </div>
      )}

      <div className="flex items-center justify-between gap-2 px-2 py-1 text-xs text-muted">
        <span className="truncate pl-1">{trace ? trace.name + ' · ' + trace.devices.map(d => d.label).join(' / ') : 'Grid · 0.5 m'}</span>
        <div className="flex items-center">
          <Button size="icon" variant="ghost" aria-label="Zoom out" onClick={() => setManualView(zoomAt(view, center, 1.25))}><Minus className="size-4" /></Button>
          <Button size="icon" variant="ghost" aria-label="Zoom in" onClick={() => setManualView(zoomAt(view, center, 0.8))}><Plus className="size-4" /></Button>
          <Button size="icon" variant="ghost" aria-label="Fit plan" onClick={() => setManualView(null)}><Scan className="size-4" /></Button>
        </div>
      </div>
      <svg
        ref={attachSvg}
        viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
        className={`min-h-0 w-full flex-1 touch-none select-none focus:outline-none ${gesture?.kind === 'pan' && gesture.moved ? 'cursor-grabbing' : locked ? 'cursor-grab' : cursors[tool]}`}
        aria-label="Floor plan"
        role="img"
        // Focusable so Delete and Escape reach it after a click on the plan.
        tabIndex={-1}
        onKeyDown={(event) => {
          if (locked) return
          if ((event.key === 'Delete' || event.key === 'Backspace') && deletable > 0) removeSelection()
          if (event.key === 'Escape') choose('select')
        }}
        // Stops the browser's middle-click autoscroll so the middle button can pan.
        onMouseDown={(event) => {
          if (event.button === 1) event.preventDefault()
        }}
        onPointerDown={handleDown}
        onPointerLeave={() => setCursor(null)}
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

        {layout.rooms.map((room) => {
          const { x, y } = position(room)
          return (
            <g key={room.id}>
              <rect
                x={x}
                y={y}
                width={room.w}
                height={room.h}
                className={selected.has(room.id) ? 'fill-accent/5 stroke-accent' : 'fill-surface/50 stroke-foreground/85'}
                strokeWidth={0.16}
              />
              {room.id === picked.rooms[0]?.id && deletable === 1 && !locked && <rect x={x + room.w - 0.2} y={y + room.h - 0.2} width={0.4} height={0.4} className="fill-accent" />}
              <text x={x + room.w / 2} y={y + 0.85} textAnchor="middle" fontSize={0.58 * labelScale} className="fill-foreground font-medium">
                {room.name.length > room.w * 2.5 / labelScale ? room.name.slice(0, Math.floor(room.w * 2.5 / labelScale) - 1) + '…' : room.name}
                {room.h >= 2 && room.w >= 4 * labelScale && <tspan x={x + room.w / 2} dy={0.62 * labelScale} fontSize={0.46 * labelScale} className="fill-muted font-mono font-normal">
                  {formatSize(room.w, room.h)}{room.w >= 7 * labelScale && ' · ' + room.w * room.h / 4 + ' m²'}
                </tspan>}
              </text>
            </g>
          )
        })}
        {roomDraft && (
          <g>
            <rect x={roomDraft.x} y={roomDraft.y} width={roomDraft.w} height={roomDraft.h} className="fill-accent/5 stroke-accent" strokeWidth={0.08} strokeDasharray=".3 .2" />
            <text x={roomDraft.x + roomDraft.w / 2} y={roomDraft.y + roomDraft.h / 2} fontSize={0.5} textAnchor="middle" dominantBaseline="middle" className="fill-accent font-mono">
              {formatSize(roomDraft.w, roomDraft.h)}
            </text>
          </g>
        )}

        {[...layout.cables, ...(preview ?? [])].map((cable) => {
          const a = devices.get(cable.from)
          const b = devices.get(cable.to)
          if (!a || !b) return null
          const active = selected.has(cable.id) || highlighted === a.id || highlighted === b.id
          const proposed = preview?.includes(cable)
          const traced = trace?.cables.includes(cable)
          return (
            <path
              key={cable.id}
              d={cablePath(position(a), position(b), movedBends(cable))}
              fill="none"
              className={active || proposed ? 'stroke-success' : traced ? 'stroke-lit' : 'stroke-accent'}
              opacity={draft?.editing === cable || (trace && !traced && !proposed) ? 0.22 : 1}
              strokeWidth={active || traced ? 0.14 : 0.095}
              strokeDasharray={proposed ? '.25 .18' : undefined}
              strokeLinejoin="round"
            />
          )
        })}
        {single && movedBends(single)?.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={0.19} className="fill-success stroke-surface" strokeWidth={0.05} />)}
        {cableStart && (
          <path d={cablePath(cableStart, gesture?.kind === 'cable' ? gesture.at : cursor ?? draft?.via.at(-1) ?? cableStart, draft?.via)} fill="none" className="stroke-accent" strokeWidth={0.08} strokeDasharray=".1 .2" strokeLinecap="round" />
        )}

        {draft?.via.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={0.14} className="fill-accent" />)}
        {layout.devices.map((device) => {
          const { x, y } = position(device)
          const state = live?.[device.id]
          const lit = state?.kind === 'lamp' && state.lit
          const on = state?.kind === 'switch' && state.on
          const fault = state?.kind === 'outlet' && !state.readout.ok ? state.readout.text
            : state?.kind === 'lamp' && state.lit && !state.earthed ? 'NO PE' : null
          const { done, total } = boxProgress(device, layout, boxes)
          const tone = cableStart === device || highlighted === device.id || selected.has(device.id) ? 'stroke-accent text-accent fill-background'
            : lit || on || trace?.ids.has(device.id) ? 'stroke-lit text-lit fill-lit/25'
              : 'stroke-foreground text-foreground fill-background'
          return (
            <g key={device.id} transform={`translate(${x} ${y})`}>
              {lit && <circle r={2.2} fill="url(#plan-glow)" />}
              <g transform={`scale(${symbolScale})`}><g className={tone}><DeviceSymbol kind={device.kind} /></g>
              {!locked && total > 0 && <circle cx={0.42} cy={-0.42} r={0.11} className={done === total ? 'fill-success' : 'fill-warning'} />}
              <text x={0.55} y={-0.18} fontSize={0.54} paintOrder="stroke" strokeWidth={0.16} stroke="var(--color-viewport)" className={highlighted === device.id ? 'fill-accent font-mono' : 'fill-muted font-mono'}>{device.kind === 'supply' ? 'DB' : device.label}</text>
              {fault && <text x={0.58} y={0.68} fontSize={0.36} className="fill-warning font-mono">{fault}</text>}
              </g>
            </g>
          )
        })}
        {gesture?.kind === 'place' && gesture.at && (
          <g transform={`translate(${gesture.at.x} ${gesture.at.y})`} className="fill-background stroke-accent text-accent">
            <DeviceSymbol kind={gesture.device} />
          </g>
        )}

        {marquee && (
          <rect x={marquee.x} y={marquee.y} width={marquee.w} height={marquee.h} className="fill-accent/10 stroke-accent" strokeWidth={0.05} />
        )}

      </svg>

      <div className="flex min-h-12 flex-wrap items-center gap-1 border-t border-border bg-surface px-3 py-1 text-xs text-muted">
        <span className="min-w-32 flex-1" role="status">{problem || hint || guidance}</span>
        {!locked && !!draft?.via.length && <Button variant="ghost" onClick={() => setDraft({ ...draft, via: draft.via.slice(0, -1) })}>Back</Button>}
        {!locked && draft && <Button variant="ghost" onClick={() => choose('select')}><X className="size-4" />Cancel</Button>}
        {single && <Button variant="ghost" onClick={() => {
          choose('cable')
          setDraft({ from: single.from, via: [], editing: single })
        }}>Reroute</Button>}
        {!locked && deletable > 0 && <Button variant="ghost" size="icon" aria-label="Delete selection" onClick={removeSelection}><Trash2 className="size-4" /></Button>}
      </div>
    </div>
  )
}

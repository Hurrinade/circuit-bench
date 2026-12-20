import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import type { OrthographicCamera } from 'three'
import { delta, project, splitWall } from './joins'
import { distance, moveWall, samePoint, type Point, type Wall } from './model'
import { limits, withOpening, type Opening } from './openings'
import { draggedWall, gridAt, snap, type Handle } from './snap'

type Drag = { wall: Wall; handle: Handle; start: Point; pointer: number }
type Preview = { drag: Drag; next: Wall[] | null }

function splitPoint(point: Point, wall: Wall, zoom: number) {
  if (distance(project(point, wall), point) > Math.max(wall.thickness / 2, 20 / zoom)) return
  if (Math.min(distance(point, wall.a), distance(point, wall.b)) * zoom < 3) return
  const aligned = project(snap(point, [], gridAt(zoom)), wall)
  // At low zoom the entire segment may fit between two grid lines.
  return samePoint(aligned, wall.a) || samePoint(aligned, wall.b) ? project(point, wall) : aligned
}

function hit(point: Point, wall: Wall, zoom: number, touch: boolean): Handle | null {
  const a = distance(point, wall.a)
  const b = distance(point, wall.b)
  const radius = Math.min(touch ? 22 : 12, distance(wall.a, wall.b) * zoom / 3)
  if (Math.min(a, b) * zoom <= radius) return a < b ? 'a' : 'b'
  const gap = distance(point, project(point, wall))
  return gap <= Math.max(wall.thickness / 2, (touch ? 18 : 14) / zoom) ? 'body' : null
}

/** Intercept a selected wall or opening before MapControls starts panning. Pointer capture
 * keeps a drag alive outside the canvas. Only pointer-up writes to plan history. */
export function useWallDrag(walls: readonly Wall[], picked: Wall | undefined, onEdit: (walls: Wall[] | null) => void, opening?: Opening) {
  const camera = useRef<OrthographicCamera>(null)
  const active = useRef<Drag | null>(null)
  const [preview, setPreview] = useState<Preview | null>(null)
  const [split, setSplit] = useState<{ wall: Wall; point?: Point } | null>(null)
  // Changing the selection or switching to 3D exits split mode, even on a later reselect.
  if (split && split.wall !== picked) setSplit(null)
  const splitting = split !== null

  function position(event: PointerEvent, camera: OrthographicCamera) {
    const rect = event.currentTarget.getBoundingClientRect()
    return {
      x: camera.position.x + (event.clientX - rect.left - rect.width / 2) / camera.zoom,
      y: camera.position.z + (event.clientY - rect.top - rect.height / 2) / camera.zoom,
    }
  }

  function slide(wall: Wall, item: Opening, from: Point, to: Point) {
    const dx = distance(wall.a, project(to, wall)) - distance(wall.a, project(from, wall))
    const { start, end } = limits(wall, walls)
    const offset = Math.max(start, Math.min(end - item.width, Math.round((item.offset + dx) * 100) / 100))
    return withOpening(walls, wall, { ...item, offset })
  }

  function cancel() {
    active.current = null
    setPreview(null)
    setSplit(null)
  }

  function onKeyDown(event: KeyboardEvent) {
    if (!active.current && !splitting) return
    if (event.key === 'Escape' || event.key === 'Backspace' || event.key === 'Delete') {
      event.stopPropagation()
      event.preventDefault()
      cancel()
    }
  }

  function onPointerDownCapture(event: PointerEvent<HTMLDivElement>) {
    if (!picked || !camera.current || event.button !== 0) return
    if (!event.isPrimary) {
      cancel()
      return
    }
    const start = position(event, camera.current)
    const handle = hit(start, picked, camera.current.zoom, event.pointerType === 'touch')
    const along = distance(picked.a, project(start, picked))
    const hitOpening = picked.openings?.find(o => along >= o.offset && along <= o.offset + o.width)
    if (!splitting && hitOpening !== opening) return
    if (!handle && !(splitting && splitPoint(start, picked, camera.current.zoom))) return
    event.stopPropagation()
    event.currentTarget.focus()
    event.currentTarget.setPointerCapture(event.pointerId)
    active.current = { wall: picked, handle: handle ?? 'body', start, pointer: event.pointerId }
  }

  function onPointerMoveCapture(event: PointerEvent<HTMLDivElement>) {
    if (!picked || !camera.current) return
    const point = position(event, camera.current)
    const { zoom } = camera.current
    const drag = active.current
    if (splitting) {
      setSplit({ wall: picked, point: splitPoint(point, picked, zoom) })
      return
    }
    if (!drag || drag.pointer !== event.pointerId || drag.wall !== picked) return
    if (distance(drag.start, point) * zoom <= 4) return setPreview(null)
    if (opening) return setPreview({ drag, next: slide(picked, opening, drag.start, point) })
    const next = draggedWall(picked, drag.handle, delta(drag.start, point), walls, gridAt(zoom))
    setPreview({ drag, next: moveWall(walls, picked, next) })
  }

  function onPointerUpCapture(event: PointerEvent<HTMLDivElement>) {
    const drag = active.current
    if (!drag || drag.pointer !== event.pointerId) return
    const camera2d = camera.current
    cancel()
    if (!camera2d || picked !== drag.wall) return
    const end = position(event, camera2d)
    if (splitting) {
      const cut = splitPoint(end, picked, camera2d.zoom)
      if (!cut) return
      const parts = splitWall(picked, [cut])
      if (parts.length > 1) onEdit(walls.flatMap(w => w === picked ? parts : [w]))
      return
    }
    if (distance(drag.start, end) * camera2d.zoom <= 4) return
    if (opening) return onEdit(slide(picked, opening, drag.start, end))
    const next = draggedWall(picked, drag.handle, delta(drag.start, end), walls, gridAt(camera2d.zoom))
    if (samePoint(next.a, picked.a) && samePoint(next.b, picked.b)) return
    onEdit(moveWall(walls, picked, next))
  }

  return {
    camera, onKeyDown, splitting, cut: split?.point,
    toggleSplit: () => setSplit(picked && !splitting ? { wall: picked } : null),
    preview: preview?.drag.wall === picked ? preview : null,
    events: {
      onPointerDownCapture, onPointerMoveCapture, onPointerUpCapture,
      onPointerCancel: cancel,
      onLostPointerCapture: () => { if (active.current) cancel() },
    },
  }
}

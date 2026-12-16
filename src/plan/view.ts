import { planSize, type Layout, type Point } from './model'

/** The visible part of the plan, in cells; it becomes the SVG viewBox. */
export type View = { x: number; y: number; w: number; h: number }

// Zoom limits, as the visible width in cells.
const minWidth = 6
const maxWidth = planSize.w + 20
const margin = 2.5

/** Everything drawn plus a margin, kept inside the grid where it fits. */
export function fitView({ rooms, devices, cables }: Layout, aspect = 1.5): View {
  const minFit = aspect < 1 ? { w: 16, h: 20 } : { w: 24, h: 16 }
  const points = [...devices, ...cables.flatMap(cable => cable.via ?? [])]
  const xs = [...rooms.flatMap((room) => [room.x, room.x + room.w]), ...points.map((device) => device.x)]
  const ys = [...rooms.flatMap((room) => [room.y, room.y + room.h]), ...points.map((device) => device.y)]
  if (xs.length === 0) return { x: -0.5, y: -0.5, ...minFit }
  const left = Math.min(...xs) - margin
  const top = Math.min(...ys) - margin
  const width = Math.max(Math.max(...xs) + margin - left, minFit.w)
  const height = Math.max(Math.max(...ys) + margin - top, minFit.h)
  const w = Math.max(width, Math.min(planSize.w, height * aspect))
  const h = Math.max(height, Math.min(planSize.h, width / aspect))
  const center = { x: (left + Math.max(...xs) + margin) / 2, y: (top + Math.max(...ys) + margin) / 2 }
  return { x: inside(center.x - w / 2, w, planSize.w), y: inside(center.y - h / 2, h, planSize.h), w, h }
}

/** Shifts a span starting at `start` so it stays within [-0.5, size + 0.5] when it fits. */
function inside(start: number, span: number, size: number) {
  if (span >= size + 1) return start
  return Math.min(Math.max(start, -0.5), size + 0.5 - span)
}

/** Scales the view by `factor` (above 1 zooms out) keeping `anchor` in place on screen. */
export function zoomAt(view: View, anchor: Point, factor: number): View {
  const w = Math.min(maxWidth, Math.max(minWidth, view.w * factor))
  const scale = w / view.w
  return { x: anchor.x - (anchor.x - view.x) * scale, y: anchor.y - (anchor.y - view.y) * scale, w, h: view.h * scale }
}

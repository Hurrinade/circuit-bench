import { useRef, type PointerEvent } from 'react'
import { channelPath } from './cuts'
import { project } from './joins'
import { distance, wallHeight, type Point, type Wall } from './model'
import type { Face } from './mounts'

export function nearestChannel(wall: Wall, face: Face, p: Point, nearest: number) {
  const channels = wall.channels ?? []
  let pick: string | undefined
  for (const c of channels) {
    const route = channelPath(wall, c)
    if (route?.face !== face) continue
    for (const [i, b] of route.points.entries()) {
      if (!i) continue
      const gap = distance(p, project(p, { a: route.points[i - 1], b }))
      if (gap < nearest) {
        nearest = gap
        pick = c.id
      }
    }
  }
  return pick
}

type Trace = {
  wall: Wall
  face: Face
  points: Point[]
  progress: number
  setProgress: (distance: number) => void
  mark: (p: Point, reach: number) => void
  onStart: () => void
  onFinish: () => void
  disabled?: boolean
}

/** The chaser and cable use the same path and mirrored wall coordinates. */
export function useTrace({ wall, face, points, progress, setProgress, mark, onStart, onFinish, disabled }: Trace) {
  const drag = useRef<number | null>(null)
  const length = distance(wall.a, wall.b)
  const height = wall.height ?? wallHeight
  const scale = 520 / Math.max(length, height * 1.55)
  const w = length * scale, h = height * scale
  const x = (p: Point) => (face === 1 ? p.x : length - p.x) * scale
  const y = (p: Point) => h - p.y * scale
  const path = (ps: Point[]) => ps.map(p => x(p) + ',' + y(p)).join(' ')

  // Follow one leg at a time. Lifting the pointer pauses at the last traced point.
  const traced: Point[] = []
  let leg = 0
  let before = 0
  if (points.length) {
    traced.push(points[0])
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i]
      const len = distance(a, b)
      if (progress < before + len) {
        leg = i
        const t = (progress - before) / len
        traced.push({ x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) })
        break
      }
      before += len
      traced.push(b)
    }
  }

  function pointer(event: PointerEvent<SVGSVGElement>) {
    if (!event.isPrimary || disabled) return
    const matrix = event.currentTarget.getScreenCTM()!
    const pixel = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse())
    const p = { x: (face === 1 ? pixel.x : w - pixel.x) / scale, y: (h - pixel.y) / scale }
    const reach = (event.pointerType === 'touch' ? 23 : 15) / (matrix.a * scale)
    if (event.type === 'pointerdown') {
      if (event.button !== 0) return
      if (!leg || distance(p, traced.at(-1)!) > reach * 1.6) return mark(p, reach)
      onStart()
      event.currentTarget.setPointerCapture(event.pointerId)
      drag.current = event.pointerId
    }
    if (!leg || event.pointerId !== drag.current) return
    const a = points[leg - 1], b = points[leg]
    const len = distance(a, b)
    const along = ((b.x - a.x) * (p.x - a.x) + (b.y - a.y) * (p.y - a.y)) / len
    const across = Math.abs((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)) / len
    if (across > reach || along < 0 || along > len + reach) return
    if (along >= len - Math.min(len / 4, reach * 0.7)) {
      if (leg === points.length - 1) onFinish()
      else setProgress(before + len)
    } else setProgress(Math.max(progress, before + along))
  }

  const events = {
    onPointerDown: pointer, onPointerMove: pointer, onPointerUp: pointer,
    onLostPointerCapture: () => { drag.current = null },
  }
  return { w, h, x, y, scale, path, traced, leg, events, viewBox: `-36 -50 ${w + 72} ${h + 100}` }
}

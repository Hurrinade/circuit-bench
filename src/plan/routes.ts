import { metresPerCell, type Cable, type Device, type Layout, type Point } from './model'

/** One shared geometry for drawing, hit testing and cable estimates. */
export function route(a: Point, b: Point, via: Point[] = []) {
  const points = [a]
  for (const point of [...via, b]) {
    const previous = points[points.length - 1]
    if (previous.x !== point.x && previous.y !== point.y) points.push({ x: point.x, y: previous.y })
    points.push(point)
  }
  return points
}

export function cablePath(a: Point, b: Point, via?: Point[]) {
  return 'M' + route(a, b, via).map(p => `${p.x} ${p.y}`).join('L')
}

export function metres(layout: Layout, cables = layout.cables) {
  const devices = new Map(layout.devices.map(d => [d.id, d]))
  let length = 0
  for (const cable of cables) {
    const a = devices.get(cable.from)
    const b = devices.get(cable.to)
    if (!a || !b) continue
    const points = route(a, b, cable.via)
    for (let i = 1; i < points.length; i++) {
      length += Math.abs(points[i].x - points[i-1].x) + Math.abs(points[i].y - points[i-1].y)
    }
  }
  return length * metresPerCell
}

// Trace physical runs. Stop at the board so unrelated feeds stay separate.
export function circuits(layout: Layout) {
  const adjacent = new Map<string, Cable[]>()
  const board = layout.devices.find(d => d.kind === 'supply')?.id
  for (const cable of layout.cables) {
    for (const id of [cable.from, cable.to]) {
      const list = adjacent.get(id) ?? []
      list.push(cable)
      adjacent.set(id, list)
    }
  }
  const seen = new Set<string>()
  const groups = []
  for (const start of layout.cables) {
    if (seen.has(start.id)) continue
    const ids = new Set<string>()
    const cables: Cable[] = []
    const queue = [start]
    while (queue.length) {
      const cable = queue.pop()!
      if (seen.has(cable.id)) continue
      seen.add(cable.id)
      cables.push(cable)
      for (const id of [cable.from, cable.to]) {
        if (ids.has(id)) continue
        ids.add(id)
        if (id !== board) queue.push(...adjacent.get(id) ?? [])
      }
    }
    const devices = layout.devices.filter(d => ids.has(d.id))
    const lights = devices.some(d => d.kind === 'lamp' || d.kind === 'switch')
    const sockets = devices.some(d => d.kind === 'outlet')
    const name = lights && sockets ? 'Mixed' : lights ? 'Lighting' : sockets ? 'Sockets' : 'Branch'
    groups.push({ id: start.id, name, devices, cables, ids, fed: board !== undefined && ids.has(board) })
  }
  return groups
}

export type Circuit = ReturnType<typeof circuits>[number]

export function hasRun(layout: Layout, a: string, b: string) {
  return layout.cables.some(c => c.from === a && c.to === b || c.from === b && c.to === a)
}

/** A geometric preview only. Never change existing cables or choose terminals. */
export function proposedRuns(layout: Layout, source: Device, targets: Device[]) {
  const existing = layout.cables.filter(c => c.from === source.id || c.to === source.id)
  const available = source.kind === 'junction' ? Math.max(0, 3 - existing.length) : targets.length
  return targets.filter(d => d.kind !== 'supply' && d !== source &&
    !layout.cables.some(c => c.from === d.id || c.to === d.id))
    .slice(0, available).map(d => ({ id: 'preview-' + d.id, from: source.id, to: d.id }))
}

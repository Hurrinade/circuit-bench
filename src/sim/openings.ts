import { angle, distance, samePoint, wallHeight, type Point, type Wall } from './model'

export type Opening = NonNullable<Wall['openings']>[number]
export type OpeningKind = Opening['kind']

export function sill(opening: Opening) {
  return opening.kind === 'window' ? opening.sill : 0
}

/** Reserve the part of each end occupied by a return wall. Straight splits need no clearance. */
export function limits(wall: Wall, walls: readonly Wall[]) {
  const length = distance(wall.a, wall.b)
  function clearance(end: Point) {
    const direction = angle(end, end === wall.a ? wall.b : wall.a)
    let margin = 0
    for (const other of walls) {
      if (other.id === wall.id) continue
      const far = samePoint(end, other.a) ? other.b : samePoint(end, other.b) ? other.a : null
      if (!far) continue
      const turn = angle(end, far) - direction
      const sine = Math.abs(Math.sin(turn))
      if (sine < 1e-6) continue
      // The angled side intersects the two faces at different distances. Cap that
      // reach at the actual end of the return, especially for nearly straight joins.
      const cosine = Math.cos(turn)
      const reach = (other.thickness + wall.thickness * Math.abs(cosine)) / (2 * sine)
      const cap = Math.max(0, cosine) * distance(end, far) + (Math.abs(cosine) + sine) * other.thickness / 2
      margin = Math.max(margin, Math.min(reach, cap))
    }
    return margin
  }
  return { start: clearance(wall.a), end: length - clearance(wall.b) }
}

export function openingError(item: Opening, wall: Wall, walls: readonly Wall[]) {
  const { offset, width, height } = item
  const bottom = sill(item)
  const { start, end } = limits(wall, walls)
  if (![offset, width, height, bottom].every(Number.isFinite)) return 'Enter a number in each field.'
  if (width < 0.1 || height < 0.1) return 'Width and height must be at least 10 cm.'
  if (bottom < 0 || bottom + height > (wall.height ?? wallHeight) + 1e-6) return 'Keep the opening between floor and wall top.'
  if (offset < start - 1e-6 || offset + width > end + 1e-6) return 'Opening extends past a wall end or junction.'
  if (wall.openings?.some(o => o.id !== item.id && o.offset < offset + width - 1e-6 && offset < o.offset + o.width - 1e-6))
    return 'Doors and windows cannot overlap.'
}

/** Plan taps set the centre. Elevation starts in the widest free span. */
export function newOpening(kind: OpeningKind, wall: Wall, walls: readonly Wall[], center?: number): Opening {
  let { start, end } = limits(wall, walls)
  if (center === undefined) {
    let left = start
    let widest = 0
    for (const o of [...(wall.openings ?? []), { offset: end, width: 0 }]) {
      if (o.offset - left > widest) {
        start = left
        widest = o.offset - left
      }
      left = o.offset + o.width
    }
    end = start + widest
    center = (start + end) / 2
  }
  const width = Math.max(0.1, Math.min(kind === 'door' ? 0.9 : 1.4, end - start))
  const offset = Math.max(start, Math.min(end - width, Math.round((center - width / 2) * 100) / 100))
  const top = Math.min(2.1, wall.height ?? wallHeight)
  const base = { id: crypto.randomUUID(), offset, width }
  return kind === 'door'
    ? { ...base, kind, height: top, hinge: 'left', flipped: false }
    : { ...base, kind, height: Math.min(top, 1.2), sill: Math.max(0, top - 1.2) }
}

export function withOpening(walls: readonly Wall[], wall: Wall, item: Opening) {
  const openings = [...(wall.openings ?? []).filter(o => o.id !== item.id), item].sort((a, b) => a.offset - b.offset)
  return walls.map(w => w === wall ? { ...wall, openings } : w)
}

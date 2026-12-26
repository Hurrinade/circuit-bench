import clip, { type Paths } from 'clipper-lib'
import { useMemo } from 'react'
import { Color, ShapeUtils, Vector2 } from 'three'
import { channelPath, span, type Stroke } from './cuts'
import { distance, wallHeight, type Wall } from './model'
import { sill } from './openings'

// Same integer scale as the room footprints.
const units = 100_000
function point(x: number, y: number) {
  return { X: Math.round(x * units), Y: Math.round(y * units) }
}
function rect(left: number, bottom: number, right: number, top: number) {
  return [point(left, bottom), point(right, bottom), point(right, top), point(left, top)]
}

function difference(solid: Paths, holes: Paths) {
  const cutter = new clip.Clipper()
  cutter.AddPaths(solid, clip.PolyType.ptSubject, true)
  if (holes.length) cutter.AddPaths(holes, clip.PolyType.ptClip, true)
  const result = new clip.PolyTree()
  const fill = clip.PolyFillType.pftNonZero
  cutter.Execute(clip.ClipType.ctDifference, result, fill, fill)
  return clip.JS.PolyTreeToExPolygons(result)
}

/** Tessellate exposed surfaces only. Each change in cut depth exposes a ledge,
 * with deeper cuts subtracted so a groove can open into a round recess. */
function surfaces(wall: Wall, start: number, length: number, color: string, strokes?: Stroke[]) {
  const plaster = new Color(color)
  const bed = new Color('#73655a')
  const edge = new Color('#504740')
  const positions: number[] = []
  const colors: number[] = []
  const outside = rect(start, 0, start + length, wall.height ?? wallHeight)
  const holes = (wall.openings ?? []).map(o => rect(o.offset, sill(o), o.offset + o.width, sill(o) + o.height))
  const half = wall.thickness / 2
  function vertex(v: Vector2, z: number, tint: Color) {
    positions.push(v.x, v.y, z)
    colors.push(tint.r, tint.g, tint.b)
  }
  const vectors = (ring: Paths[number]) => ring.map(p => new Vector2(p.X / units, p.Y / units))
  function cap(paths: Paths, remove: Paths, z: number, sign: number, tint: Color) {
    for (const poly of difference(paths, remove)) {
      const outer = vectors(poly.outer)
      const inner = poly.holes.map(vectors)
      const triangles = ShapeUtils.triangulateShape(outer, inner)
      const points = outer.concat(...inner)
      for (const [a,b,c] of triangles) {
        vertex(points[a], z, tint)
        vertex(points[sign > 0 ? b : c], z, tint)
        vertex(points[sign > 0 ? c : b], z, tint)
      }
    }
  }
  function sides(paths: Paths, remove: Paths, low: number, high: number, tint: Color) {
    for (const poly of difference(paths, remove)) {
      for (const ring of [poly.outer, ...poly.holes]) {
        const points = vectors(ring)
        let a = points.at(-1)!
        for (const b of points) {
          vertex(a, low, tint)
          vertex(b, low, tint)
          vertex(b, high, tint)
          vertex(a, low, tint)
          vertex(b, high, tint)
          vertex(a, high, tint)
          a = b
        }
      }
    }
  }
  sides([outside], holes, -half, half, plaster)
  for (const face of [1,-1] as const) {
    const cuts: { depth: number; path: Paths[number] }[] = []
    for (const m of wall.mounts ?? []) {
      if (!m.recess || m.face !== face) continue
      const { diameter, depth } = m.recess
      cuts.push({ depth, path: Array.from({ length: 48 }, (_, i) => {
        const angle = i * Math.PI / 24
        return point(m.offset + diameter / 2 * Math.cos(angle), m.height + diameter / 2 * Math.sin(angle))
      }) })
    }
    for (const c of wall.channels ?? []) {
      const route = channelPath(wall, c)
      if (route?.face !== face) continue
      const { points } = route
      for (let i = 1; i < points.length; i++) {
        const { left, bottom, right, top } = span(points[i - 1], points[i], c.width / 2)
        cuts.push({ depth: c.depth, path: rect(left, bottom, right, top) })
      }
    }
    for (const stroke of strokes ?? []) {
      if (stroke.face !== face || stroke.wallId !== wall.id) continue
      const { left, bottom, right, top } = span(stroke.a, stroke.b, stroke.route.width / 2)
      cuts.push({ depth: stroke.route.depth, path: rect(left, bottom, right, top) })
    }
    let paths = cuts.map(c => c.path)
    let z = face * half
    cap([outside], [...holes, ...paths], z, face, plaster)
    for (const depth of [...new Set(cuts.map(c => c.depth))].sort((a,b) => a - b)) {
      const next = face * (half - depth)
      const deeper = cuts.filter(c => c.depth > depth).map(c => c.path)
      sides(paths, [], Math.max(z, next), Math.min(z, next), edge)
      cap(paths, deeper, next, face, bed)
      paths = deeper
      z = next
    }
  }
  return { positions, colors }
}

export function CutSolid({ wall, strokes, start = 0, length = distance(wall.a, wall.b), color = '#e7e4dc' }: {
  wall: Wall; strokes?: Stroke[]; start?: number; length?: number; color?: string
}) {
  const { positions, colors } = useMemo(() => surfaces(wall, start, length, color, strokes), [wall, start, length, color, strokes])
  return <mesh>
    <bufferGeometry key={positions.length} onUpdate={g => g.computeVertexNormals()}>
      <float32BufferAttribute attach="attributes-position" args={[positions, 3]} />
      <float32BufferAttribute attach="attributes-color" args={[colors, 3]} />
    </bufferGeometry>
    <meshStandardMaterial vertexColors roughness={0.94} flatShading />
  </mesh>
}

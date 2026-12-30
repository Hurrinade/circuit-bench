import { Grid, Html, MapControls, OrbitControls, OrthographicCamera, PerspectiveCamera } from '@react-three/drei'
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { useRef, useState, type ComponentRef } from 'react'
import { Move, Scissors } from 'lucide-react'
import type { Stroke } from './cuts'
import { WallMesh } from './WallMesh'
import { project } from './joins'
import type { Face, MountKind } from './mounts'
import type { OpeningKind } from './openings'
import type { useWallDrag } from './useWallDrag'
import type { detectRooms, Room } from './rooms'
import { RoomFloor } from './RoomFloor'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { alignments, endpoint, gridAt, nearestWall, snap } from './snap'
import { angle, decimal, degrees, distance, extent, formatLength, lengthRange, parseDecimal, samePoint, thicknesses, wallBox, wallHeight, type Point, type Wall, type WallKind } from './model'

export type View = '2d' | '3d'
export type Tool = 'select' | 'wall' | OpeningKind | MountKind
/** The wall chain being drawn: its first corner, to close a loop, and its last one. */
export type Chain = { first: Point; last: Point; length: string }

// Palette values from globals.css. Plaster reuses --color-plastic.
const colors = { viewport: '#171b22', accent: '#a9dcff', cell: '#303641', section: '#4b5361', plaster: '#e7e4dc' }

/** Pointer travel in pixels past which a press counts as a pan or orbit, not a tap. */
const tapSlop = 4

type SceneProps = {
  frame?: string
  highlighted?: ReadonlySet<string>
  children?: React.ReactNode
  strokes?: Stroke[]
  view: View
  walls: readonly Wall[]
  tool: Tool
  kind: WallKind
  chain: Chain | null
  selected: string | Room | null
  floor: ReturnType<typeof detectRooms>
  drag: ReturnType<typeof useWallDrag>
  cutaway: boolean
  showAreas: boolean
  onMount: (wall: Wall | undefined, along: number, face: Face) => void
  onOpening: (wall: Wall | undefined, center: number) => void
  onFinish: () => void
  onLength: (length: string) => void
  onPlace: (point: Point) => void
  onSelect: (selection: string | Room | null) => void
}

/**
 * The floor as one three.js scene. The 2D view is a top-down orthographic camera over the same
 * meshes, so drawing, picking and later drilling share one coordinate system in both views.
 * In 2D the selected wall takes priority over camera panning.
 */
export function Scene({ frame, highlighted, children, strokes, view, walls, tool, kind, chain, selected, floor, drag, cutaway, showAreas, onPlace, onSelect, onMount, onOpening, onFinish, onLength }: SceneProps) {
  const [scale, setPixels] = useState<number | null>(null)
  const pixels = scale ?? 50
  const grid = gridAt(pixels)
  const surface = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const [cursor, setCursor] = useState<Point | null>(null)
  const length = chain?.length ? parseDecimal(chain.length) : null
  const invalid = length !== null && !(length >= lengthRange.min && length <= lengthRange.max)
  const point = chain ? endpoint(chain.last, cursor, invalid ? null : length) : cursor
  const draft = chain && point && !samePoint(chain.last, point)
    ? { id: 'draft', a: chain.last, b: point, thickness: thicknesses[kind] }
    : null
  const shown = drag.preview?.next ?? walls
  const picked = shown.find(wall => wall.id === selected)
  const moving = drag.preview?.drag.handle === 'body'

  function hover(event: ThreeEvent<PointerEvent>) {
    // Keep the preview steady while moving to Place. A tap can still aim a typed length.
    if (chain?.length && document.activeElement === input.current) return
    if (tool !== 'wall' || event.buttons || event.pointerType === 'touch') return
    const next = snap({ x: event.point.x, y: event.point.z }, walls, grid, chain?.last)
    if (!cursor || !samePoint(cursor, next)) setCursor(next)
  }

  function place(next: Point) {
    if (invalid) return
    setCursor(null)
    onPlace(next)
    surface.current?.focus()
  }

  function tap(event: ThreeEvent<MouseEvent>, room: Room | null = null) {
    if (event.delta > tapSlop) return
    const raw = { x: event.point.x, y: event.point.z }
    if (tool === 'select') {
      event.stopPropagation()
      // The mesh handles direct hits. Give thin walls a larger touch target on the plan.
      const near = view === '2d' && nearestWall(raw, walls, 12 / pixels)
      if (!near) return onSelect(room)
      const along = distance(near.a, project(raw, near))
      const item = near.openings?.find(o => along >= o.offset && along <= o.offset + o.width)
      return onSelect(item?.id ?? near.id)
    }
    if (tool === 'window' || tool === 'door') {
      const wall = nearestWall(raw, walls, Math.max(18 / pixels, ...walls.map(w => w.thickness / 2)))
      return onOpening(wall, wall ? distance(wall.a, project(raw, wall)) : 0)
    }
    if (tool !== 'wall') {
      const wall = nearestWall(raw, walls, Math.max(24 / pixels, ...walls.map(w => w.thickness / 2)))
      if (!wall) return onMount(undefined, 0, 1)
      const foot = project(raw, wall)
      const side = (wall.b.x - wall.a.x) * (raw.y - foot.y) - (wall.b.y - wall.a.y) * (raw.x - foot.x)
      return onMount(wall, distance(wall.a, foot), side < 0 ? -1 : 1)
    }
    const next = snap(raw, walls, grid, chain?.last)
    place(chain ? endpoint(chain.last, next, length) ?? next : next)
  }

  return (
    <div className="relative isolate flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden" onKeyDown={event => {
      drag.onKeyDown(event)
      if (!chain || event.metaKey || event.ctrlKey || event.altKey || event.target !== surface.current) return
      if (/^[0-9.,]$/.test(event.key)) {
        event.preventDefault()
        onLength(event.key)
        input.current?.focus()
      } else if (event.key === 'Enter' && draft) place(draft.b)
    }}>
      <div ref={surface} {...drag.events} tabIndex={-1} onPointerDown={() => surface.current?.focus()}
        className={cn('min-h-0 flex-1 touch-none focus:outline-none', (tool !== 'select' || drag.splitting) && 'cursor-crosshair', drag.preview && 'cursor-grabbing')}>
        <Canvas frameloop="demand" dpr={[1, 2]} fallback={<p className="p-5 text-sm text-muted">This browser could not open the 3D view.</p>}>
          <color attach="background" args={[colors.viewport]} />
          <hemisphereLight args={['#f4f7ff', '#2a2f37', 1.4]} />
          <directionalLight position={[6, 10, 4]} intensity={1.8} />
          <Rig key={view + (frame ?? '')} view={view} walls={walls} onScale={setPixels} cameraRef={drag.camera} />
          <Grid infiniteGrid cellSize={grid.step} sectionSize={grid.section} cellThickness={0.7} cellColor={colors.cell} sectionColor={colors.section} fadeDistance={300} position-y={view === '2d' ? 0.003 : -0.02} />
          {/* Invisible ground that turns pointer rays into plan points. */}
          <mesh rotation-x={-Math.PI / 2} onPointerMove={hover} onPointerOut={() => { if (!chain) setCursor(null) }} onClick={tap}>
            <planeGeometry args={[400, 400]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
          {floor.rooms.map((room, i) => (
            <RoomFloor key={i} room={room} number={i + 1} selected={room === selected} plan={view === '2d'}
              showAreas={showAreas && scale !== null} pixels={pixels} onClick={tool === 'select' ? event => tap(event, room) : undefined} />
          ))}
          {view === '2d' && scale !== null && floor.ends.map(({ point: end, gap }, i) => (
            <Html key={i} center position={[end.x, 0, end.y]} wrapperClass="pointer-events-none" zIndexRange={[2, 1]}>
              <div className="relative size-4 rounded-full border-2 border-warning bg-viewport/70 ring-1 ring-viewport">
                {gap !== undefined && <span className="absolute bottom-5 left-1/2 -translate-x-1/2 rounded-sm bg-background/90 px-1.5 py-0.5 font-mono text-[11px] whitespace-nowrap text-warning">
                  {decimal(gap * 100)} cm gap
                </span>}
              </div>
            </Html>
          ))}
          {shown.map(wall => (
            <WallMesh strokes={strokes} pixels={scale} key={wall.id} wall={wall} walls={shown} plan={view === '2d'} highlighted={highlighted?.has(wall.id)}
              selected={typeof selected === 'string' ? selected : undefined}
              outward={cutaway ? floor.exterior.get(wall.id) : undefined}
              onSelect={tool === 'select' ? onSelect : undefined} />
          ))}
          {scale !== null && children}
          {picked && <>
            {view === '2d' ? <WallHandles wall={picked} drag={drag} walls={shown} pixels={pixels} /> : <>
              <Length wall={picked} />
              <Marker point={picked.a} height={picked.height} hollow />
              <Marker point={picked.b} height={picked.height} />
            </>}
          </>}
          {tool === 'wall' && <>
            {chain && <Marker point={chain.last} hollow />}
            {point && <Marker point={point} />}
            {draft && <Ghost wall={draft} walls={walls} />}
            {point && view === '2d' && <Guides point={point} start={draft?.a} walls={walls} pixels={pixels} />}
          </>}
        </Canvas>
      </div>
      <Scale pixels={pixels} step={grid.step} view={view} />
      {picked && view === '2d' && (
        <div className="flex shrink-0 items-center justify-between gap-1 border-t bg-surface px-2 text-xs text-muted">
          <span>{drag.splitting ? 'Tap where to split.' : drag.preview
            ? drag.preview.next ? <>
              {moving && <span className="font-mono text-accent">{formatLength(distance(drag.preview.drag.wall.a, picked.a))} · </span>}
              Release to move<span className="pointer-coarse:hidden"> · Esc to cancel</span>
            </> : 'Cannot collapse a wall'
            : 'Hollow dot marks the start'}</span>
          <Button variant="ghost" className="shrink-0 gap-1.5 px-2 text-xs text-accent" aria-pressed={drag.splitting}
            onClick={() => { drag.toggleSplit(); surface.current?.focus() }}>
            <Scissors className="size-4" />{drag.splitting ? 'Cancel' : 'Split wall'}
          </Button>
        </div>
      )}
      {chain && <form className="absolute inset-x-0 bottom-3 z-10 mx-auto flex w-fit max-w-full items-center gap-1 rounded-md border bg-surface p-1 shadow-lg"
        onSubmit={event => { event.preventDefault(); if (draft) place(draft.b) }}>
        {invalid && <span role="alert" className="absolute bottom-full left-0 mb-1 bg-background px-2 py-1 text-xs text-warning">Enter {lengthRange.min} to {lengthRange.max} m</span>}
        <label className="relative min-w-0">
          <Input ref={input} inputMode="decimal" aria-label="Wall length" aria-invalid={invalid} value={chain.length}
            onChange={event => onLength(event.target.value)} placeholder="Length"
            className="w-26 max-w-full pr-6 font-mono text-base aria-invalid:border-warning" />
          <span className="absolute inset-y-0 right-2 flex items-center text-xs text-muted">m</span>
        </label>
        <Button type="submit" disabled={!length || invalid}>Place</Button>
        <Button variant="ghost" onClick={onFinish}>Finish</Button>
      </form>}
    </div>
  )
}

function Scale({ pixels, step, view }: { pixels: number; step: number; view: View }) {
  const size = pixels < 18 ? 5 : pixels < 95 ? 1 : pixels < 190 ? 0.5 : 0.25
  const width = size * pixels
  return (
    <div className="pointer-events-none absolute top-2 right-2 flex items-center gap-2 bg-viewport/90 px-2 py-1 font-mono text-[11px] text-muted">
      Grid {step === 1 ? '1 m' : `${step * 100} cm`}
      {view === '2d' && <>
        <svg width={width} height="8" className="text-foreground">
          <path d={`M.5 0v7H${width - 0.5}V0`} fill="none" stroke="currentColor" />
        </svg>
        {formatLength(size)}
      </>}
    </div>
  )
}

function Marker({ point, height = wallHeight, hollow, handle }: { point: Point; height?: number; hollow?: boolean; handle?: boolean }) {
  return (
    <Html center position={[point.x, height + 0.01, point.y]} wrapperClass="pointer-events-none" zIndexRange={[3, 2]}>
      <div className={cn('size-2.5 rounded-full border-2', handle && 'size-4', hollow ? 'border-accent bg-viewport' : 'border-viewport bg-accent')} />
    </Html>
  )
}

function WallHandles({ wall, drag, walls, pixels }: {
  wall: Wall; drag: ReturnType<typeof useWallDrag>; walls: readonly Wall[]; pixels: number
}) {
  const { preview, cut } = drag
  const original = preview?.drag.wall
  const moving = preview?.drag.handle === 'body'
  const length = distance(wall.a, wall.b)
  const vertical = Math.abs(wall.b.y - wall.a.y) > Math.abs(wall.b.x - wall.a.x)
  const middle = [(wall.a.x + wall.b.x) / 2, wall.height ?? wallHeight, (wall.a.y + wall.b.y) / 2] as const
  return <>
    {original && <Guides point={original.b} start={original.a} walls={[]} pixels={pixels} />}
    {preview && walls.map(other => {
      if (other === wall || distance(other.a, other.b) * pixels < 65) return null
      const connected = [other.a, other.b].some(p => samePoint(p, wall.a) || samePoint(p, wall.b))
      return connected && <Length key={other.id} wall={other} />
    })}
    <Marker point={wall.a} hollow handle />
    <Marker point={wall.b} handle />
    {cut ? <>
      <Marker point={cut} handle />
      <Length wall={{ ...wall, b: cut }} />
      <Length wall={{ ...wall, a: cut }} />
    </> : !drag.splitting && <Html center position={[...middle]} wrapperClass="pointer-events-none" zIndexRange={[4, 3]}>
      <div className="relative flex size-7 items-center justify-center">
        {length * pixels > 56 && <Move className="size-7 rounded-full border border-viewport bg-accent p-1 text-accent-foreground" />}
        {!moving && <span className={cn('absolute whitespace-nowrap rounded-sm bg-background/90 px-1.5 py-0.5 font-mono text-xs text-foreground select-none',
          vertical ? 'left-8' : 'bottom-8')}>
          {formatLength(length)}
        </span>}
      </div>
    </Html>}
  </>
}

function Guides({ point, start, walls, pixels }: { point: Point; start?: Point; walls: readonly Wall[]; pixels: number }) {
  const guides = alignments(point, walls)
  if (start && !guides.some(p => samePoint(p, start))) guides.push(start)
  if (!guides.length) return null
  const positions = guides.flatMap(from => [from.x, 0, from.y, point.x, 0, point.y])
  const lengths = guides.flatMap(from => [0, distance(from, point)])
  return (
    <lineSegments renderOrder={2} frustumCulled={false}>
      <bufferGeometry>
        <float32BufferAttribute attach="attributes-position" args={[positions, 3]} />
        <float32BufferAttribute attach="attributes-lineDistance" args={[lengths, 1]} />
      </bufferGeometry>
      <lineDashedMaterial color={colors.accent} dashSize={5 / pixels} gapSize={4 / pixels} depthTest={false} transparent />
    </lineSegments>
  )
}

/** Frames the walls once per view. 2D pans and zooms over the plan; 3D orbits above the floor. */
export function Rig({ view, walls, onScale, cameraRef }: {
  view: View; walls: readonly Wall[]; onScale: (pixels: number) => void
  cameraRef?: ReturnType<typeof useWallDrag>['camera']
}) {
  const viewport = useThree((state) => state.size)
  const [{ center, size, height }] = useState(() => ({
    ...extent(walls), height: Math.max(0, ...walls.map(w => w.height ?? wallHeight)),
  }))
  const pixels = Math.min(viewport.width, viewport.height)
  const target = [center.x, view === '2d' ? 0 : height / 2, center.y] as const

  // Sample only on demand-rendered frames. Perspective scale is measured at the orbit target.
  const orbit = useRef<ComponentRef<typeof OrbitControls>>(null)
  const previous = useRef(0)
  useFrame(({ camera, viewport, events }) => {
    // Html overlays need the canvas event target before mounting their portals.
    if (!events.connected) return
    const scale = view === '2d' ? camera.zoom : viewport.getCurrentViewport(camera, orbit.current?.target).factor
    const pixels = Math.max(1, Math.round(scale))
    if (pixels === previous.current) return
    previous.current = pixels
    onScale(pixels)
  })

  if (view === '2d') return <>
    {/* Screen up is -z so plan y runs down the screen, as in the drawn plan. */}
    <OrthographicCamera ref={cameraRef} makeDefault position={[center.x, 50, center.y]} up={[0, 0, -1]} zoom={pixels / size} near={0.1} far={200} />
    <MapControls enableDamping={false} makeDefault target={target} enableRotate={false} screenSpacePanning zoomToCursor minZoom={5} maxZoom={400} />
  </>
  // Frame the full wall height and keep the horizontal field of view on narrow phones.
  const span = Math.hypot(size, height) * 1.4
  const fov = 2 * Math.atan(Math.tan(Math.PI / 8) * viewport.height / pixels) * 180 / Math.PI
  return <>
    <PerspectiveCamera makeDefault fov={fov} near={0.1} far={1000}
      position={[center.x + span * 0.45, height / 2 + span * 0.75, center.y + span * 0.85]} />
    <OrbitControls ref={orbit} makeDefault target={target} maxPolarAngle={Math.PI / 2 - 0.05} minDistance={1} maxDistance={Math.max(150, span * 2)} zoomToCursor />
  </>
}

/** The wall the next tap would build, with its length. */
function Ghost({ wall, walls }: { wall: Wall; walls: readonly Wall[] }) {
  const box = wallBox(wall, [...walls, wall])
  return <>
    <mesh position={box.position} rotation-y={box.turn}>
      <boxGeometry args={box.size} />
      <meshStandardMaterial color={colors.accent} transparent opacity={0.45} depthWrite={false} />
    </mesh>
    <Length wall={wall} drawing />
  </>
}

function Length({ wall, drawing }: { wall: Wall; drawing?: boolean }) {
  return (
    <Html position={[(wall.a.x + wall.b.x) / 2, (wall.height ?? wallHeight) + 0.2, (wall.a.y + wall.b.y) / 2]} center wrapperClass="pointer-events-none" zIndexRange={[2, 1]}
      className="pointer-events-none whitespace-nowrap rounded-sm bg-background/85 px-1.5 py-0.5 font-mono text-[11px] text-foreground select-none">
      {formatLength(distance(wall.a, wall.b))}
      {drawing && <span className="ml-2 text-accent">{Math.round(degrees(angle(wall.a, wall.b))) % 360}°</span>}
    </Html>
  )
}

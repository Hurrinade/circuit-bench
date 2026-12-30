import { Html } from '@react-three/drei'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { Fragment, useRef, useState } from 'react'
import { Raycaster, Vector3, type Group, type Object3D } from 'three'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { diameter } from './cables'
import { CableMeshes, Jacket } from './CableMeshes'
import type { Stroke } from './cuts'
import { CutSolid } from './CutSolid'
import { DeviceSymbol } from './DeviceEditor'
import { fittings, type Mount } from './mounts'
import { decimal, distance, wallBox, type Point, type Wall } from './model'
import { sill, type Opening } from './openings'

type Props = {
  wall: Wall
  strokes?: Stroke[]
  onDevice?: (id: string) => void
  walls: readonly Wall[]
  selected?: string
  highlighted?: boolean
  plan: boolean
  pixels: number | null
  outward?: Point
  onSelect?: (id: string) => void
}

const accent = '#a9dcff'
const plaster = '#e7e4dc'

function visible(object: Object3D): boolean {
  return object.visible && (!object.parent || visible(object.parent))
}

/** In wall coordinates x starts at the first corner and y at the floor.
 * Keep the lintel and sill in 3D only, so the plan shows a clear opening. */
export function WallMesh({ wall, strokes, onDevice, walls, selected, highlighted, plan, pixels, outward, onSelect }: Props) {
  const box = wallBox(wall, walls)
  const [length, height, depth] = box.size
  const openings = wall.openings ?? []
  const active = openings.find(o => o.id === selected)
  const picked = selected === wall.id
  const color = picked || highlighted ? accent : plaster
  const devices = wall.mounts ?? []
  const cut = !plan && (strokes?.some(s => s.wallId === wall.id) || !!wall.channels?.length || devices.some(m => m.recess))
  const inspecting = devices.some(m => m.id === selected)
  const full = useRef<Group>(null)
  const low = useRef<Group>(null)
  useFrame(({ camera }) => {
    // Leaving cutaway unmounts the low mesh. Restore the full wall on that frame too.
    if (!full.current) return
    const front = !picked && !inspecting && !active && !!outward && (camera.position.x - box.position[0]) * outward.x
      + (camera.position.z - box.position[2]) * outward.y > 0
    full.current.visible = !front
    if (low.current) low.current.visible = front
  })

  function select(id: string, pick = onSelect) {
    return pick ? (event: ThreeEvent<MouseEvent>) => {
      // Three's raycaster also hits hidden groups in the cutaway.
      if (event.delta > 4 || !visible(event.object)) return
      event.stopPropagation()
      pick(id)
    } : undefined
  }

  const start = -box.before
  function block(x: number, width: number, bottom: number, top: number) {
    if (width <= 1e-6 || top <= bottom) return null
    return <mesh position={[x + width / 2, (top + bottom) / 2, 0]} onClick={select(wall.id)}>
      <boxGeometry args={[width, top - bottom, depth]} />
      <meshStandardMaterial color={color} roughness={0.9} />
    </mesh>
  }
  function sides(top: number, cuts: Opening[]) {
    let left = start
    const spans = cuts.map(o => {
      const wall = block(left, o.offset - left, 0, top)
      left = o.offset + o.width
      return wall
    })
    spans.push(block(left, length + start - left, 0, top))
    return spans.map((span, i) => <Fragment key={i}>{span}</Fragment>)
  }
  return <group position={[wall.a.x, 0, wall.a.y]} rotation-y={box.turn}>
    <group ref={full}>
      {cut ? <group onClick={select(wall.id)}>
        <CableMeshes wall={wall} />
        {strokes?.map(({ wallId, a, b, face, route }, i) => {
          if (wallId !== wall.id || !route.cable) return null
          const radius = diameter[route.cable.section] / 2
          return <group key={i} position-z={face * (depth / 2 - radius)}><Jacket points={[a, b]} radius={radius} /></group>
        })}
        <CutSolid wall={wall} strokes={strokes} start={start} length={length} color={color} />
      </group> : sides(height, openings)}
      {devices.map((m, i) => {
        if (!plan) return <group key={m.id} position={[m.offset, m.height, m.face * depth / 2]}
          rotation-y={m.face === 1 ? 0 : Math.PI} onClick={select(m.id, onDevice ?? onSelect)}>
          <Plate item={m} selected={selected === m.id} pixels={pixels ?? 50} />
          {pixels && fittings[m.kind].size * pixels < 18 && <PlateLabel item={m} selected={selected === m.id} onSelect={onDevice ?? onSelect} />}
        </group>
        if (!pixels) return null
        // At plan scale, stacked devices share a position. Fan their symbols out from the face.
        const row = devices.slice(0, i).filter(o => o.face === m.face && Math.abs(o.offset - m.offset) * pixels < 24).length
        const z = m.face * (depth / 2 + (17 + row * 26) / pixels)
        const chosen = selected === m.id
        return <group key={m.id} position={[m.offset, height + 0.1, z]}>
          <mesh onClick={select(m.id, onDevice ?? onSelect)}>
            <boxGeometry args={[26 / pixels, 0.01, 26 / pixels]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
          <Html center wrapperClass="pointer-events-none" zIndexRange={[6, 5]}>
            <svg viewBox="-12 -12 24 24" className={chosen ? 'size-6 rounded-full text-accent ring-2 ring-accent ring-offset-2 ring-offset-viewport' : 'size-6 text-foreground'}>
              <DeviceSymbol kind={m.kind} />
            </svg>
            {chosen && <span className="absolute top-full left-1/2 mt-1 -translate-x-1/2 rounded-sm bg-background/90 px-1 font-mono text-xs whitespace-nowrap text-accent">{m.label}</span>}
          </Html>
        </group>
      })}
      {openings.map(o => (
        <group key={o.id} position-x={o.offset}>
          {!plan && !cut && <>
            {block(0, o.width, 0, sill(o))}
            {block(0, o.width, sill(o) + o.height, height)}
          </>}
          <group onClick={select(o.id)}>
            <OpeningMesh item={o} depth={depth} plan={plan} selected={active === o} />
          </group>
          {plan && active === o && <Html center position={[o.width / 2, height + 0.1, (o.kind === 'door' && o.flipped ? -1 : 1) * (depth / 2 + 0.34)]}
            wrapperClass="pointer-events-none" zIndexRange={[4, 3]}>
            <span className="whitespace-nowrap rounded-sm bg-background/90 px-2 py-1 font-mono text-[11px] text-accent">
              {decimal(o.offset * 100)} · <b>{decimal(o.width * 100)}</b> · {decimal((distance(wall.a, wall.b) - o.offset - o.width) * 100)} cm
            </span>
          </Html>}
        </group>
      ))}
    </group>
    {outward && <group ref={low} visible={false}>{sides(Math.min(0.3, height), openings.filter(o => sill(o) < 0.3))}</group>}
  </group>
}

export function OpeningMesh({ item, depth, plan, selected }: { item: Opening; depth: number; plan: boolean; selected: boolean }) {
  const { width, height } = item
  const color = selected ? accent : plaster
  const frame = Math.min(0.045, width / 5, height / 5)
  function bar(x: number, y: number, w: number, h: number, d: number) {
    return <mesh position={[x, y, 0]}>
      <boxGeometry args={[w, h, d]} />
      <meshStandardMaterial color={color} />
    </mesh>
  }
  if (item.kind === 'window') return <group position-y={plan ? 0 : item.sill}>
    <mesh position={[width / 2, height / 2, 0]}>
      <boxGeometry args={[width, height, plan ? depth : 0.012]} />
      <meshStandardMaterial color={accent} transparent opacity={selected ? 0.7 : 0.36} depthWrite={false} />
    </mesh>
    {bar(frame / 2, height / 2, frame, height, depth)}
    {bar(width - frame / 2, height / 2, frame, height, depth)}
    {bar(width / 2, height / 2, frame, height, depth * 0.7)}
    {bar(width / 2, height - frame / 2, width, frame, plan ? depth * 0.22 : depth * 0.7)}
    {!plan && bar(width / 2, frame / 2, width, frame, depth + 0.04)}
  </group>

  const right = item.hinge === 'right'
  const side = item.flipped ? 1 : -1
  const arc = Array.from({ length: 33 }, (_, i) => {
    const turn = Math.PI * i / 64
    return [(right ? width : 0) + (right ? -1 : 1) * Math.cos(turn) * width, height, side * (depth / 2 + Math.sin(turn) * width)]
  })
  return <>
    <mesh position={[width / 2, height / 2, 0]}>
      <boxGeometry args={[width, height, depth]} />
      <meshBasicMaterial color={accent} transparent opacity={selected ? 0.32 : 0} depthWrite={false} />
    </mesh>
    {bar(frame / 2, height / 2, frame, height, depth)}
    {bar(width - frame / 2, height / 2, frame, height, depth)}
    {!plan && bar(width / 2, height - frame / 2, width, frame, depth)}
    <mesh position={[right ? width - frame : frame, height / 2, side * (depth + width) / 2]}>
      <boxGeometry args={[frame, height - frame, width - frame]} />
      <meshStandardMaterial color={selected || plan ? color : '#b4afa5'} />
    </mesh>
    {plan && <lineSegments>
      <bufferGeometry>
        <float32BufferAttribute attach="attributes-position" args={[arc.slice(1).flatMap((p, i) => [...arc[i], ...p]), 3]} />
      </bufferGeometry>
      <lineBasicMaterial color={color} toneMapped={false} />
    </lineSegments>}
  </>
}

/** The local +z axis points out of the selected wall face. */
function Plate({ item, selected, pixels }: { item: Mount; selected: boolean; pixels: number }) {
  const size = fittings[item.kind].size
  const color = selected ? accent : plaster
  const target = Math.max(size, Math.min(0.32, 22 / pixels))
  return <>
    <mesh position-z={0.002}>
      <boxGeometry args={[target, target, 0.003]} />
      <meshBasicMaterial transparent opacity={0} depthWrite={false} />
    </mesh>
    <mesh position-z={0.007}>
      <boxGeometry args={[size, size, 0.014]} />
      <meshStandardMaterial color={color} />
    </mesh>
    {selected && <mesh position-z={0.001}>
      <boxGeometry args={[size + 0.03, size + 0.03, 0.001]} />
      <meshBasicMaterial color={accent} toneMapped={false} />
    </mesh>}
    {item.kind === 'outlet' ? <>
      <mesh position-z={0.015}>
        <circleGeometry args={[0.029, 32]} />
        <meshStandardMaterial color="#b4afa5" />
      </mesh>
      {[-0.0095, 0.0095].map(x => <mesh key={x} position={[x, 0, 0.016]}>
        <circleGeometry args={[0.0036, 16]} />
        <meshBasicMaterial color="#23272e" />
      </mesh>)}
    </> : item.kind === 'switch' ? <mesh position-z={0.018} rotation-x={-0.1}>
      <boxGeometry args={[0.059, 0.059, 0.011]} />
      <meshStandardMaterial color={color} />
    </mesh> : [-0.038, 0.038].map(x => <mesh key={x} position={[x, 0, 0.015]}>
      <circleGeometry args={[0.003, 12]} />
      <meshStandardMaterial color="#23272e" />
    </mesh>)}
  </>
}

/** Test the centre of the plate, so a label on an angled wall is either wholly
 * visible or wholly hidden. Ignore the full-height meshes hidden by cutaway. */
function PlateLabel({ item, selected, onSelect }: { item: Mount; selected: boolean; onSelect?: Props['onSelect'] }) {
  const marker = useRef<Group>(null)
  const [shown, setShown] = useState(false)
  const [ray] = useState(() => new Raycaster())
  const [point] = useState(() => new Vector3())
  useFrame(({ camera, scene }) => {
    if (!marker.current) return
    marker.current.getWorldPosition(point)
    ray.far = point.distanceTo(camera.position) - 0.001
    ray.set(camera.position, point.sub(camera.position).normalize())
    const clear = visible(marker.current) && !ray.intersectObjects(scene.children).some(hit => visible(hit.object))
    if (clear !== shown) setShown(clear)
  })
  return <group ref={marker} position-z={0.03}>
    {shown && <Html center zIndexRange={[6, 5]}>
      <Button variant="ghost" aria-label={fittings[item.kind].name + ' ' + item.label}
        className={cn('min-h-5 rounded-sm bg-background px-1.5 py-0.5 font-mono text-[11px] text-foreground',
          selected && 'bg-accent text-accent-foreground', !onSelect && 'pointer-events-none')}
        onClick={event => { event.stopPropagation(); onSelect?.(item.id) }}><span className="max-w-16 truncate">{item.label}</span></Button>
    </Html>}
  </group>
}

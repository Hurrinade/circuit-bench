import { Html } from '@react-three/drei'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { Fragment, useRef } from 'react'
import type { Group } from 'three'
import { decimal, distance, wallBox, type Point, type Wall } from './model'
import { sill, type Opening } from './openings'

type Props = {
  wall: Wall
  walls: readonly Wall[]
  selected?: string
  plan: boolean
  outward?: Point
  onSelect?: (id: string) => void
}

const accent = '#a9dcff'
const plaster = '#e7e4dc'

/** In wall coordinates x starts at the first corner and y at the floor.
 * Keep the lintel and sill in 3D only, so the plan shows a clear opening. */
export function WallMesh({ wall, walls, selected, plan, outward, onSelect }: Props) {
  const box = wallBox(wall, walls)
  const [length, height, depth] = box.size
  const openings = wall.openings ?? []
  const active = openings.find(o => o.id === selected)
  const picked = selected === wall.id
  const full = useRef<Group>(null)
  const low = useRef<Group>(null)
  useFrame(({ camera }) => {
    if (!full.current || !low.current) return
    const front = !picked && !active && !!outward && (camera.position.x - box.position[0]) * outward.x
      + (camera.position.z - box.position[2]) * outward.y > 0
    full.current.visible = !front
    low.current.visible = front
  })

  function select(id: string) {
    return onSelect ? (event: ThreeEvent<MouseEvent>) => {
      // Three's raycaster also hits hidden groups in the cutaway.
      let visible = true
      event.object.traverseAncestors(parent => { if (!parent.visible) visible = false })
      if (event.delta > 4 || !visible) return
      event.stopPropagation()
      onSelect(id)
    } : undefined
  }

  const start = -box.before
  function block(x: number, width: number, bottom: number, top: number) {
    if (width <= 1e-6 || top <= bottom) return null
    return <mesh position={[x + width / 2, (top + bottom) / 2, 0]} onClick={select(wall.id)}>
      <boxGeometry args={[width, top - bottom, depth]} />
      <meshStandardMaterial color={picked ? accent : plaster} roughness={0.9} />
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
      {sides(height, openings)}
      {openings.map(o => (
        <group key={o.id} position-x={o.offset}>
          {!plan && <>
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

function OpeningMesh({ item, depth, plan, selected }: { item: Opening; depth: number; plan: boolean; selected: boolean }) {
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

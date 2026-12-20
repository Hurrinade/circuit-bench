import { Html } from '@react-three/drei'
import type { ThreeEvent } from '@react-three/fiber'
import { useMemo } from 'react'
import { Path, Shape, Vector2 } from 'three'
import { cn } from '@/lib/utils'
import { formatArea, type Room } from './rooms'

type Props = {
  room: Room
  number: number
  selected: boolean
  plan: boolean
  showAreas: boolean
  pixels: number
  onClick?: (event: ThreeEvent<MouseEvent>) => void
}

export function RoomFloor({ room, number, selected, plan, showAreas, pixels, onClick }: Props) {
  const shape = useMemo(() => {
    // Rotating the shape onto the ground takes local -y to plan +z.
    const [outline, ...holes] = room.polygon.map(ring => ring.map(([x, y]) => new Vector2(x, -y)))
    const floor = new Shape(outline)
    floor.holes = holes.map(hole => new Path(hole))
    return floor
  }, [room])

  const clearance = room.label.distance * pixels
  const label = plan ? showAreas && (selected || clearance >= 24) : selected
  return <>
    <mesh rotation-x={-Math.PI / 2} position-y={0.001} onClick={onClick}>
      <shapeGeometry args={[shape]} />
      {plan
        ? <meshBasicMaterial color={selected ? '#284153' : '#222f3b'} toneMapped={false} />
        : <meshStandardMaterial color={selected ? '#537790' : '#686e75'} roughness={0.9} />}
    </mesh>
    {selected && room.polygon.map((ring, i) => (
      <lineSegments key={i} renderOrder={3}>
        <bufferGeometry>
          <float32BufferAttribute attach="attributes-position" args={[ring.slice(1).flatMap(([x, y], j) =>
            [ring[j][0], 0.005, ring[j][1], x, 0.005, y]), 3]} />
        </bufferGeometry>
        <lineBasicMaterial color="#a9dcff" toneMapped={false} depthTest={!plan} transparent />
      </lineSegments>
    ))}
    {label && (
      <Html center position={[room.label[0], 0.01, room.label[1]]} wrapperClass="pointer-events-none" zIndexRange={[1, 0]}>
        <div className={cn('pointer-events-none text-center whitespace-nowrap select-none', !plan && 'rounded-sm bg-background/85 px-2 py-1')}>
          {(clearance >= 38 || selected) && <div className="text-xs font-semibold text-foreground">Room {number}</div>}
          <div className={cn('font-mono text-xs text-accent', clearance < 38 && 'text-[10px]')}>{formatArea(room.area)}</div>
        </div>
      </Html>
    )}
  </>
}

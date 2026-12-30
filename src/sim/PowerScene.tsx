import { Grid, Html, Line } from '@react-three/drei'
import { Canvas } from '@react-three/fiber'
import { Fragment, useMemo, useState } from 'react'
import type { CircuitResult } from '../plan/circuit'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { leads, type Contact, type Lead } from './meter'
import { channelPath } from './cuts'
import { Fixtures } from './Fixtures'
import { surfacePoint, type Fixture, type Installation } from './installation'
import { samePoint, type Point, type Wall } from './model'
import { RoomFloor } from './RoomFloor'
import type { detectRooms } from './rooms'
import { routeCuts } from './routes'
import { Rig } from './Scene'
import { WallMesh } from './WallMesh'

type Props = {
  walls: Wall[]
  floor: ReturnType<typeof detectRooms>
  installation: Installation
  probes?: Record<Lead, Contact | undefined>
  devices: Fixture[]
  plan: boolean
  live: boolean
  states: CircuitResult['states']
  selected?: string
  draft: Point[]
  highlighted: string[]
  tap: (p: Point, reach: number) => void
  select: (id: string) => void
}

export function PowerScene({ probes, walls, floor, installation, devices, plan, live, states, selected, draft, highlighted, tap, select }: Props) {
  const [scale, setScale] = useState<number | null>(null)
  const strokes = useMemo(() => routeCuts(walls, installation, floor.rooms), [walls, installation, floor])
  const pixels = scale ?? 50
  function line(id: string, points: Point[], installed: boolean) {
    const active = id === 'draft' || highlighted.includes(id)
    if (!active && !plan) return null
    const path = points.filter((p, i) => !i || !samePoint(p, points[i - 1]))
    if (path.length < 2) return null
    const vertices = path.map(p => [p.x, 0.02, p.y] as const)
    return <Fragment key={id}>
      {active && <Line points={vertices} renderOrder={9} color="#101215" transparent depthTest={false} lineWidth={7} />}
      <Line points={vertices} renderOrder={active ? 10 : 8}
        color={active ? '#a9dcff' : installed ? '#9ce3bb' : '#a7afbc'} transparent depthTest={false}
        lineWidth={active ? 3 : 2} dashed={!active && !installed} dashSize={8 / pixels} gapSize={5 / pixels} />
    </Fragment>
  }

  return <div className="relative isolate min-h-0 min-w-0 flex-1 touch-none">
    <Canvas frameloop="demand" dpr={[1, 2]}>
      <color attach="background" args={['#171b22']} />
      <hemisphereLight args={['#f4f7ff', '#2a2f37', live ? 0.6 : 1.4]} />
      <directionalLight position={[6, 10, 4]} intensity={live ? 0.75 : 1.8} />
      <Rig key={plan ? 'plan' : 'orbit'} view={plan ? '2d' : '3d'} walls={walls} onScale={setScale} />
      <Grid infiniteGrid cellSize={0.25} sectionSize={1} cellThickness={0.7} cellColor="#303641" sectionColor="#4b5361" fadeDistance={300} position-y={plan ? 0.003 : -0.02} />
      {plan && <mesh rotation-x={-Math.PI / 2} onClick={e => {
        if (e.delta <= 4) tap({ x: e.point.x, y: e.point.z }, 22 / pixels)
      }}>
        <planeGeometry args={[400, 400]} /><meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>}
      {floor.rooms.map((room, i) => <RoomFloor key={i} room={room} number={i + 1} plan={plan}
        showAreas={false} selected={false} pixels={pixels} />)}
      {walls.map(wall => <WallMesh key={wall.id} wall={wall} walls={walls} plan={plan} pixels={scale}
        selected={selected} onDevice={select} strokes={strokes} outward={plan ? undefined : floor.exterior.get(wall.id)} />)}
      {scale && probes && leads.map(lead => {
        const contact = probes[lead]
        const d = contact && devices.find(d => d.id === contact.device)
        if (!d) return null
        const red = lead === 'red'
        return <Html key={lead} center position={[d.x, d.height, d.y]} zIndexRange={[8, 7]} wrapperClass="pointer-events-none">
          <div className="relative size-0">
            <svg viewBox="0 0 42 38" className={cn('absolute top-2 h-[38px] w-[42px]', red && '-translate-x-full -scale-x-100')}>
              <path d="M1 1L41 37" strokeWidth="3" className="stroke-background" />
              <path d="M1 1L41 37" strokeWidth="2" strokeDasharray="4 3" className={red ? 'stroke-handle-main' : 'stroke-foreground'} />
            </svg>
            <span className={cn('absolute top-10 flex -translate-x-1/2 items-center gap-1 rounded-sm bg-background px-1.5 py-1 font-mono whitespace-nowrap',
              red ? '-left-11' : 'left-11')}>
              <i className={cn('size-2.5 rounded-full', red ? 'bg-handle-main' : 'border border-muted bg-background')} />{contact.marking}
            </span>
          </div>
        </Html>
      })}
      {scale && probes && devices.filter(d => d.kind === 'lamp').map(d =>
        <Html key={d.id} center position={[d.x, d.height, d.y]} zIndexRange={[7, 6]}>
          <Button className="-translate-y-6 min-h-7 bg-background/85 px-2 text-xs text-foreground hover:bg-raised" onClick={() => select(d.id)}>{d.label}</Button>
        </Html>)}
      {scale && <Fixtures devices={devices} installation={installation} plan={plan} states={states} selected={selected} onSelect={select} />}
      {installation.routes.map(c => {
        const a = devices.find(d => d.id === c.from)
        const b = devices.find(d => d.id === c.to)
        return a && b && line(c.id, [a, ...c.via, b], !!c.cable)
      })}
      {walls.flatMap(w => w.channels?.map(c => {
        const route = channelPath(w, c)
        return route && line(c.id, route.points.map(p => surfacePoint(w, route.face, p.x)), !!c.cable)
      }) ?? [])}
      {line('draft', draft, false)}
      {draft.map((p, i) => <mesh key={i} position={[p.x, 0.02, p.y]} renderOrder={10}>
        <sphereGeometry args={[5 / pixels, 12, 8]} /><meshBasicMaterial color="#a9dcff" transparent depthTest={false} />
      </mesh>)}
    </Canvas>
  </div>
}

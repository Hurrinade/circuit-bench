import { Html, Line } from '@react-three/drei'
import { CircuitBoard, Lightbulb } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { CircuitResult } from '../plan/circuit'
import { diameter } from './cables'
import type { Fixture, Installation } from './installation'
import { angle, wallHeight, type Point } from './model'

type Props = {
  devices: Fixture[]
  plan: boolean
  installation: Installation
  selected?: string
  states?: CircuitResult['states']
  onSelect?: (id: string) => void
}

export function Fixtures({ devices, installation, plan, selected, states, onSelect }: Props) {
  return <>
    {devices.map(d => {
      if (d.kind !== 'supply' && d.kind !== 'lamp') return null
      const state = states?.[d.id]
      const lit = state?.kind === 'lamp' && state.lit
      const Icon = d.host ? CircuitBoard : Lightbulb
      const turn = d.host ? -angle(d.host.wall.a, d.host.wall.b) + (d.host.face === 1 ? 0 : Math.PI) : 0
      return <group key={d.id} position={[d.x, d.height, d.y]} rotation-y={turn}>
        {plan ? <Html center position-z={d.host ? 0.18 : 0} zIndexRange={[8, 7]} wrapperClass={onSelect ? '' : 'pointer-events-none'}>
          <Button aria-label={d.label} variant="ghost" className={cn('min-h-8 gap-1 rounded-sm bg-background px-1.5 font-mono text-xs text-foreground',
            selected === d.id && 'bg-accent text-accent-foreground')} onClick={() => onSelect?.(d.id)}>
            <Icon className="size-4" />{d.label}
          </Button>
        </Html> : d.host ? <group onClick={e => {
          if (e.delta <= 4 && onSelect) { e.stopPropagation(); onSelect(d.id) }
        }}>
          <mesh position-z={0.05}><boxGeometry args={[0.4, 0.5, 0.1]} /><meshStandardMaterial color="#e7e4dc" /></mesh>
          <mesh position-z={0.102}><boxGeometry args={[0.34, 0.29, 0.01]} /><meshStandardMaterial color="#23272e" /></mesh>
          {[-1, 1].map(row => <mesh key={row} position={[0, row * 0.065, 0.11]}>
            <boxGeometry args={[0.28, 0.06, 0.015]} /><meshStandardMaterial color="#b4afa5" />
          </mesh>)}
          {onSelect && <Html center position={[0, 0.34, 0]} zIndexRange={[7, 6]}>
            <Button className="min-h-7 px-2 text-xs" onClick={() => onSelect(d.id)}>DB1</Button>
          </Html>}
        </group> : <>
          <mesh position-y={-0.02}><cylinderGeometry args={[0.15, 0.15, 0.04, 32]} /><meshStandardMaterial color="#b4afa5" /></mesh>
          <mesh position-y={-0.04} scale-y={0.55}>
            <sphereGeometry args={[0.14, 32, 16]} /><meshStandardMaterial color="#e7e4dc" emissive={lit ? '#ffda83' : '#000000'} emissiveIntensity={2} />
          </mesh>
          {lit && <pointLight position-y={-0.19} color="#ffce80" intensity={20} distance={6} decay={2} />}
        </>}
      </group>
    })}
    {!plan && installation.routes.map(route => {
      const first = devices.find(d => d.id === route.from)
      const last = devices.find(d => d.id === route.to)
      if (!first || !last || (!route.ceiling && first.host && last.host)) return null
      const path = [first, ...route.via, last]
      const point = (p: Point): [number, number, number] => [p.x, wallHeight, p.y]
      return <Line key={route.id} points={path.map(point)} color={route.cable ? '#e7e4dc' : '#73655a'}
        worldUnits lineWidth={route.cable ? diameter[route.cable.section] : route.width} />
    })}
  </>
}

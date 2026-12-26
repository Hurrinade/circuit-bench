import { OrthographicCamera } from '@react-three/drei'
import { Canvas, useThree } from '@react-three/fiber'
import { useCallback, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { distance, wallHeight, type Point, type Wall } from './model'
import type { Face, Mount } from './mounts'
import { CableMeshes, Reel, type Pull } from './CableMeshes'
import { CutSolid } from './CutSolid'
import { OpeningMesh } from './WallMesh'

type Bit = { diameter: number; depth: number; fraction: number }

type Props = {
  wall: Wall
  face: Face
  scale: number
  drill?: Bit & { focus: Mount }
  pull?: Pull
  chaser?: Point
  vertical?: boolean
}

export function CutScene(props: Props) {
  const { drill } = props
  return <div className="absolute inset-0">
    <Canvas frameloop="demand" dpr={[1, 2]}>
      <color attach="background" args={['#171b22']} />
      <hemisphereLight args={['#f4f7ff', '#393432', 1.65]} />
      <directionalLight position={[4, 6, 3]} intensity={1.9} />
      <Workbench {...props} />
    </Canvas>
    {drill && <span className="absolute top-3 left-3 rounded bg-background px-2 py-1 font-mono">
      {!drill.focus.recess && Math.round(drill.fraction * drill.depth * 1000) + ' / '}{Math.round(drill.depth * 1000)} mm
    </span>}
  </div>
}

function Workbench({ wall, face, scale, drill, chaser, vertical, pull }: Props) {
  const focus = drill?.focus
  const size = useThree(state => state.size)
  const length = distance(wall.a, wall.b)
  const height = wall.height ?? wallHeight
  // Match the elevation viewBox for tracing, then move in obliquely to see the drill travel.
  const zoom = focus ? Math.min(size.width / 0.53, size.height / 0.36)
    : Math.min(size.width / (length + 72 / scale), size.height / (height + 100 / scale))
  const cx = focus?.offset ?? length / 2
  const cy = focus?.height ?? height / 2
  const half = wall.thickness / 2
  return <>
    <OrthographicCamera makeDefault position={[0,0,50]} zoom={zoom} near={0.01} far={300} />
    <group rotation={focus?.recess ? [0.24, 0.4, 0] : focus ? [0.46, 0.87, 0] : [0,0,0]}>
      <group rotation-y={face === 1 ? 0 : Math.PI}>
        <group position={[-cx, -cy, -face * half]}>
          <CutSolid wall={wall} />
          <CableMeshes wall={wall} />
          {pull && <Reel pull={pull} wall={wall} face={face} />}
          {wall.openings?.map(o => <group key={o.id} position-x={o.offset}>
            <OpeningMesh item={o} depth={wall.thickness} plan={false} selected={false} />
          </group>)}
          <mesh rotation-x={-Math.PI / 2} position={[length/2, 0, 0]}>
            <planeGeometry args={[length, 4]} />
            <meshStandardMaterial color="#686e75" />
          </mesh>
        </group>
      </group>
      {drill && !drill.focus.recess && <DrillBit {...drill} />}
      {chaser && <group position={[(chaser.x - cx) * face, chaser.y - cy, 0]} rotation-z={vertical ? Math.PI/2 : 0}
        scale={Math.max(1, 42 / zoom / 0.26)}>
        <mesh position-z={0.045}>
          <boxGeometry args={[0.26, 0.12, 0.085]} />
          <meshStandardMaterial color="#23272e" />
        </mesh>
        <mesh position-z={0.1}>
          <boxGeometry args={[0.18, 0.105, 0.055]} />
          <meshStandardMaterial color="#539ed3" />
        </mesh>
        {[-1,1].map(side => <mesh key={side} position={[side*0.066,0,0.14]}>
          <boxGeometry args={[0.022,0.17,0.03]} />
          <meshStandardMaterial color="#303641" />
        </mesh>)}
      </group>}
    </group>
  </>
}

function DrillBit({ diameter, depth, fraction }: Bit) {
  const radius = diameter / 2
  const reach = 0.1 + depth
  return <>
    <mesh position-z={0.0004}>
      <ringGeometry args={[radius + 0.016, radius + 0.02, 64]} />
      <meshBasicMaterial color="#303641" />
    </mesh>
    <mesh position-z={0.0006}>
      <ringGeometry args={[radius + 0.016, radius + 0.02, 64, 1, Math.PI/2, Math.PI*2*fraction]} />
      <meshBasicMaterial color="#a9dcff" />
    </mesh>
    <group position-z={0.015 - (0.015 + depth) * fraction}>
      <group rotation-z={fraction * Math.PI * 8}>
        <mesh position-z={reach / 2} rotation-x={Math.PI/2}>
          <cylinderGeometry args={[radius, radius, reach, 48]} />
          <meshStandardMaterial color="#b4afa5" metalness={0.45} roughness={0.36} />
        </mesh>
        {Array.from({ length: 10 }, (_, i) => <group key={i} rotation-z={i * Math.PI / 5}>
          <mesh position={[radius,0,0.005]}>
            <boxGeometry args={[0.002, radius * 0.35, 0.012]} />
            <meshStandardMaterial color="#504740" />
          </mesh>
          {i % 2 === 0 && <mesh position={[radius,0,reach*0.5]}>
            <boxGeometry args={[0.001, radius*0.22, reach*0.48]} />
            <meshStandardMaterial color="#23272e" />
          </mesh>}
        </group>)}
      </group>
      <group position-z={reach}>
        <mesh position-z={0.02} rotation-x={Math.PI / 2}>
          <cylinderGeometry args={[0.012,0.012,0.04,24]} />
          <meshStandardMaterial color="#b4afa5" />
        </mesh>
        <mesh position-z={0.065} rotation-x={Math.PI/2}>
          <cylinderGeometry args={[0.038,0.024,0.06,24]} />
          <meshStandardMaterial color="#23272e" />
        </mesh>
        <mesh position-z={0.115} rotation-x={Math.PI / 2}>
          <cylinderGeometry args={[0.045,0.04,0.04,24]} />
          <meshStandardMaterial color="#b4afa5" />
        </mesh>
        <mesh position-z={0.24}>
          <boxGeometry args={[0.1,0.113,0.22]} />
          <meshStandardMaterial color="#539ed3" />
        </mesh>
        <mesh position={[0,-0.1,0.3]}>
          <boxGeometry args={[0.085,0.18,0.08]} />
          <meshStandardMaterial color="#23272e" />
        </mesh>
        {[0,1,2,3,4].map(i => <mesh key={i} position={[0,0.03,0.18+i*0.018]} rotation-x={0.36}>
          <boxGeometry args={[0.102,0.035,0.009]} />
          <meshStandardMaterial color="#23272e" />
        </mesh>)}
      </group>
    </group>
  </>
}

/** Render only during the press. Ref cleanup cancels the gesture on exit or undo. */
export function HoldButton({ disabled, onProgress, onFinish, label = 'Hold to drill' }: {
  label?: string
  disabled: boolean; onProgress: (progress: number) => void; onFinish: () => void
}) {
  const frame = useRef<number | null>(null)
  const attach = useCallback((node: HTMLButtonElement | null) => {
    if (node) return () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current)
      frame.current = null
    }
  }, [])
  function cancel() {
    if (frame.current === null) return
    cancelAnimationFrame(frame.current)
    frame.current = null
    onProgress(0)
  }
  function start() {
    if (disabled || frame.current !== null) return
    const start = performance.now()
    function advance(now: number) {
      const t = Math.max(0, now - start) / 1600
      if (t >= 1) {
        frame.current = null
        onFinish()
      } else {
        onProgress(t)
        frame.current = requestAnimationFrame(advance)
      }
    }
    frame.current = requestAnimationFrame(advance)
  }
  return <Button ref={attach} disabled={disabled} className="flex-1 touch-none text-xs select-none"
    onContextMenu={e => e.preventDefault()} onPointerDown={e => {
      if (e.button !== 0 || !e.isPrimary) return
      e.currentTarget.setPointerCapture(e.pointerId)
      start()
    }} onLostPointerCapture={cancel} onPointerUp={cancel} onPointerCancel={cancel} onBlur={cancel}
    onKeyDown={e => { if (!e.repeat && (e.key === ' ' || e.key === 'Enter')) start() }}
    onKeyUp={e => { if (e.key === ' ' || e.key === 'Enter') cancel() }}>{label}</Button>
}

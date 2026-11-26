import { Canvas, type ThreeEvent } from '@react-three/fiber'
import { memo, useRef, useState, type ReactNode } from 'react'
import { CanvasTexture, CatmullRomCurve3, Plane, Ray, SRGBColorSpace, Vector3 } from 'three'
import { FrontOutlet, RearOutlet } from './OutletHardware'
import { conductors, type Conductor, type Connections, type Entry, type Terminal, type TerminalEntry } from './lesson'

const frontCamera = { position: [1.55, 1.2, 8.6] as [number, number, number], fov: 31 }
const rearCamera = { position: [1.7, -5.1, 10.4] as [number, number, number], fov: 24.5 }
const wireDepth = 0.76
const wirePlane = new Plane(new Vector3(0, 0, 1), -wireDepth)

// Entry centers referenced to the mounted STEP geometry, looking at the back.
const entries = {
  L: [new Vector3(-0.73, -0.16, 0.62), new Vector3(-0.47, -0.19, 0.62)],
  PE: [new Vector3(-0.123, -0.19, 0.54), new Vector3(0.123, -0.19, 0.54)],
  N: [new Vector3(0.47, -0.19, 0.62), new Vector3(0.73, -0.16, 0.62)],
} satisfies Record<Terminal, [Vector3, Vector3]>

function terminalLabel(text: string) {
  const image = document.createElement('canvas')
  image.width = 128
  image.height = 96
  const context = image.getContext('2d')
  if (context) {
    context.font = '600 62px monospace'
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    context.fillStyle = '#f1f4f8'
    context.fillText(text, 64, 50)
  }
  const texture = new CanvasTexture(image)
  texture.colorSpace = SRGBColorSpace
  return texture
}

const labels = { L: terminalLabel('L'), PE: terminalLabel('⏚'), N: terminalLabel('N') }
const entryIndices: Entry[] = [0, 1]
const jacket = new CatmullRomCurve3([
  new Vector3(-3.2, -3.75, 0.76),
  new Vector3(-1.64, -3.33, 0.83),
  new Vector3(-0.54, -2.84, 0.89),
])

type Drag = {
  wire: Terminal
  position: Vector3
  startX: number
  startY: number
  moved: boolean
  target?: TerminalEntry
}

function Studio({ children, rear = false }: { children: ReactNode; rear?: boolean }) {
  return (
    <Canvas
      camera={rear ? rearCamera : frontCamera}
      dpr={[1, 1.65]}
      frameloop="demand"
      shadows
      onCreated={({ camera }) => camera.lookAt(0, rear ? -0.35 : 0, 0)}
      fallback={<p className="px-5 py-10 text-sm text-muted">This browser could not open the 3D view. The connection controls are available below.</p>}
    >
      <hemisphereLight args={['#f4f7ff', '#a6a295', 1.05]} />
      <directionalLight position={[-4, 5, 6]} color="#fff6df" intensity={3.0} castShadow shadow-mapSize={[1024, 1024]} shadow-normalBias={0.02} shadow-radius={3} />
      <directionalLight position={[5, 0, 4]} color="#d8e9ff" intensity={1.35} />
      <directionalLight position={[1, 5, -6]} color="#dceaff" intensity={2.1} />
      <mesh position={[0, 0, -1.25]} receiveShadow>
        <planeGeometry args={[19, 12]} />
        <shadowMaterial opacity={0.17} />
      </mesh>
      {children}
    </Canvas>
  )
}

function findTarget(ray: Ray) {
  let target: TerminalEntry | undefined
  let closest = 0.22 ** 2

  for (const { id } of conductors) {
    for (const entry of entryIndices) {
      const distance = ray.distanceSqToPoint(entries[id][entry])
      if (distance < closest) {
        closest = distance
        target = { terminal: id, entry }
      }
    }
  }

  return target
}

function wireCurve(conductor: Conductor, tip: Vector3) {
  const spread = conductor.looseX * 0.23
  return new CatmullRomCurve3([
    new Vector3(-0.73 + spread * 0.28, -2.98, 0.88),
    new Vector3(-0.38 + spread, -2.73, 0.92),
    new Vector3(tip.x * 0.85 - 0.12, Math.min(-2.32, tip.y - 0.45), 0.78),
    tip,
  ])
}

function Wire({ conductor, tip, seated }: { conductor: Conductor; tip: Vector3; seated: boolean }) {
  const curve = wireCurve(conductor, tip)
  const tipRotation = curve.getTangent(1)
  const tipCenter = tip.clone().addScaledVector(tipRotation, 0.066)
  const stripe = conductor.id === 'PE'
    ? new CatmullRomCurve3(curve.getPoints(28).map((point) => point.add(new Vector3(0.012, 0, 0.057))))
    : null

  return (
    <group>
      {stripe && (
        <mesh>
          <tubeGeometry args={[stripe, 32, 0.019, 5, false]} />
          <meshStandardMaterial color="#c7c049" roughness={0.52} />
        </mesh>
      )}
      <mesh>
        <tubeGeometry args={[curve, 32, 0.061, 10, false]} />
        <meshStandardMaterial color={conductor.color} roughness={0.42} />
      </mesh>
      {!seated && (
        <group position={tipCenter} rotation={[0, 0, Math.atan2(-tipRotation.x, tipRotation.y)]}>
          <mesh position={[0, -0.02, 0]}>
            <cylinderGeometry args={[0.053, 0.062, 0.105, 16]} />
            <meshStandardMaterial color="#bc7f51" metalness={0.47} roughness={0.32} />
          </mesh>
          <mesh position={[0, 0.074, 0]}>
            <cylinderGeometry args={[0.037, 0.045, 0.11, 12]} />
            <meshStandardMaterial color="#c68655" metalness={0.48} roughness={0.37} />
          </mesh>
        </group>
      )}
    </group>
  )
}

type RearViewProps = {
  finish: string
  selected: Terminal | null
  connections: Connections
  onSelect: (wire: Terminal) => void
  onConnect: (wire: Terminal, terminal: Terminal, entry?: Entry) => void
  onToggleClamp: (terminal: Terminal) => void
}

const Hardware = memo(RearOutlet)

export function RearView({ finish, selected, connections, onSelect, onConnect, onToggleClamp }: RearViewProps) {
  const gesture = useRef<Drag | null>(null)
  const [drag, setDrag] = useState<Drag | null>(null)

  function handleDown(wire: Terminal, event: ThreeEvent<PointerEvent>) {
    if (event.button !== 0 || gesture.current) return
    event.stopPropagation()

    if (connections[wire]?.clamped) {
      onSelect(wire)
      return
    }
    const position = event.ray.intersectPlane(wirePlane, new Vector3())
    if (!position) return

    const next = { wire, position, startX: event.clientX, startY: event.clientY, moved: false }
    gesture.current = next
    // R3F adds capture methods to the synthetic event target at runtime.
    if (event.target && 'setPointerCapture' in event.target) {
      const target = event.target as Element
      target.setPointerCapture(event.pointerId)
    }
  }

  function handleMove(event: ThreeEvent<PointerEvent>) {
    const current = gesture.current
    if (!current) return
    event.stopPropagation()
    const position = event.ray.intersectPlane(wirePlane, new Vector3())
    if (!position) return

    const moved = current.moved || Math.hypot(event.clientX - current.startX, event.clientY - current.startY) >= 5
    if (!moved) return

    const target = findTarget(event.ray)
    position.x = Math.max(-3.6, Math.min(3.6, position.x))
    position.y = Math.max(-2.6, Math.min(2.15, position.y))
    const next = { ...current, position, moved, target }
    gesture.current = next
    setDrag(next)
  }

  function cancelGesture() {
    gesture.current = null
    setDrag(null)
  }

  function handleUp(event: ThreeEvent<PointerEvent>) {
    const current = gesture.current
    if (!current) return
    event.stopPropagation()
    cancelGesture()
    if (!current.moved) {
      onSelect(current.wire)
      return
    }
    const target = findTarget(event.ray)
    if (target) onConnect(current.wire, target.terminal, target.entry)
  }

  return (
    <div className={drag ? 'h-full cursor-grabbing' : 'h-full cursor-grab'} aria-hidden="true">
      <Studio rear>
        <Hardware finish={finish} />
        <mesh>
          <tubeGeometry args={[jacket, 24, 0.225, 14, false]} />
          <meshStandardMaterial color="#282c30" roughness={0.68} />
        </mesh>
        {conductors.map((conductor) => {
          const { id, looseX, looseY } = conductor
          const connection = connections[id]
          const activeDrag = drag?.wire === id ? drag : null
          const anchor = activeDrag ? activeDrag.target : connection
          const seated = Boolean(anchor)
          const position = anchor ? entries[anchor.terminal][anchor.entry]
            : activeDrag?.position ?? new Vector3(looseX, looseY, wireDepth)
          return (
            <group key={id}>
              <Wire conductor={conductor} tip={position} seated={seated} />
              {selected === id && !drag && !seated && (
                <mesh position={[position.x, position.y + 0.08, position.z + 0.03]}>
                  <ringGeometry args={[0.204, 0.225, 34]} /><meshBasicMaterial color="#a9dcff" />
                </mesh>
              )}
              <mesh
                position={[position.x, position.y + (seated ? -0.18 : 0.065), position.z]}
                onPointerDown={(event) => handleDown(id, event)}
                onPointerMove={handleMove}
                onPointerUp={handleUp}
                onPointerCancel={cancelGesture}
                onLostPointerCapture={cancelGesture}
              >
                <sphereGeometry args={[0.24, 12, 8]} />
                <meshBasicMaterial transparent opacity={0} depthWrite={false} />
              </mesh>
            </group>
          )
        })}
        {conductors.map(({ id }) => {
          const connection = Object.values(connections).find((item) => item?.terminal === id)
          const [first, second] = entries[id]
          const center = first.clone().lerp(second, 0.5)
          const clampPosition = new Vector3(center.x, center.y + 0.34, 1.11)

          return (
            <group key={id}>
              {entryIndices.map((entry) => {
                const targeted = drag?.target?.terminal === id && drag.target.entry === entry
                const occupied = connection?.entry === entry
                return (
                  <group
                    key={entry}
                    position={entries[id][entry]}
                    rotation={[Math.PI * 0.39, 0, 0]}
                  >
                    <mesh renderOrder={1}>
                      <ringGeometry args={[0.094, 0.122, 28]} />
                      <meshBasicMaterial
                        color={connection?.clamped && occupied ? '#9ce3bb' : targeted ? '#a9dcff' : '#d1d9e1'}
                        transparent
                        opacity={targeted || occupied ? 0.95 : 0.53}
                        depthTest={false}
                        depthWrite={false}
                      />
                    </mesh>
                    <mesh onClick={(event) => {
                      if (!selected) return
                      event.stopPropagation()
                      onConnect(selected, id, entry)
                    }}>
                      <circleGeometry args={[0.139, 20]} />
                      <meshBasicMaterial transparent opacity={0} depthWrite={false} />
                    </mesh>
                  </group>
                )
              })}
              <mesh position={[center.x, center.y - 0.32, center.z + 0.23]} renderOrder={2}>
                <planeGeometry args={[0.36, 0.27]} />
                <meshBasicMaterial map={labels[id]} transparent depthWrite={false} depthTest={false} />
              </mesh>
              {connection && (
                <group position={clampPosition}>
                  <mesh
                    renderOrder={2}
                    onClick={(event) => {
                      event.stopPropagation()
                      onToggleClamp(id)
                    }}
                  >
                    <circleGeometry args={[0.151, 24]} />
                    <meshBasicMaterial color={connection.clamped ? '#78bfa3' : '#c2cad3'} depthTest={false} />
                  </mesh>
                  <mesh position={[0, 0, 0.01]} rotation={[0, 0, connection.clamped ? Math.PI / 3 : 0]} renderOrder={3}>
                    <planeGeometry args={[0.165, 0.026]} />
                    <meshBasicMaterial color="#30353a" depthTest={false} />
                  </mesh>
                </group>
              )}
            </group>
          )
        })}
      </Studio>
    </div>
  )
}

export function FrontView({ finish, tested }: { finish: string; tested: boolean }) {
  return (
    <div className="h-full" aria-hidden="true">
      <Studio>
        <FrontOutlet finish={finish} tested={tested} />
      </Studio>
    </div>
  )
}

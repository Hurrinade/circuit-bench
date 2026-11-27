import type { ThreeEvent } from '@react-three/fiber'
import { useRef, useState, type ReactNode } from 'react'
import { CanvasTexture, CatmullRomCurve3, Euler, Plane, Ray, SRGBColorSpace, Vector3 } from 'three'
import { Studio } from './Studio'
import { clampOf, jacketOffset, type Board, type Conductor, type Connections, type Entry, type TerminalEntry, type TerminalSpec, type WiringLesson } from './wiring'

// Starting view direction for the back of a device.
const rearHome = new Vector3(1.7, -4.75, 10.4)
const wireDepth = 0.76
const wirePlane = new Plane(new Vector3(0, 0, 1), -wireDepth)
// Cables come in from the lower left. One cable sits at offset 0; several sit side by side.
const jackets = new Map<number, CatmullRomCurve3>()

/** Cable jacket shifted `offset` along x, cached so drags do not rebuild its geometry. */
function jacketCurve(offset: number) {
  const cached = jackets.get(offset)
  if (cached) return cached
  const curve = new CatmullRomCurve3([
    new Vector3(-3.2 + offset, -3.75, 0.76),
    new Vector3(-1.64 + offset, -3.33, 0.83),
    new Vector3(-0.54 + offset, -2.84, 0.89),
  ])
  jackets.set(offset, curve)
  return curve
}

const markingColor = { light: '#f1f4f8', dark: '#22272c' }
const labelTextures = new Map<string, CanvasTexture>()
const tagTextures = new Map<string, CanvasTexture>()

/** Cable name printed beside its jacket, cached per text. */
function tagTexture(text: string) {
  const cached = tagTextures.get(text)
  if (cached) return cached
  const image = document.createElement('canvas')
  image.width = 256
  image.height = 64
  const context = image.getContext('2d')
  if (context) {
    context.font = '500 38px Inter, system-ui, sans-serif'
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    context.fillStyle = '#d6dbe2'
    context.fillText(text, 128, 34)
  }
  const texture = new CanvasTexture(image)
  texture.colorSpace = SRGBColorSpace
  tagTextures.set(text, texture)
  return texture
}

/** Terminal marking drawn on a canvas, cached per text and tone. */
function labelTexture(text: string, tone: Board['markings']) {
  const key = `${tone}:${text}`
  const cached = labelTextures.get(key)
  if (cached) return cached
  const image = document.createElement('canvas')
  image.width = 128
  image.height = 96
  const context = image.getContext('2d')
  if (context) {
    context.font = '600 62px monospace'
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    context.fillStyle = markingColor[tone]
    context.fillText(text, 64, 50)
  }
  const texture = new CanvasTexture(image)
  texture.colorSpace = SRGBColorSpace
  labelTextures.set(key, texture)
  return texture
}

type Drag<W extends string, T extends string> = {
  wire: W
  position: Vector3
  startX: number
  startY: number
  moved: boolean
  target?: TerminalEntry<T>
}

/** Seated wires leave the entry along `lead`, the direction the entry faces. `offset` is the jacket's. */
function wireCurve(looseX: number, offset: number, tip: Vector3, lead: Vector3 | null) {
  const spread = (looseX - offset) * 0.23
  return new CatmullRomCurve3([
    new Vector3(-0.73 + offset + spread * 0.28, -2.98, 0.88),
    new Vector3(-0.38 + offset + spread, -2.73, 0.92),
    new Vector3(tip.x * 0.85 - 0.12, Math.min(-2.32, tip.y - 0.45), 0.78),
    ...(lead ? [tip.clone().addScaledVector(lead, 0.3)] : []),
    tip,
  ])
}

type WireProps<T extends string, B extends string> = { conductor: Conductor<T, B>; offset: number; tip: Vector3; lead: Vector3 | null }

function Wire<T extends string, B extends string>({ conductor, offset, tip, lead }: WireProps<T, B>) {
  const curve = wireCurve(conductor.looseX, offset, tip, lead)
  const tipRotation = curve.getTangent(1)
  const tipCenter = tip.clone().addScaledVector(tipRotation, 0.066)
  const stripe = conductor.stripe
    ? new CatmullRomCurve3(curve.getPoints(28).map((point) => point.add(new Vector3(0.012, 0, 0.057))))
    : null

  return (
    <group>
      {stripe && (
        <mesh>
          <tubeGeometry args={[stripe, 32, 0.019, 5, false]} />
          <meshStandardMaterial color={conductor.stripe} roughness={0.52} />
        </mesh>
      )}
      <mesh>
        <tubeGeometry args={[curve, 32, 0.061, 10, false]} />
        <meshStandardMaterial color={conductor.color} roughness={0.42} />
      </mesh>
      {!lead && (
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

type WiringViewProps<W extends string, T extends string, B extends string> = {
  lesson: WiringLesson<W, T, B>
  /** Which device to show; only its wires and terminals take part. */
  board: B
  /** The device seen from the back. Pass a stable element so wire drags do not re-render it. */
  hardware: ReactNode
  selected: W | null
  connections: Connections<W, T>
  onSelect: (wire: W) => void
  onConnect: (wire: W, terminal: T, entry: Entry) => void
  /** A seated wire dropped away from every entry comes back out. */
  onDisconnect: (wire: W) => void
  onToggleClamp: (terminal: T) => void
}

/**
 * Back of a device with its cables' loose wires.
 * Each terminal entry holds one wire; a clamp closes on every wire in its terminal. Drag a wire tip (or tap a wire, then an entry)
 * to seat it, then tap the clamp control to close it. Drag an unclamped wire off to unplug it.
 */
export function WiringView<W extends string, T extends string, B extends string>({
  lesson,
  board,
  hardware,
  selected,
  connections,
  onSelect,
  onConnect,
  onDisconnect,
  onToggleClamp,
}: WiringViewProps<W, T, B>) {
  const gesture = useRef<Drag<W, T> | null>(null)
  const [drag, setDrag] = useState<Drag<W, T> | null>(null)
  const { terminals } = lesson
  const { entryRotation, markings, jackets: jacketLabels } = lesson.boards[board]
  const conductors = Object.values<Conductor<T, B> & { id: W }>(lesson.conductors).filter((item) => item.board === board)
  const boardTerminals = Object.values<TerminalSpec<B> & { id: T }>(terminals).filter((item) => item.board === board)
  const jacketCount = jacketLabels?.length ?? 1
  const rotationOf = (spec: TerminalSpec<B>) => spec.entryRotation ?? entryRotation
  // The direction a wire leaves a terminal's entries.
  const leadOf = (terminal: T) => new Vector3(0, 0, 1).applyEuler(new Euler(...rotationOf(terminals[terminal])))

  function findTarget(ray: Ray) {
    let target: TerminalEntry<T> | undefined
    let closest = 0.22 ** 2

    for (const { id, entries } of boardTerminals) {
      entries.forEach((point, entry) => {
        const distance = ray.distanceSqToPoint(point)
        if (distance < closest) {
          closest = distance
          target = { terminal: id, entry }
        }
      })
    }

    return target
  }

  function handleDown(wire: W, event: ThreeEvent<PointerEvent>) {
    if (event.button !== 0 || gesture.current) return
    event.stopPropagation()
    // Claim the pointer so dragging a wire does not also orbit the camera.
    event.nativeEvent.stopImmediatePropagation()

    if (connections[wire]?.clamped) {
      onSelect(wire)
      return
    }
    const position = event.ray.intersectPlane(wirePlane, new Vector3())
    if (!position) return

    gesture.current = { wire, position, startX: event.clientX, startY: event.clientY, moved: false }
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
    else if (connections[current.wire]) onDisconnect(current.wire)
  }

  return (
    <div className={drag ? 'h-full cursor-grabbing' : 'h-full cursor-grab'} aria-hidden="true">
      <Studio home={rearHome}>
        {hardware}
        {Array.from({ length: jacketCount }, (_, index) => {
          const offset = jacketOffset(index, jacketCount)
          const label = jacketLabels?.[index]
          return (
            <group key={index}>
              <mesh>
                <tubeGeometry args={[jacketCurve(offset), 24, 0.225, 14, false]} />
                <meshStandardMaterial color="#282c30" roughness={0.68} />
              </mesh>
              {label && (
                <mesh position={[-2.05 + offset, -3.85, 1.05]} renderOrder={2}>
                  <planeGeometry args={[1.12, 0.28]} />
                  <meshBasicMaterial map={tagTexture(label)} transparent depthWrite={false} depthTest={false} />
                </mesh>
              )}
            </group>
          )
        })}
        {conductors.map((conductor) => {
          const { id, looseX, looseY } = conductor
          const connection = connections[id]
          const activeDrag = drag?.wire === id ? drag : null
          const anchor = activeDrag ? activeDrag.target : connection
          const lead = anchor ? leadOf(anchor.terminal) : null
          const position = anchor ? terminals[anchor.terminal].entries[anchor.entry]
            : activeDrag?.position ?? new Vector3(looseX, looseY, wireDepth)
          // Seated wires are grabbed a little way out along the lead; loose ones just above the copper.
          const handle = lead ? position.clone().addScaledVector(lead, 0.19) : position.clone().setY(position.y + 0.065)
          return (
            <group key={id}>
              <Wire conductor={conductor} offset={jacketOffset(conductor.jacket ?? 0, jacketCount)} tip={position} lead={lead} />
              {selected === id && !drag && (
                <mesh position={anchor ? handle : [position.x, position.y + 0.08, position.z + 0.03]} renderOrder={anchor ? 2 : 0}>
                  <ringGeometry args={[0.204, 0.225, 34]} /><meshBasicMaterial color="#a9dcff" depthTest={!anchor} />
                </mesh>
              )}
              <mesh
                position={handle}
                onPointerDown={(event) => handleDown(id, event)}
                // Keep the tap that selects a seated wire from reaching the entry behind it.
                onClick={(event) => event.stopPropagation()}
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
        {boardTerminals.map((spec) => {
          const { id, entries, label, labelAt, clampAt } = spec
          const seated = conductors.flatMap(({ id: wire }) => {
            const connection = connections[wire]
            return connection?.terminal === id ? [connection] : []
          })
          const clamped = seated.some((connection) => connection.clamped)

          return (
            <group key={id}>
              {entries.map((point, entry) => {
                const targeted = drag?.target?.terminal === id && drag.target.entry === entry
                const occupied = seated.some((connection) => connection.entry === entry)
                return (
                  <group key={entry} position={point} rotation={rotationOf(spec)}>
                    <mesh renderOrder={1}>
                      <ringGeometry args={[0.094, 0.122, 28]} />
                      <meshBasicMaterial
                        color={clamped && occupied ? '#9ce3bb' : targeted ? '#a9dcff' : '#d1d9e1'}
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
              <mesh position={labelAt} renderOrder={2}>
                <planeGeometry args={[0.36, 0.27]} />
                <meshBasicMaterial map={labelTexture(label, markings)} transparent depthWrite={false} depthTest={false} />
              </mesh>
              {seated.length > 0 && (
                <group position={clampAt}>
                  <mesh
                    renderOrder={2}
                    onClick={(event) => {
                      event.stopPropagation()
                      onToggleClamp(id)
                    }}
                  >
                    <circleGeometry args={[0.151, 24]} />
                    <meshBasicMaterial color={clamped ? '#78bfa3' : '#c2cad3'} depthTest={false} />
                  </mesh>
                  {clampOf(lesson, id) === 'screw' && (
                    <mesh position={[0, 0, 0.01]} rotation={[0, 0, clamped ? Math.PI / 3 : 0]} renderOrder={3}>
                      <planeGeometry args={[0.165, 0.026]} />
                      <meshBasicMaterial color="#30353a" depthTest={false} />
                    </mesh>
                  )}
                </group>
              )}
            </group>
          )
        })}
      </Studio>
    </div>
  )
}

import type { ThreeEvent } from '@react-three/fiber'
import { useRef, useState } from 'react'
import { CanvasTexture, Plane, Vector3 } from 'three'
import { roundedSquare } from '../bench/MosaicPlate'
import type { Readout } from './lesson'

// Where the tester sits plugged in, and where it rests beside the outlet.
const socket = new Vector3(0, -0.08, 0.24)
const rest = new Vector3(2.8, -1.25, 0.24)
// Drags slide the tester just in front of the plate, at z = 0.55.
const dragPlane = new Plane(new Vector3(0, 0, 1), -0.55)
const restTilt = [0.08, 0.3, -0.06] as const

const body = roundedSquare(1.35, 0.3)
const bodyExtrusion = { depth: 0.32, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 3, curveSegments: 12 }
const front = bodyExtrusion.depth + bodyExtrusion.bevelThickness

const screenColor = { ok: '#9ce3bb', fault: '#f3c77a' }
const screens = new Map<string, CanvasTexture>()

/** Screen image for a readout, or the blank screen; cached per text. */
function screenTexture(readout: Readout | null) {
  const key = readout ? readout.text : ''
  const cached = screens.get(key)
  if (cached) return cached

  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 128
  const context = canvas.getContext('2d')
  if (context) {
    context.fillStyle = '#0b0d10'
    context.fillRect(0, 0, canvas.width, canvas.height)
    if (readout) {
      context.font = '700 78px ui-monospace, SFMono-Regular, Menlo, monospace'
      const width = context.measureText(readout.text).width
      if (width > 224) context.font = `700 ${Math.floor((78 * 224) / width)}px ui-monospace, SFMono-Regular, Menlo, monospace`
      context.fillStyle = readout.ok ? screenColor.ok : screenColor.fault
      context.textAlign = 'center'
      context.textBaseline = 'middle'
      context.fillText(readout.text, canvas.width / 2, canvas.height / 2 + 3)
    }
  }
  const texture = new CanvasTexture(canvas)
  texture.anisotropy = 4
  screens.set(key, texture)
  return texture
}

type Gesture = { offset: Vector3; startX: number; startY: number; moved: boolean }

type PlugTesterProps = {
  plugged: boolean
  /** What the screen shows while plugged in. */
  readout: Readout
  onPlug: (plugged: boolean) => void
  onHover: (hovered: boolean) => void
}

/**
 * Digital socket tester. Drag it into the socket or tap it to plug it in; drag it away or tap
 * again to unplug. The screen stays blank until it is plugged in.
 */
export function PlugTester({ plugged, readout, onPlug, onHover }: PlugTesterProps) {
  const gesture = useRef<Gesture | null>(null)
  const [dragAt, setDragAt] = useState<Vector3 | null>(null)
  const overSocket = (at: Vector3) => Math.hypot(at.x - socket.x, at.y - socket.y) < 0.85

  /** Where the tester's center would be for this pointer ray, keeping the grab offset. */
  function pointAt(event: ThreeEvent<PointerEvent>, offset: Vector3) {
    const hit = event.ray.intersectPlane(dragPlane, new Vector3())
    if (!hit) return null
    hit.sub(offset)
    hit.x = Math.max(-3, Math.min(3.4, hit.x))
    hit.y = Math.max(-2.3, Math.min(2.2, hit.y))
    return hit
  }

  function handleDown(event: ThreeEvent<PointerEvent>) {
    if (event.button !== 0 || gesture.current) return
    event.stopPropagation()
    // Claim the pointer so dragging the tester does not also orbit the camera.
    event.nativeEvent.stopImmediatePropagation()
    const hit = event.ray.intersectPlane(dragPlane, new Vector3())
    if (!hit) return

    const offset = hit.sub(plugged ? socket : rest).setZ(0)
    gesture.current = { offset, startX: event.clientX, startY: event.clientY, moved: false }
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
    const moved = current.moved || Math.hypot(event.clientX - current.startX, event.clientY - current.startY) >= 5
    if (!moved) return
    gesture.current = { ...current, moved }
    setDragAt(pointAt(event, current.offset))
  }

  function cancelGesture() {
    gesture.current = null
    setDragAt(null)
  }

  function handleUp(event: ThreeEvent<PointerEvent>) {
    const current = gesture.current
    if (!current) return
    event.stopPropagation()
    cancelGesture()
    if (!current.moved) {
      onPlug(!plugged)
      return
    }
    const drop = pointAt(event, current.offset)
    onPlug(drop !== null && overSocket(drop))
  }

  const position = dragAt ?? (plugged ? socket : rest)
  const resting = !dragAt && !plugged

  return (
    <group>
      {/* Keeps the resting spot inside the fitted view even while the tester is plugged in. */}
      <mesh position={rest} visible={false}>
        <boxGeometry args={[1.45, 1.45, 0.4]} />
      </mesh>

      {dragAt && (
        <mesh position={[socket.x, socket.y, 0.3]} renderOrder={2}>
          <ringGeometry args={[0.98, 1.04, 56]} />
          <meshBasicMaterial color="#a9dcff" transparent opacity={overSocket(dragAt) ? 0.95 : 0.4} depthTest={false} depthWrite={false} />
        </mesh>
      )}

      <group position={position} rotation={resting ? restTilt : [0, 0, 0]}>
        <mesh
          castShadow
          onPointerDown={handleDown}
          onPointerMove={handleMove}
          onPointerUp={handleUp}
          onPointerCancel={cancelGesture}
          onLostPointerCapture={cancelGesture}
          onPointerOver={() => onHover(true)}
          onPointerOut={() => onHover(false)}
        >
          <extrudeGeometry args={[body, bodyExtrusion]} />
          <meshStandardMaterial color="#262b32" roughness={0.55} />
        </mesh>
        <mesh position={[0, 0.13, front + 0.004]}>
          <planeGeometry args={[0.92, 0.46]} />
          <meshBasicMaterial map={screenTexture(plugged && !dragAt ? readout : null)} toneMapped={false} />
        </mesh>
        {/* Bezel line under the screen, so the face does not read as one flat slab. */}
        <mesh position={[0, -0.33, front + 0.003]}>
          <planeGeometry args={[0.5, 0.035]} />
          <meshBasicMaterial color="#3d444e" />
        </mesh>
      </group>
    </group>
  )
}

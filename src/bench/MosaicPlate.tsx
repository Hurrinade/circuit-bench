import type { ReactNode } from 'react'
import { Path, Shape } from 'three'

// Lessons only use the white Mosaic range.
export const white = '#e4e0d7'
const steel = '#a4a9ac'

export function roundedSquare(size: number, radius: number) {
  const s = size / 2
  return new Shape()
    .moveTo(-s + radius, -s)
    .lineTo(s - radius, -s).quadraticCurveTo(s, -s, s, -s + radius)
    .lineTo(s, s - radius).quadraticCurveTo(s, s, s - radius, s)
    .lineTo(-s + radius, s).quadraticCurveTo(-s, s, -s, s - radius)
    .lineTo(-s, -s + radius).quadraticCurveTo(-s, -s, -s + radius, -s)
}

const surround = roundedSquare(3.4, 0.19)
surround.holes.push(new Path(roundedSquare(2.57, 0.09).getPoints().reverse()))

const mountingFrame = roundedSquare(3.04, 0.14)
mountingFrame.holes.push(new Path(roundedSquare(2.52, 0.09).getPoints().reverse()))
for (const direction of [-1, 1]) {
  mountingFrame.holes.push(new Path().absarc(direction * 1.38, 0, 0.087, 0, Math.PI * 2, true))
  mountingFrame.holes.push(new Path().absarc(0, direction * 1.38, 0.087, 0, Math.PI * 2, true))
}

const surroundExtrusion = { depth: 0.13, bevelSize: 0.04, bevelThickness: 0.035, bevelSegments: 4, curveSegments: 20 }
const frameExtrusion = { ...surroundExtrusion, depth: 0.055, bevelThickness: 0.014, bevelSize: 0.013 }

/** White 2-module Mosaic plate around a mechanism, seen from the front. */
export function FrontPlate() {
  return (
    <mesh position={[0, 0, -0.22]} castShadow receiveShadow>
      <extrudeGeometry args={[surround, surroundExtrusion]} />
      <meshStandardMaterial color={white} roughness={0.37} />
    </mesh>
  )
}

/**
 * Plate and steel support seen from the back. Mechanisms go inside `children`,
 * in their own model space (front facing +z); the group turns them around.
 */
export function RearPlate({ children }: { children: ReactNode }) {
  return (
    <group position={[0, 0.63, -1.04]}>
      <mesh position={[0, 0, -0.09]} castShadow receiveShadow>
        <extrudeGeometry args={[surround, surroundExtrusion]} />
        <meshStandardMaterial color={white} roughness={0.44} />
      </mesh>
      <mesh position={[0, 0, 0.08]} castShadow receiveShadow>
        <extrudeGeometry args={[mountingFrame, frameExtrusion]} />
        <meshStandardMaterial color={steel} metalness={0.45} roughness={0.46} />
      </mesh>
      <group rotation={[0, Math.PI, 0]}>
        {children}
      </group>
    </group>
  )
}

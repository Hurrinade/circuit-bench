import { useLoader } from '@react-three/fiber'
import { Suspense } from 'react'
import { Mesh, Path, Shape } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

const steel = '#a4a9ac'

function roundedSquare(size: number, radius: number) {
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

// Legrand Mosaic 077213, tessellated from the STEP model linked on the manufacturer's product page.
const modelUrl = `${import.meta.env.BASE_URL}models/mosaic-077213.glb`

function MosaicMechanism({ finish }: { finish: string }) {
  const { scene } = useLoader(GLTFLoader, modelUrl)

  return (
    <group dispose={null}>
      {scene.children.filter((part) => part instanceof Mesh).map((part) => (
        <mesh key={part.name} geometry={part.geometry} material={part.material} castShadow receiveShadow>
          {part.name === 'socket-face' && (
            <meshStandardMaterial color={finish} vertexColors roughness={0.31} metalness={0.02} />
          )}
        </mesh>
      ))}
    </group>
  )
}

export function FrontOutlet({ finish, tested }: { finish: string; tested: boolean }) {
  return (
    <group>
      <mesh position={[0, 0, -0.22]} castShadow receiveShadow>
        <extrudeGeometry args={[surround, surroundExtrusion]} />
        <meshStandardMaterial color={finish} roughness={0.37} />
      </mesh>
      <Suspense fallback={null}><MosaicMechanism finish={finish} /></Suspense>
      {tested && <VirtualTester />}
    </group>
  )
}

function VirtualTester() {
  return (
    <group position={[0, -0.08, 0.43]} rotation={[0, 0, -0.07]}>
      <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.68, 0.77, 0.48, 48]} />
        <meshStandardMaterial color="#3a494f" roughness={0.48} />
      </mesh>
      <mesh position={[0, 0, 0.25]}>
        <circleGeometry args={[0.64, 48]} /><meshStandardMaterial color="#132329" roughness={0.54} />
      </mesh>
      {[-0.25, 0, 0.25].map((x) => (
        <group key={x} position={[x, 0, 0.255]}>
          <mesh><circleGeometry args={[0.093, 28]} /><meshStandardMaterial color="#27473f" /></mesh>
          <mesh position={[0, 0, 0.004]}><circleGeometry args={[0.061, 28]} /><meshBasicMaterial color="#9ff4bd" /></mesh>
        </group>
      ))}
    </group>
  )
}

export function RearOutlet({ finish }: { finish: string }) {
  return (
    <group position={[0, 0.63, -1.04]}>
      <mesh position={[0, 0, -0.09]} castShadow receiveShadow>
        <extrudeGeometry args={[surround, surroundExtrusion]} />
        <meshStandardMaterial color={finish} roughness={0.44} />
      </mesh>
      <mesh position={[0, 0, 0.08]} castShadow receiveShadow>
        <extrudeGeometry args={[mountingFrame, frameExtrusion]} />
        <meshStandardMaterial color={steel} metalness={0.45} roughness={0.46} />
      </mesh>
      <group rotation={[0, Math.PI, 0]}>
        <Suspense fallback={null}><MosaicMechanism finish={finish} /></Suspense>
      </group>
    </group>
  )
}
